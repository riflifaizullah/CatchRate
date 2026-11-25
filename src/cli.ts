import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  freezeBaseline,
  runMatrix,
  runWitnesses,
  sha256LF,
  type MatrixTarget,
  type WitnessReport,
} from './matrix.ts';
import { assertCompleteRows, computeMetrics, type SuiteManifest, type WitnessSummaryItem } from './metrics.ts';
import { loadMutantsFromDir } from './mutate.ts';
import type { RawRow } from './reporter.ts';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const DEFAULT_APPS = ['tasklist', 'helpdesk', 'klinik'];

function parseArgs(argv: string[]): { cmd: string; flags: Map<string, string | boolean> } {
  const cmd = argv[0] || '';
  const flags = new Map<string, string | boolean>();
  for (let i = 1; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=');
      if (eqIdx !== -1) {
        flags.set(token.slice(2, eqIdx), token.slice(eqIdx + 1));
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
  return { cmd, flags };
}

function getStringFlag(flags: Map<string, string | boolean>, key: string): string | undefined {
  const v = flags.get(key);
  return typeof v === 'string' ? v : undefined;
}

function getBaselineSha(): string {
  const frozenPath = path.join(ROOT_DIR, 'suites', 'baseline', 'FROZEN.json');
  return fs.existsSync(frozenPath) ? sha256LF(fs.readFileSync(frozenPath, 'utf8')) : '';
}

function getGitCommit(): string {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: ROOT_DIR,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

function getPlaywrightVersion(): string {
  return JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'node_modules', '@playwright', 'test', 'package.json'), 'utf8'))
    .version as string;
}

function loadWitnessResults(file: string): WitnessSummaryItem[] | undefined {
  if (!fs.existsSync(file)) return undefined;
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as WitnessReport;
  return parsed.results.map((r) => ({ id: r.id, kind: r.kind, valid: r.valid }));
}

function printWitnessTable(report: WitnessReport): void {
  const header = ['ID', 'App', 'Class', 'Kind', 'Clean', 'MutantFail', 'Status'];
  const rows = report.results.map((r) => [
    r.id,
    r.app,
    r.class,
    r.kind,
    `${r.cleanPassed}/${r.cleanTotal}`,
    `${r.mutantFailed}/${r.mutantTotal}`,
    r.valid ? 'VALID' : `INVALID (${r.error ?? 'failed'})`,
  ]);
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  const fmt = (cols: string[]) => cols.map((c, i) => c.padEnd(widths[i])).join('  ');
  process.stdout.write(`${fmt(header)}\n`);
  process.stdout.write(`${widths.map((w) => '-'.repeat(w)).join('  ')}\n`);
  for (const row of rows) {
    process.stdout.write(`${fmt(row)}\n`);
  }
  process.stdout.write(
    `\nSummary: ${report.summary.valid}/${report.summary.total} valid (dsl=${report.summary.dsl}, playwright=${report.summary.playwright})\n`,
  );
}

function resolveSuiteSpec(suite: string, app: string): string {
  if (suite === 'baseline') {
    return path.join(ROOT_DIR, 'suites', 'baseline', `${app}.spec.ts`);
  }
  return path.join(ROOT_DIR, 'suites', 'generated', suite, `${app}.spec.ts`);
}

function loadSuiteManifest(suite: string, allowMissing = false): SuiteManifest {
  if (suite === 'baseline') {
    const frozenPath = path.join(ROOT_DIR, 'suites', 'baseline', 'FROZEN.json');
    const author = fs.existsSync(frozenPath)
      ? (JSON.parse(fs.readFileSync(frozenPath, 'utf8')).author as string) || 'gemini-4-neon'
      : 'gemini-4-neon';
    return {
      id: 'baseline',
      arm: 'baseline',
      author,
      model: null,
      modelDigest: null,
      repair: false,
      seed: null,
    };
  }
  const manifestPath = path.join(ROOT_DIR, 'suites', 'generated', suite, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    return JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as SuiteManifest;
  }
  if (!allowMissing) throw new Error(`Suite "${suite}" has no ${manifestPath}`);
  return {
    id: suite,
    arm: 'dsl',
    author: 'unknown',
    model: null,
    modelDigest: null,
    repair: false,
    seed: null,
  };
}

async function main(): Promise<void> {
  const { cmd, flags } = parseArgs(process.argv.slice(2));

  if (cmd === 'freeze-baseline') {
    const baselineDir = path.join(ROOT_DIR, 'suites', 'baseline');
    const appsFlag = getStringFlag(flags, 'apps');
    const apps = appsFlag ? appsFlag.split(',').map((s) => s.trim()).filter(Boolean) : DEFAULT_APPS;
    const frozen = freezeBaseline(baselineDir, apps);
    process.stdout.write(`Froze baseline (${frozen.author}):\n${JSON.stringify(frozen.files, null, 2)}\n`);
    return;
  }

  if (cmd === 'witness') {
    const mutantsDir = path.resolve(getStringFlag(flags, 'dir') ?? path.join(ROOT_DIR, 'mutants'));
    const appsDir = path.resolve(getStringFlag(flags, 'apps-dir') ?? path.join(ROOT_DIR, 'apps'));
    const outputPath = path.resolve(getStringFlag(flags, 'out') ?? path.join(ROOT_DIR, 'results', 'witness.json'));
    const report = await runWitnesses({
      rootDir: ROOT_DIR,
      appsDir,
      mutantsDir,
      workDir: path.join(ROOT_DIR, '.work'),
      outputPath,
    });
    printWitnessTable(report);
    process.stdout.write(`Wrote ${outputPath}\n`);
    if (!report.allValid) {
      process.exitCode = 1;
    }
    return;
  }

  if (cmd === 'matrix') {
    const suites = (getStringFlag(flags, 'suites') ?? 'baseline')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const apps = (getStringFlag(flags, 'apps') ?? DEFAULT_APPS.join(','))
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const appsDir = path.resolve(getStringFlag(flags, 'apps-dir') ?? path.join(ROOT_DIR, 'apps'));
    const cleanOnly = flags.get('clean-only') === true;
    const rawDirFlag = getStringFlag(flags, 'dir');
    const mutantsDir = cleanOnly
      ? undefined
      : rawDirFlag
        ? path.resolve(rawDirFlag)
        : path.join(ROOT_DIR, 'mutants');
    const runId = getStringFlag(flags, 'run-id') ?? `run-${Date.now()}`;
    const resultDir = path.join(ROOT_DIR, 'results', runId);
    const rawLogPath = path.join(resultDir, 'raw.jsonl');
    const specOverride = getStringFlag(flags, 'spec');

    const targets: MatrixTarget[] = [];
    for (const suite of suites) {
      for (const app of apps) {
        targets.push({
          suite,
          app,
          specPath: specOverride ? path.resolve(specOverride) : resolveSuiteSpec(suite, app),
        });
      }
    }

    const { timings } = await runMatrix({
      rootDir: ROOT_DIR,
      appsDir,
      workDir: path.join(ROOT_DIR, '.work'),
      rawLogPath,
      mutantsDir,
      targets,
    });

    const rows: RawRow[] = fs.existsSync(rawLogPath)
      ? fs
          .readFileSync(rawLogPath, 'utf8')
          .trim()
          .split('\n')
          .filter(Boolean)
          .map((l) => JSON.parse(l) as RawRow)
      : [];
    const mutants = mutantsDir && fs.existsSync(mutantsDir) ? loadMutantsFromDir(mutantsDir).map((x) => x.mutant) : [];
    const manifests = suites.map((s) => loadSuiteManifest(s, specOverride !== undefined));
    assertCompleteRows(rows, manifests, mutants);
    const metrics = computeMetrics({
      runId,
      commit: getGitCommit(),
      env: { playwright: getPlaywrightVersion() },
      frozen: { baselineSha: getBaselineSha() },
      rows,
      manifests,
      mutants,
      witnessResults: loadWitnessResults(path.join(ROOT_DIR, 'results', 'witness.json')),
    });
    const metricsPath = path.join(resultDir, 'metrics.json');
    fs.writeFileSync(metricsPath, `${JSON.stringify(metrics, null, 2)}\n`, 'utf8');

    for (const t of timings) {
      process.stdout.write(
        `${t.suite}/${t.app}: kept=${t.keptCount} filter=${(t.filterMs / 1000).toFixed(2)}s holdout=${(t.holdoutMs / 1000).toFixed(2)}s mutants=${(t.mutantsMs / 1000).toFixed(2)}s\n`,
      );
    }
    process.stdout.write(`Wrote ${rawLogPath} and ${metricsPath}\n`);
    return;
  }

  if (cmd === 'metrics') {
    const rawPath = getStringFlag(flags, 'raw');
    if (!rawPath) {
      throw new Error('metrics requires --raw <path/to/raw.jsonl>');
    }
    const mutantsDir = getStringFlag(flags, 'dir');
    const witnessPath = getStringFlag(flags, 'witness');
    const outPath = getStringFlag(flags, 'out');
    const runId = getStringFlag(flags, 'run-id') ?? path.basename(path.dirname(path.resolve(rawPath)));

    const rows: RawRow[] = fs
      .readFileSync(path.resolve(rawPath), 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as RawRow);
    const suiteIds = [...new Set(rows.map((r) => r.suite))].sort();
    const manifests = suiteIds.map((s) => loadSuiteManifest(s));
    const mutants = mutantsDir ? loadMutantsFromDir(mutantsDir).map((x) => x.mutant) : [];
    const witnessResults = witnessPath ? loadWitnessResults(path.resolve(witnessPath)) : undefined;
    assertCompleteRows(rows, manifests, mutants);

    const report = computeMetrics({
      runId,
      commit: getGitCommit(),
      env: { playwright: getPlaywrightVersion() },
      frozen: { baselineSha: getBaselineSha() },
      rows,
      manifests,
      mutants,
      witnessResults,
    });
    const serialized = `${JSON.stringify(report, null, 2)}\n`;
    if (outPath) {
      fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
      fs.writeFileSync(path.resolve(outPath), serialized, 'utf8');
      process.stdout.write(`Wrote ${path.resolve(outPath)}\n`);
    } else {
      process.stdout.write(serialized);
    }
    return;
  }

  process.stderr.write(
    'Usage: node src/cli.ts <freeze-baseline|witness|matrix|metrics> [options]\n',
  );
  process.exitCode = 1;
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.stack || err.message : String(err)}\n`);
  process.exitCode = 1;
});
