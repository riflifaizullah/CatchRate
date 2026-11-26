import { spawn, type SpawnOptions } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { AppConfigSchema, compileScriptToSpec } from './dsl.ts';
import { verifyFreezeFile } from './freeze.ts';
import { applyMutant, loadMutantsFromDir, normalizeLF, type Mutant } from './mutate.ts';
import type { RawPhase, RawRow, RepairDiagRow } from './reporter.ts';
import { startApp } from './serve.ts';

export interface BaselineFrozen {
  author: string;
  files: Record<string, string>;
}

export function sha256LF(content: string): string {
  return crypto.createHash('sha256').update(normalizeLF(content), 'utf8').digest('hex');
}

export function freezeBaseline(baselineDir: string, apps: readonly string[] = ['tasklist', 'helpdesk', 'klinik']): BaselineFrozen {
  if (fs.existsSync(path.join(baselineDir, 'FROZEN.json'))) {
    throw new Error(`Baseline is already frozen in ${baselineDir}. Delete FROZEN.json by hand to refreeze, and log why.`);
  }
  const files: Record<string, string> = {};
  for (const app of [...apps].sort()) {
    const specPath = path.join(baselineDir, `${app}.spec.ts`);
    if (!fs.existsSync(specPath)) {
      throw new Error(`Missing baseline spec: ${specPath}`);
    }
    files[app] = sha256LF(fs.readFileSync(specPath, 'utf8'));
  }
  const frozen: BaselineFrozen = {
    author: 'gemini-4-neon',
    files,
  };
  fs.writeFileSync(path.join(baselineDir, 'FROZEN.json'), `${JSON.stringify(frozen, null, 2)}\n`, 'utf8');
  return frozen;
}

export function verifyBaselineFreeze(baselineDir: string, apps: readonly string[]): BaselineFrozen {
  const frozenPath = path.join(baselineDir, 'FROZEN.json');
  if (!fs.existsSync(frozenPath)) {
    throw new Error(`Refusing to run baseline: missing ${frozenPath}. Run "node src/cli.ts freeze-baseline" first.`);
  }
  const frozen = JSON.parse(fs.readFileSync(frozenPath, 'utf8')) as BaselineFrozen;
  if (!frozen || typeof frozen.files !== 'object') {
    throw new Error(`Invalid FROZEN.json at ${frozenPath}`);
  }
  for (const app of apps) {
    const expected = frozen.files[app];
    if (!expected) {
      throw new Error(`Baseline FROZEN.json missing hash for app "${app}"`);
    }
    const specPath = path.join(baselineDir, `${app}.spec.ts`);
    if (!fs.existsSync(specPath)) {
      throw new Error(`Baseline spec missing for app "${app}": ${specPath}`);
    }
    const actual = sha256LF(fs.readFileSync(specPath, 'utf8'));
    if (actual !== expected) {
      throw new Error(
        `Baseline hash mismatch for "${app}": expected ${expected}, got ${actual}. Refusing to run modified baseline.`,
      );
    }
  }
  return frozen;
}

/**
 * Like spawnSync, but the event loop keeps running. A blocked loop lets pooled keep-alive sockets
 * go stale while Playwright runs, and on Linux the next health check then fails with "other side closed".
 */
function spawnAsync(
  cmd: string,
  args: string[],
  opts: SpawnOptions,
): Promise<{ error?: Error; status: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { ...opts, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout?.setEncoding('utf8').on('data', (d: string) => (stdout += d));
    child.stderr?.setEncoding('utf8').on('data', (d: string) => (stderr += d));
    child.once('error', (error) => resolve({ error, status: null, stdout, stderr }));
    child.once('close', (status) => resolve({ status, stdout, stderr }));
  });
}

interface PlaywrightRunOptions {
  rootDir: string;
  appsDir: string;
  workDir: string;
  specPath: string;
  baseUrl: string;
  rawLogPath: string;
  suite: string;
  app: string;
  variant: string;
  phase: RawPhase;
  firstRep: number;
  reps: number;
  testListPath?: string;
}

async function runPlaywrightOnce(opts: PlaywrightRunOptions): Promise<RawRow[]> {
  const pwCli = path.join(opts.rootDir, 'node_modules', '@playwright', 'test', 'cli.js');
  const reporterPath = path.join(opts.rootDir, 'src', 'reporter.ts');
  const errorLogPath = path.join(opts.workDir, `pw-errors-${crypto.randomBytes(4).toString('hex')}.jsonl`);
  const outputDir = path.join(opts.workDir, 'pw-results');
  const relSpec = path.relative(opts.rootDir, opts.specPath).replaceAll('\\', '/');

  fs.mkdirSync(path.dirname(opts.rawLogPath), { recursive: true });
  fs.mkdirSync(opts.workDir, { recursive: true });

  const prevSize = fs.existsSync(opts.rawLogPath) ? fs.statSync(opts.rawLogPath).size : 0;

  const args = [pwCli, 'test', relSpec, `--reporter=${reporterPath}`, `--repeat-each=${opts.reps}`];
  if (opts.testListPath) {
    args.push(`--test-list=${opts.testListPath}`);
  }

  const res = await spawnAsync(process.execPath, args, {
    cwd: opts.rootDir,
    shell: false,
    env: {
      ...process.env,
      CATCHRATE_BASE_URL: opts.baseUrl,
      CATCHRATE_RAW_LOG: opts.rawLogPath,
      CATCHRATE_ERROR_LOG: errorLogPath,
      CATCHRATE_SUITE: opts.suite,
      CATCHRATE_APP: opts.app,
      CATCHRATE_VARIANT: opts.variant,
      CATCHRATE_PHASE: opts.phase,
      CATCHRATE_REP: String(opts.firstRep),
      CATCHRATE_OUTPUT_DIR: outputDir,
      CATCHRATE_APPS_DIR: opts.appsDir,
    },
  });

  if (res.error) {
    throw new Error(`Playwright spawn error: ${res.error.message}`);
  }

  if (fs.existsSync(errorLogPath)) {
    const errContent = fs.readFileSync(errorLogPath, 'utf8').trim();
    fs.rmSync(errorLogPath, { force: true });
    if (errContent) {
      throw new Error(`Playwright setup/global error on ${opts.suite}/${opts.app}/${opts.variant}: ${errContent}`);
    }
  }

  let newRows: RawRow[] = [];
  if (fs.existsSync(opts.rawLogPath)) {
    const buf = fs.readFileSync(opts.rawLogPath);
    if (buf.length > prevSize) {
      const added = buf.subarray(prevSize).toString('utf8').trim();
      if (added) {
        newRows = added.split('\n').map((line) => JSON.parse(line) as RawRow);
      }
    }
  }

  if (newRows.length === 0) {
    throw new Error(
      `Playwright produced zero test results for ${opts.suite}/${opts.app}/${opts.variant} (exit=${res.status}). stderr: ${res.stderr.trim()} stdout: ${res.stdout.trim()}`,
    );
  }

  return newRows;
}

function writeTestListFile(filePath: string, rootDir: string, specPath: string, testTitles: string[]): void {
  const relSpec = path.relative(rootDir, specPath).replaceAll('\\', '/');
  const content = testTitles.map((title) => `${relSpec} › ${title}`).join('\n') + '\n';
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

export interface MatrixTarget {
  suite: string;
  app: string;
  specPath: string;
  arm?: 'baseline' | 'aria-control' | 'dsl' | 'freeform';
}

export interface MatrixOptions {
  rootDir: string;
  appsDir: string;
  workDir: string;
  rawLogPath: string;
  mutantsDir?: string;
  targets: MatrixTarget[];
  baselineDir?: string;
  freezePath?: string;
}

export async function runPlaywrightDiagnostic(opts: {
  rootDir: string;
  appsDir: string;
  workDir: string;
  specPath: string;
  baseUrl: string;
  suite: string;
  app: string;
  reps: number;
  captureFailureAria: boolean;
}): Promise<{ rows: RawRow[]; diagnostics: RepairDiagRow[] }> {
  const pwCli = path.join(opts.rootDir, 'node_modules', '@playwright', 'test', 'cli.js');
  const reporterPath = path.join(opts.rootDir, 'src', 'reporter.ts');
  const id = crypto.randomBytes(4).toString('hex');
  const rawLogPath = path.join(opts.workDir, `diag-raw-${id}.jsonl`);
  const diagLogPath = path.join(opts.workDir, `diag-info-${id}.jsonl`);
  const errorLogPath = path.join(opts.workDir, `diag-err-${id}.jsonl`);
  const outputDir = path.join(opts.workDir, 'pw-results');
  const relSpec = path.relative(opts.rootDir, opts.specPath).replaceAll('\\', '/');

  fs.mkdirSync(opts.workDir, { recursive: true });
  const args = [pwCli, 'test', relSpec, `--reporter=${reporterPath}`, `--repeat-each=${opts.reps}`];

  try {
    const res = await spawnAsync(process.execPath, args, {
      cwd: opts.rootDir,
      shell: false,
      env: {
        ...process.env,
        CATCHRATE_BASE_URL: opts.baseUrl,
        CATCHRATE_RAW_LOG: rawLogPath,
        CATCHRATE_REPAIR_DIAG_LOG: diagLogPath,
        CATCHRATE_ERROR_LOG: errorLogPath,
        CATCHRATE_CAPTURE_FAILURE_ARIA: opts.captureFailureAria ? '1' : '0',
        CATCHRATE_SUITE: opts.suite,
        CATCHRATE_APP: opts.app,
        CATCHRATE_VARIANT: 'clean',
        CATCHRATE_PHASE: 'filter',
        CATCHRATE_REP: '1',
        CATCHRATE_OUTPUT_DIR: outputDir,
        CATCHRATE_APPS_DIR: opts.appsDir,
      },
    });
    if (res.error) {
      throw new Error(`Playwright diagnostic spawn error: ${res.error.message}`);
    }
    if (fs.existsSync(errorLogPath)) {
      const errContent = fs.readFileSync(errorLogPath, 'utf8').trim();
      if (errContent) {
        throw new Error(`Playwright diagnostic setup error: ${errContent}`);
      }
    }
    const rows: RawRow[] = fs.existsSync(rawLogPath)
      ? fs
          .readFileSync(rawLogPath, 'utf8')
          .trim()
          .split('\n')
          .filter(Boolean)
          .map((l) => JSON.parse(l) as RawRow)
      : [];
    const diagnostics: RepairDiagRow[] = fs.existsSync(diagLogPath)
      ? fs
          .readFileSync(diagLogPath, 'utf8')
          .trim()
          .split('\n')
          .filter(Boolean)
          .map((l) => JSON.parse(l) as RepairDiagRow)
      : [];
    return { rows, diagnostics };
  } finally {
    fs.rmSync(rawLogPath, { force: true });
    fs.rmSync(diagLogPath, { force: true });
    fs.rmSync(errorLogPath, { force: true });
  }
}

export interface MatrixTiming {
  suite: string;
  app: string;
  filterMs: number;
  holdoutMs: number;
  keptCount: number;
  mutantsMs: number;
}

export async function runMatrix(opts: MatrixOptions): Promise<{ timings: MatrixTiming[] }> {
  const baselineTargets = opts.targets.filter((t) => t.suite === 'baseline');
  if (baselineTargets.length > 0) {
    const baselineDir = opts.baselineDir ?? path.join(opts.rootDir, 'suites', 'baseline');
    verifyBaselineFreeze(
      baselineDir,
      baselineTargets.map((t) => t.app),
    );
  }

  const allMutants: Mutant[] = opts.mutantsDir
    ? loadMutantsFromDir(opts.mutantsDir).map((x) => x.mutant)
    : [];

  // Enforce freeze gate before running dsl/freeform/aria-control suites against non-tasklist mutants
  if (allMutants.length > 0) {
    let needsFreezeCheck = false;
    for (const target of opts.targets) {
      if (target.app === 'tasklist') continue;
      const appHasMutants = allMutants.some((m) => m.app === target.app);
      if (!appHasMutants) continue;
      let arm = target.arm;
      if (!arm) {
        const manifestPath = path.join(opts.rootDir, 'suites', 'generated', target.suite, 'manifest.json');
        if (fs.existsSync(manifestPath)) {
          arm = (JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { arm?: MatrixTarget['arm'] }).arm;
        }
      }
      if (arm === 'dsl' || arm === 'freeform' || arm === 'aria-control') {
        needsFreezeCheck = true;
        break;
      }
    }
    if (needsFreezeCheck) {
      verifyFreezeFile(opts.rootDir, opts.freezePath, opts.mutantsDir);
    }
  }

  if (fs.existsSync(opts.rawLogPath)) {
    throw new Error(`${opts.rawLogPath} already exists. Mixing two runs would corrupt the counts. Use a new run id.`);
  }
  fs.mkdirSync(opts.workDir, { recursive: true });
  const timings: MatrixTiming[] = [];

  for (const target of opts.targets) {
    const appDir = path.join(opts.appsDir, target.app);
    if (!fs.existsSync(path.join(appDir, 'server.ts'))) {
      throw new Error(`App not found: ${appDir}`);
    }
    if (!fs.existsSync(target.specPath)) {
      throw new Error(`Spec not found: ${target.specPath}`);
    }

    // A suite whose every script was rejected has no tests. Playwright treats that as an error, here it is a zero.
    if (!/\btest\(/.test(fs.readFileSync(target.specPath, 'utf8'))) {
      timings.push({ suite: target.suite, app: target.app, filterMs: 0, holdoutMs: 0, keptCount: 0, mutantsMs: 0 });
      continue;
    }

    // 1. Clean filter (5 reps)
    const filterStart = Date.now();
    const filterOutcomes = new Map<string, { pass: number; fail: number }>();
    const cleanFilterApp = await startApp(appDir);
    try {
      if (!(await cleanFilterApp.healthCheck())) {
        throw new Error(`Pre-run health check failed on clean ${target.app} (filter)`);
      }
      const rows = await runPlaywrightOnce({
        rootDir: opts.rootDir,
        appsDir: opts.appsDir,
        workDir: opts.workDir,
        specPath: target.specPath,
        baseUrl: cleanFilterApp.url,
        rawLogPath: opts.rawLogPath,
        suite: target.suite,
        app: target.app,
        variant: 'clean',
        phase: 'filter',
        firstRep: 1,
        reps: 5,
      });
      for (const r of rows) {
        const entry = filterOutcomes.get(r.test) ?? { pass: 0, fail: 0 };
        if (r.status === 'pass') entry.pass += 1;
        else entry.fail += 1;
        filterOutcomes.set(r.test, entry);
      }
      if (!(await cleanFilterApp.healthCheck())) {
        throw new Error(`Post-run health check failed on clean ${target.app} (filter)`);
      }
    } finally {
      await cleanFilterApp.stop();
    }
    const filterMs = Date.now() - filterStart;

    const keptTests = [...filterOutcomes.entries()]
      .filter(([, counts]) => counts.pass === 5 && counts.fail === 0)
      .map(([name]) => name)
      .sort();

    // 2. Clean holdout (5 reps of kept tests)
    const holdoutStart = Date.now();
    const keptListPath = path.join(
      opts.workDir,
      `kept-${target.suite}-${target.app}-${crypto.randomBytes(4).toString('hex')}.list`,
    );

    if (keptTests.length > 0) {
      writeTestListFile(keptListPath, opts.rootDir, target.specPath, keptTests);
      const cleanHoldoutApp = await startApp(appDir);
      try {
        if (!(await cleanHoldoutApp.healthCheck())) {
          throw new Error(`Pre-run health check failed on clean ${target.app} (holdout)`);
        }
        await runPlaywrightOnce({
          rootDir: opts.rootDir,
          appsDir: opts.appsDir,
          workDir: opts.workDir,
          specPath: target.specPath,
          baseUrl: cleanHoldoutApp.url,
          rawLogPath: opts.rawLogPath,
          suite: target.suite,
          app: target.app,
          variant: 'clean',
          phase: 'holdout',
          firstRep: 1,
          reps: 5,
          testListPath: keptListPath,
        });
        if (!(await cleanHoldoutApp.healthCheck())) {
          throw new Error(`Post-run health check failed on clean ${target.app} (holdout)`);
        }
      } finally {
        await cleanHoldoutApp.stop();
      }
    }
    const holdoutMs = Date.now() - holdoutStart;

    // 3. Mutants (run kept once, rerun only failures twice -> 3/3 = caught)
    const mutantsStart = Date.now();
    const appMutants = allMutants.filter((m) => m.app === target.app);
    if (keptTests.length > 0 && appMutants.length > 0) {
      for (const mutant of appMutants) {
        const mutatedDir = applyMutant(appDir, opts.workDir, mutant);
        try {
          const running = await startApp(mutatedDir);
          try {
            if (!(await running.healthCheck())) {
              throw new Error(`Pre-run health check failed on mutant ${mutant.id}`);
            }
            const rep1Rows = await runPlaywrightOnce({
              rootDir: opts.rootDir,
              appsDir: opts.appsDir,
              workDir: opts.workDir,
              specPath: target.specPath,
              baseUrl: running.url,
              rawLogPath: opts.rawLogPath,
              suite: target.suite,
              app: target.app,
              variant: mutant.id,
              phase: 'mutant',
              firstRep: 1,
              reps: 1,
              testListPath: keptListPath,
            });
            const failedInRep1 = rep1Rows.filter((r) => r.status === 'fail').map((r) => r.test);
            if (failedInRep1.length > 0) {
              const failListPath = path.join(
                opts.workDir,
                `fail-${mutant.id}-${crypto.randomBytes(4).toString('hex')}.list`,
              );
              writeTestListFile(failListPath, opts.rootDir, target.specPath, failedInRep1);
              try {
                await runPlaywrightOnce({
                  rootDir: opts.rootDir,
                  appsDir: opts.appsDir,
                  workDir: opts.workDir,
                  specPath: target.specPath,
                  baseUrl: running.url,
                  rawLogPath: opts.rawLogPath,
                  suite: target.suite,
                  app: target.app,
                  variant: mutant.id,
                  phase: 'mutant',
                  firstRep: 2,
                  reps: 2,
                  testListPath: failListPath,
                });
              } finally {
                fs.rmSync(failListPath, { force: true });
              }
            }
            if (!(await running.healthCheck())) {
              throw new Error(`Post-run health check failed on mutant ${mutant.id}`);
            }
          } finally {
            await running.stop();
          }
        } finally {
          fs.rmSync(mutatedDir, { recursive: true, force: true });
        }
      }
    }
    fs.rmSync(keptListPath, { force: true });
    const mutantsMs = Date.now() - mutantsStart;

    timings.push({
      suite: target.suite,
      app: target.app,
      filterMs,
      holdoutMs,
      keptCount: keptTests.length,
      mutantsMs,
    });
  }

  return { timings };
}

export interface WitnessResultEntry {
  id: string;
  app: string;
  class: Mutant['class'];
  kind: 'dsl' | 'playwright';
  cleanPassed: number;
  cleanTotal: number;
  mutantFailed: number;
  mutantTotal: number;
  valid: boolean;
  error: string | null;
}

export interface WitnessReport {
  allValid: boolean;
  summary: {
    total: number;
    valid: number;
    dsl: number;
    playwright: number;
  };
  results: WitnessResultEntry[];
}

export async function runWitnesses(opts: {
  rootDir: string;
  appsDir: string;
  mutantsDir: string;
  workDir: string;
  outputPath: string;
}): Promise<WitnessReport> {
  const loaded = loadMutantsFromDir(opts.mutantsDir);
  const witnessWorkDir = path.join(opts.workDir, 'witness');
  fs.mkdirSync(witnessWorkDir, { recursive: true });
  const fixturePath = path.join(opts.rootDir, 'suites', '_shared', 'fixture.ts');
  const fixtureImport = path.relative(witnessWorkDir, fixturePath).replaceAll('\\', '/');

  const results: WitnessResultEntry[] = [];

  for (const { mutant, filePath } of loaded) {
    const entry: WitnessResultEntry = {
      id: mutant.id,
      app: mutant.app,
      class: mutant.class,
      kind: mutant.witness.kind,
      cleanPassed: 0,
      cleanTotal: 5,
      mutantFailed: 0,
      mutantTotal: 5,
      valid: false,
      error: null,
    };

    const appDir = path.join(opts.appsDir, mutant.app);
    const specPath = path.join(witnessWorkDir, `${mutant.id.replace(/[^A-Za-z0-9_-]/g, '_')}.spec.ts`);
    const rawLog = path.join(witnessWorkDir, `${mutant.id.replace(/[^A-Za-z0-9_-]/g, '_')}.raw.jsonl`);
    fs.rmSync(rawLog, { force: true });

    try {
      if (!fs.existsSync(path.join(appDir, 'server.ts'))) {
        throw new Error(`App directory missing server.ts: ${appDir}`);
      }

      if (mutant.witness.kind === 'dsl') {
        const appCfgRaw = JSON.parse(fs.readFileSync(path.join(appDir, 'app.json'), 'utf8'));
        const appCfg = AppConfigSchema.parse(appCfgRaw);
        const compiled = compileScriptToSpec(appCfg, mutant.witness.script, fixtureImport);
        if (!compiled.ok) {
          throw new Error(`DSL compile error (${compiled.reason}): ${compiled.message}`);
        }
        fs.writeFileSync(specPath, compiled.code, 'utf8');
      } else {
        const srcWitnessPath = path.resolve(path.dirname(filePath), mutant.witness.file);
        if (!fs.existsSync(srcWitnessPath)) {
          throw new Error(`Playwright witness file not found: ${srcWitnessPath}`);
        }
        let code = fs.readFileSync(srcWitnessPath, 'utf8');
        // Rewrite relative fixture imports so external witness files resolve to the shared fixture
        code = code.replace(
          /from\s+['"][^'"]*suites\/_shared\/fixture\.ts['"]/g,
          `from '${fixtureImport}'`,
        );
        fs.writeFileSync(specPath, code, 'utf8');
      }

      // 5 reps on clean app (must pass 5/5)
      const cleanApp = await startApp(appDir);
      try {
        if (!(await cleanApp.healthCheck())) {
          throw new Error(`Clean app health check failed before witness for ${mutant.id}`);
        }
        const rows = await runPlaywrightOnce({
          rootDir: opts.rootDir,
          appsDir: opts.appsDir,
          workDir: witnessWorkDir,
          specPath,
          baseUrl: cleanApp.url,
          rawLogPath: rawLog,
          suite: 'witness',
          app: mutant.app,
          variant: 'clean',
          phase: 'filter',
          firstRep: 1,
          reps: 5,
        });
        if (rows.length !== 5) throw new Error(`Witness ${mutant.id} must contain exactly one test`);
        entry.cleanPassed = rows.filter((r) => r.status === 'pass').length;
        if (!(await cleanApp.healthCheck())) {
          throw new Error(`Clean app health check failed after witness for ${mutant.id}`);
        }
      } finally {
        await cleanApp.stop();
      }

      // 5 reps on mutated app (must fail 5/5; server start/health failure is invalid, never a kill)
      const mutatedDir = applyMutant(appDir, witnessWorkDir, mutant);
      try {
        const mutApp = await startApp(mutatedDir);
        try {
          if (!(await mutApp.healthCheck())) {
            throw new Error(`Mutated app health check failed before witness for ${mutant.id}`);
          }
          const rows = await runPlaywrightOnce({
            rootDir: opts.rootDir,
            appsDir: opts.appsDir,
            workDir: witnessWorkDir,
            specPath,
            baseUrl: mutApp.url,
            rawLogPath: rawLog,
            suite: 'witness',
            app: mutant.app,
            variant: mutant.id,
            phase: 'mutant',
            firstRep: 1,
            reps: 5,
          });
          entry.mutantFailed = rows.filter((r) => r.status === 'fail').length;
          if (!(await mutApp.healthCheck())) {
            throw new Error(`Mutated app health check failed after witness for ${mutant.id}`);
          }
        } finally {
          await mutApp.stop();
        }
      } finally {
        fs.rmSync(mutatedDir, { recursive: true, force: true });
      }

      entry.valid = entry.cleanPassed === 5 && entry.mutantFailed === 5;
      if (!entry.valid) {
        entry.error = `Expected clean 5/5 and mutant fail 5/5, got clean ${entry.cleanPassed}/5, mutant fail ${entry.mutantFailed}/5`;
      }
    } catch (err) {
      entry.valid = false;
      entry.error = err instanceof Error ? err.message : String(err);
    } finally {
      fs.rmSync(specPath, { force: true });
      fs.rmSync(rawLog, { force: true });
    }

    results.push(entry);
  }

  const report: WitnessReport = {
    allValid: results.length > 0 && results.every((r) => r.valid),
    summary: {
      total: results.length,
      valid: results.filter((r) => r.valid).length,
      dsl: results.filter((r) => r.kind === 'dsl').length,
      playwright: results.filter((r) => r.kind === 'playwright').length,
    },
    results,
  };

  fs.mkdirSync(path.dirname(opts.outputPath), { recursive: true });
  fs.writeFileSync(opts.outputPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  return report;
}
