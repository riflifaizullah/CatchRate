import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyFreezeFile } from '../src/freeze.ts';
import type { MetricsReport, Ratio } from '../src/metrics.ts';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

export interface FloorsConfig {
  storedRunId: string;
  v1RunId?: string;
  injectRunId?: string;
  tolerance: {
    maxCaughtDrop: number;
    maxKeptDrop: number;
  };
}

export interface CiCheckResult {
  ok: boolean;
  errors: string[];
  summary: {
    witnessed: Ratio;
    checkedSuites: string[];
  };
}

const DEFAULT_TOLERANCE = {
  maxCaughtDrop: 1,
  maxKeptDrop: 1,
};

export function loadFloors(floorsPath = path.join(ROOT_DIR, 'results', 'floors.json')): FloorsConfig {
  const parsed = JSON.parse(fs.readFileSync(floorsPath, 'utf8')) as FloorsConfig;
  return {
    storedRunId: parsed.storedRunId,
    ...(parsed.v1RunId ? { v1RunId: parsed.v1RunId } : {}),
    ...(parsed.injectRunId ? { injectRunId: parsed.injectRunId } : {}),
    tolerance: {
      maxCaughtDrop: parsed.tolerance?.maxCaughtDrop ?? DEFAULT_TOLERANCE.maxCaughtDrop,
      maxKeptDrop: parsed.tolerance?.maxKeptDrop ?? DEFAULT_TOLERANCE.maxKeptDrop,
    },
  };
}

export function evaluateCiCheck(opts: {
  stored: MetricsReport;
  current: MetricsReport;
  tolerance?: { maxCaughtDrop: number; maxKeptDrop: number };
}): CiCheckResult {
  const maxCaughtDrop = opts.tolerance?.maxCaughtDrop ?? DEFAULT_TOLERANCE.maxCaughtDrop;
  const maxKeptDrop = opts.tolerance?.maxKeptDrop ?? DEFAULT_TOLERANCE.maxKeptDrop;
  const errors: string[] = [];

  // 1. All mutants must be witnessed
  const witnessed = opts.current.mutants.witnessed;
  const totalMutants = opts.current.mutants.total;
  if (totalMutants <= 0 || witnessed.n !== totalMutants || witnessed.of !== totalMutants) {
    errors.push(
      `Witness check failed: got ${witnessed.n} of ${witnessed.of} valid witnesses, expected ${totalMutants} of ${totalMutants}.`,
    );
  }

  // 2. Baseline and control suites must be present and 100% clean-kept with zero holdout false alarms
  const currentById = new Map(opts.current.suites.map((s) => [s.id, s]));
  for (const requiredId of ['baseline', 'aria-control']) {
    if (!currentById.has(requiredId)) {
      errors.push(`Missing required suite "${requiredId}" in CI metrics.`);
    }
  }

  for (const suite of opts.current.suites) {
    if (suite.arm === 'baseline' || suite.arm === 'aria-control') {
      const apps = Object.keys(suite.perApp).sort();
      if (apps.length === 0) {
        errors.push(`Suite "${suite.id}" has no app entries in CI metrics.`);
      }
      for (const app of apps) {
        const m = suite.perApp[app];
        if (m.kept.of === 0 || m.kept.n !== m.kept.of || m.broken > 0 || m.flaky > 0) {
          errors.push(
            `Suite "${suite.id}" on "${app}" is not 100% clean-kept: kept ${m.kept.n} of ${m.kept.of} (broken=${m.broken}, flaky=${m.flaky}).`,
          );
        }
        if (m.holdoutFalseAlarms.n > 0) {
          errors.push(
            `Suite "${suite.id}" on "${app}" had ${m.holdoutFalseAlarms.n} of ${m.holdoutFalseAlarms.of} holdout false alarms (expected 0).`,
          );
        }
      }
    }
  }

  // 3. Compare every suite and app in current against stored floors
  const storedById = new Map(opts.stored.suites.map((s) => [s.id, s]));
  const checkedSuites: string[] = [];

  for (const curSuite of opts.current.suites) {
    checkedSuites.push(curSuite.id);
    const storedSuite = storedById.get(curSuite.id);
    if (!storedSuite) {
      errors.push(`Suite "${curSuite.id}" is present in CI metrics but missing from stored metrics "${opts.stored.runId}".`);
      continue;
    }

    for (const app of Object.keys(storedSuite.perApp).sort()) {
      if (!curSuite.perApp[app]) {
        errors.push(`Suite "${curSuite.id}" app "${app}" is in stored metrics "${opts.stored.runId}" but missing from CI metrics.`);
      }
    }

    const apps = Object.keys(curSuite.perApp).sort();
    for (const app of apps) {
      const curApp = curSuite.perApp[app];
      const storedApp = storedSuite.perApp[app];
      if (!storedApp) {
        errors.push(
          `Suite "${curSuite.id}" app "${app}" is present in CI metrics but missing from stored metrics "${opts.stored.runId}".`,
        );
        continue;
      }

      const caughtDrop = storedApp.caught.n - curApp.caught.n;
      if (caughtDrop > maxCaughtDrop) {
        errors.push(
          `Suite "${curSuite.id}" on "${app}" lost ${caughtDrop} caught mutants (stored ${storedApp.caught.n} of ${storedApp.caught.of}, new ${curApp.caught.n} of ${curApp.caught.of}, tolerance ${maxCaughtDrop}).`,
        );
      }

      const keptDrop = storedApp.kept.n - curApp.kept.n;
      if (keptDrop > maxKeptDrop) {
        errors.push(
          `Suite "${curSuite.id}" on "${app}" lost ${keptDrop} kept tests (stored ${storedApp.kept.n} of ${storedApp.kept.of}, new ${curApp.kept.n} of ${curApp.kept.of}, tolerance ${maxKeptDrop}).`,
        );
      }
    }
  }

  checkedSuites.sort();
  return {
    ok: errors.length === 0,
    errors,
    summary: {
      witnessed,
      checkedSuites,
    },
  };
}

function parseFlags(argv: string[]): Map<string, string | boolean> {
  const flags = new Map<string, string | boolean>();
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const eq = token.indexOf('=');
      if (eq !== -1) {
        flags.set(token.slice(2, eq), token.slice(eq + 1));
      } else {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags.set(token.slice(2), next);
          i += 1;
        } else {
          flags.set(token.slice(2), true);
        }
      }
    }
  }
  return flags;
}

function getStr(flags: Map<string, string | boolean>, key: string): string | undefined {
  const v = flags.get(key);
  return typeof v === 'string' ? v : undefined;
}

function resolveMetricsPath(target: string, resultsDir: string): string {
  const direct = path.resolve(target);
  if (fs.existsSync(direct) && fs.statSync(direct).isFile()) {
    return direct;
  }
  const asDir = path.join(direct, 'metrics.json');
  if (fs.existsSync(asDir)) {
    return asDir;
  }
  const underResults = path.join(resultsDir, target, 'metrics.json');
  if (fs.existsSync(underResults)) {
    return underResults;
  }
  throw new Error(`Could not find metrics.json for "${target}" (checked ${direct}, ${asDir}, ${underResults})`);
}

function main(): void {
  const flags = parseFlags(process.argv.slice(2));

  if (flags.get('verify-freeze') === true) {
    const freezePath = path.resolve(getStr(flags, 'freeze') ?? path.join(ROOT_DIR, 'frozen.json'));
    const mutantsDir = getStr(flags, 'mutants-dir') ? path.resolve(getStr(flags, 'mutants-dir')!) : undefined;
    verifyFreezeFile(ROOT_DIR, freezePath, mutantsDir);
    process.stdout.write(`Freeze verification passed (${freezePath}${mutantsDir ? `, mutants=${mutantsDir}` : ''}).\n`);
    return;
  }

  const resultsDir = path.resolve(getStr(flags, 'results-dir') ?? path.join(ROOT_DIR, 'results'));
  const floorsPath = path.resolve(getStr(flags, 'floors') ?? path.join(resultsDir, 'floors.json'));
  const floors = fs.existsSync(floorsPath) ? loadFloors(floorsPath) : null;

  const storedArg = getStr(flags, 'stored') ?? floors?.storedRunId;
  const newArg = getStr(flags, 'new');

  if (!storedArg || storedArg === 'TBD') {
    throw new Error('ci-check requires --stored <runId> (or a non-TBD storedRunId in results/floors.json)');
  }
  if (!newArg) {
    throw new Error('ci-check requires --new <dir>');
  }

  const storedPath = resolveMetricsPath(storedArg, resultsDir);
  const newPath = resolveMetricsPath(newArg, resultsDir);

  const stored = JSON.parse(fs.readFileSync(storedPath, 'utf8')) as MetricsReport;
  const current = JSON.parse(fs.readFileSync(newPath, 'utf8')) as MetricsReport;

  const res = evaluateCiCheck({
    stored,
    current,
    tolerance: floors?.tolerance ?? DEFAULT_TOLERANCE,
  });

  if (!res.ok) {
    process.stderr.write(`CI check FAILED (${res.errors.length} issue(s)):\n`);
    for (const err of res.errors) {
      process.stderr.write(`  - ${err}\n`);
    }
    process.exitCode = 1;
    return;
  }

  process.stdout.write(
    `CI check PASSED: witnesses ${res.summary.witnessed.n} of ${res.summary.witnessed.of}; ` +
      `checked ${res.summary.checkedSuites.length} suites (${res.summary.checkedSuites.join(', ')}).\n`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.stack || err.message : String(err)}\n`);
    process.exitCode = 1;
  }
}
