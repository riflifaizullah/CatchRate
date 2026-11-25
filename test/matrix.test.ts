import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { runMatrix, runWitnesses, verifyBaselineFreeze } from '../src/matrix.ts';
import { computeMetrics } from '../src/metrics.ts';
import { loadMutantsFromDir } from '../src/mutate.ts';
import type { RawRow } from '../src/reporter.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const FIXTURES_DIR = path.join(ROOT, 'test', 'fixtures');

test('matrix runs 5 filter + 5 holdout + 3 mutant reps (rerun failures only) and handles zero-kept suite', async () => {
  const workDir = path.join(ROOT, '.work', `matrix-test-${Date.now()}`);
  fs.mkdirSync(workDir, { recursive: true });
  const fixtureImport = path
    .relative(workDir, path.join(ROOT, 'suites', '_shared', 'fixture.ts'))
    .replaceAll('\\', '/');

  const mixedSpec = path.join(workDir, 'mixed.spec.ts');
  fs.writeFileSync(
    mixedSpec,
    [
      `import { test, expect } from '${fixtureImport}';`,
      '',
      "test('T1 checks price and increment', async ({ page }) => {",
      "  await page.goto('/');",
      "  await expect(page.getByText('Price: 10')).toBeVisible();",
      "  await page.getByRole('button', { name: 'Add one', exact: true }).click();",
      "  await expect(page.getByText('Count: 1')).toBeVisible();",
      '});',
      '',
      "test('T2 broken always fails', async ({ page }) => {",
      "  await page.goto('/');",
      "  await expect(page.getByText('Never Exists'), { timeout: 300 }).toBeVisible();",
      '});',
      '',
    ].join('\n'),
    'utf8',
  );

  const zeroKeptSpec = path.join(workDir, 'zero.spec.ts');
  fs.writeFileSync(
    zeroKeptSpec,
    [
      `import { test, expect } from '${fixtureImport}';`,
      '',
      "test('Z1 broken', async ({ page }) => {",
      "  await page.goto('/');",
      "  await expect(page.getByText('Nope'), { timeout: 300 }).toBeVisible();",
      '});',
      '',
    ].join('\n'),
    'utf8',
  );

  const rawLog = path.join(workDir, 'raw.jsonl');
  const mutantsDir = path.join(FIXTURES_DIR, 'mutants');

  try {
    await runMatrix({
      rootDir: ROOT,
      appsDir: FIXTURES_DIR,
      workDir: path.join(workDir, 'work'),
      rawLogPath: rawLog,
      mutantsDir,
      targets: [
        { suite: 'mixed', app: 'miniapp', specPath: mixedSpec },
        { suite: 'zero', app: 'miniapp', specPath: zeroKeptSpec },
      ],
    });

    const rows: RawRow[] = fs
      .readFileSync(rawLog, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as RawRow);

    const mutants = loadMutantsFromDir(mutantsDir).map((m) => m.mutant);
    const metrics = computeMetrics({
      runId: 'fixture-matrix',
      commit: 'test',
      rows,
      manifests: [
        { id: 'mixed', arm: 'dsl', author: 'test', model: null, modelDigest: null, repair: false, seed: null },
        { id: 'zero', arm: 'dsl', author: 'test', model: null, modelDigest: null, repair: false, seed: null },
      ],
      mutants,
    });

    const mixedSuite = metrics.suites.find((s) => s.id === 'mixed')!;
    assert.deepEqual(mixedSuite.perApp.miniapp.kept, { n: 1, of: 10 });
    assert.equal(mixedSuite.perApp.miniapp.broken, 1);
    assert.deepEqual(mixedSuite.perApp.miniapp.holdoutFalseAlarms, { n: 0, of: 5 });
    assert.deepEqual(mixedSuite.perApp.miniapp.caught, { n: 2, of: 2 });
    assert.deepEqual(mixedSuite.perApp.miniapp.caughtIds, ['F-01', 'F-02']);
    // F-01 fails on expect(Price: 10) -> assert; F-02 fails on clicking missing button -> action
    assert.deepEqual(mixedSuite.perApp.miniapp.caughtByAssertion, { n: 1, of: 2 });

    const zeroSuite = metrics.suites.find((s) => s.id === 'zero')!;
    assert.deepEqual(zeroSuite.perApp.miniapp.kept, { n: 0, of: 10 });
    assert.equal(zeroSuite.perApp.miniapp.broken, 1);
    assert.deepEqual(zeroSuite.perApp.miniapp.holdoutFalseAlarms, { n: 0, of: 0 });
    assert.deepEqual(zeroSuite.perApp.miniapp.caught, { n: 0, of: 2 });
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test('witness validates DSL and Playwright witnesses (5/5 clean, 5/5 mutant) and marks broken-server mutant invalid', async () => {
  const workDir = path.join(ROOT, '.work', `witness-test-${Date.now()}`);
  fs.mkdirSync(workDir, { recursive: true });
  try {
    const okOut = path.join(workDir, 'witness-ok.json');
    const okRes = await runWitnesses({
      rootDir: ROOT,
      appsDir: FIXTURES_DIR,
      mutantsDir: path.join(FIXTURES_DIR, 'mutants'),
      workDir: path.join(workDir, 'w1'),
      outputPath: okOut,
    });
    assert.equal(okRes.allValid, true);
    assert.equal(okRes.results.length, 2);
    assert.equal(okRes.results[0].kind, 'dsl');
    assert.equal(okRes.results[0].cleanPassed, 5);
    assert.equal(okRes.results[0].mutantFailed, 5);
    assert.equal(okRes.results[1].kind, 'playwright');
    assert.equal(okRes.results[1].cleanPassed, 5);
    assert.equal(okRes.results[1].mutantFailed, 5);

    const brokenOut = path.join(workDir, 'witness-broken.json');
    const brokenRes = await runWitnesses({
      rootDir: ROOT,
      appsDir: FIXTURES_DIR,
      mutantsDir: path.join(FIXTURES_DIR, 'mutants-broken'),
      workDir: path.join(workDir, 'w2'),
      outputPath: brokenOut,
    });
    assert.equal(brokenRes.allValid, false);
    assert.equal(brokenRes.results.length, 1);
    assert.equal(brokenRes.results[0].valid, false);
    assert.match(brokenRes.results[0].error || '', /start|READY|exited|health/i);
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test('verifyBaselineFreeze rejects missing or mismatched FROZEN.json', () => {
  const tmpDir = path.join(ROOT, '.work', `freeze-test-${Date.now()}`);
  fs.mkdirSync(tmpDir, { recursive: true });
  const spec = path.join(tmpDir, 'tasklist.spec.ts');
  fs.writeFileSync(spec, 'test("a", () => {});\n', 'utf8');
  try {
    assert.throws(() => verifyBaselineFreeze(tmpDir, ['tasklist']), /FROZEN\.json/i);
    fs.writeFileSync(
      path.join(tmpDir, 'FROZEN.json'),
      JSON.stringify({ author: 'gemini-4-neon', files: { tasklist: '0'.repeat(64) } }),
      'utf8',
    );
    assert.throws(() => verifyBaselineFreeze(tmpDir, ['tasklist']), /hash mismatch/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
