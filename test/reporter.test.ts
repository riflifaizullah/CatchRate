import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { startApp } from '../src/serve.ts';
import type { RawRow } from '../src/reporter.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const FIXTURE_APP_DIR = path.join(ROOT, 'test', 'fixtures', 'miniapp');

test('reporter classifies assert, action, timeout (other), and thrown error (other) on real Playwright failures', async () => {
  const workDir = path.join(ROOT, '.work', `reporter-test-${Date.now()}`);
  fs.mkdirSync(workDir, { recursive: true });
  const rawLog = path.join(workDir, 'raw.jsonl');
  const specPath = path.join(workDir, 'classify.spec.ts');

  const fixtureImport = path
    .relative(workDir, path.join(ROOT, 'suites', '_shared', 'fixture.ts'))
    .replaceAll('\\', '/');

  fs.writeFileSync(
    specPath,
    [
      `import { test, expect } from '${fixtureImport}';`,
      '',
      "test('passes cleanly and blocks off-origin requests', async ({ page }) => {",
      "  await page.goto('/');",
      "  await expect(page.getByText('Price: 10')).toBeVisible();",
      "  const blocked = await page.evaluate(async () => {",
      "    try { await fetch('https://example.invalid/ping'); return false; } catch { return true; }",
      '  });',
      '  expect(blocked).toBe(true);',
      '});',
      '',
      "test('assertion failure', async ({ page }) => {",
      "  await page.goto('/');",
      "  await expect(page.getByText('Price: 999'), { timeout: 500 }).toBeVisible();",
      '});',
      '',
      "test('missing element click', async ({ page }) => {",
      "  await page.goto('/');",
      "  await page.getByRole('button', { name: 'Does Not Exist', exact: true }).click({ timeout: 500 });",
      '});',
      '',
      "test('whole-test timeout', async ({ page }) => {",
      '  test.setTimeout(600);',
      "  await page.goto('/');",
      '  await new Promise(() => {});',
      '});',
      '',
      "test('thrown error', async ({ page }) => {",
      "  await page.goto('/');",
      "  throw new Error('intentional boom');",
      '});',
      '',
    ].join('\n'),
    'utf8',
  );

  const running = await startApp(FIXTURE_APP_DIR);
  try {
    assert.equal(await running.healthCheck(), true);

    const pwCli = path.join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js');
    const relSpec = path.relative(ROOT, specPath).replaceAll('\\', '/');
    const reporterPath = path.join(ROOT, 'src', 'reporter.ts');

    const res = spawnSync(
      process.execPath,
      [pwCli, 'test', relSpec, `--reporter=${reporterPath}`, '--workers=1'],
      {
        cwd: ROOT,
        shell: false,
        encoding: 'utf8',
        env: {
          ...process.env,
          CATCHRATE_BASE_URL: running.url,
          CATCHRATE_RAW_LOG: rawLog,
          CATCHRATE_SUITE: 'test-suite',
          CATCHRATE_APP: 'miniapp',
          CATCHRATE_VARIANT: 'clean',
          CATCHRATE_PHASE: 'filter',
          CATCHRATE_REP: '1',
          CATCHRATE_OUTPUT_DIR: path.join(workDir, 'pw-out'),
        },
      },
    );

    assert.notEqual(res.status, 0, 'failing spec should exit non-zero');
    assert.equal(fs.existsSync(rawLog), true, `raw.jsonl should exist; stderr=${res.stderr} stdout=${res.stdout}`);

    const rows: RawRow[] = fs
      .readFileSync(rawLog, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as RawRow);

    assert.equal(rows.length, 5, `expected 5 rows, got ${rows.length}`);
    const byTest = new Map(rows.map((r) => [r.test, r]));

    const passRow = byTest.get('passes cleanly and blocks off-origin requests');
    assert.equal(passRow?.status, 'pass');
    assert.equal(passRow?.failKind, null);

    const assertRow = byTest.get('assertion failure');
    assert.equal(assertRow?.status, 'fail');
    assert.equal(assertRow?.failKind, 'assert');

    const actionRow = byTest.get('missing element click');
    assert.equal(actionRow?.status, 'fail');
    assert.equal(actionRow?.failKind, 'action');

    const timeoutRow = byTest.get('whole-test timeout');
    assert.equal(timeoutRow?.status, 'fail');
    assert.equal(timeoutRow?.failKind, 'other');

    const throwRow = byTest.get('thrown error');
    assert.equal(throwRow?.status, 'fail');
    assert.equal(throwRow?.failKind, 'other');
  } finally {
    await running.stop();
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});
