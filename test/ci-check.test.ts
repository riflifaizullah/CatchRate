import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { MetricsReport } from '../src/metrics.ts';
import { evaluateCiCheck } from '../tools/ci-check.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const SYNTH_METRICS_PATH = path.join(ROOT, 'test', 'fixtures', 'synthetic-metrics.json');

function loadSynthetic(): MetricsReport {
  return JSON.parse(fs.readFileSync(SYNTH_METRICS_PATH, 'utf8')) as MetricsReport;
}

test('ci-check passes on equal metrics', () => {
  const stored = loadSynthetic();
  const current = loadSynthetic();
  const res = evaluateCiCheck({ stored, current });
  assert.equal(res.ok, true, res.errors.join('\n'));
  assert.deepEqual(res.errors, []);
});

test('ci-check passes when one suite loses exactly 1 caught mutant and 1 kept test', () => {
  const stored = loadSynthetic();
  const current = loadSynthetic();
  const dsl = current.suites.find((s) => s.id === '9b-dsl-s1')!;
  dsl.perApp.tasklist.caught.n -= 1;
  dsl.perApp.helpdesk.kept.n -= 1;

  const res = evaluateCiCheck({ stored, current });
  assert.equal(res.ok, true, res.errors.join('\n'));
});

test('ci-check fails when a suite loses 2 caught mutants', () => {
  const stored = loadSynthetic();
  const current = loadSynthetic();
  const dsl = current.suites.find((s) => s.id === '9b-dsl-s1')!;
  dsl.perApp.tasklist.caught.n -= 2;

  const res = evaluateCiCheck({ stored, current });
  assert.equal(res.ok, false);
  assert.ok(
    res.errors.some((e) => e.includes('9b-dsl-s1') && e.includes('tasklist') && /caught/i.test(e)),
    `Expected caught-drop error, got: ${res.errors.join('; ')}`,
  );
});

test('ci-check fails when a suite loses 2 kept tests', () => {
  const stored = loadSynthetic();
  const current = loadSynthetic();
  const dsl = current.suites.find((s) => s.id === '9b-dsl-s1')!;
  dsl.perApp.klinik.kept.n -= 2;

  const res = evaluateCiCheck({ stored, current });
  assert.equal(res.ok, false);
  assert.ok(
    res.errors.some((e) => e.includes('9b-dsl-s1') && e.includes('klinik') && /kept/i.test(e)),
    `Expected kept-drop error, got: ${res.errors.join('; ')}`,
  );
});

test('ci-check fails when witnesses are 23 of 24', () => {
  const stored = loadSynthetic();
  const current = loadSynthetic();
  current.mutants.witnessed = { n: 23, of: 24 };

  const res = evaluateCiCheck({ stored, current });
  assert.equal(res.ok, false);
  assert.ok(
    res.errors.some((e) => e.includes('23 of 24') && /witness/i.test(e)),
    `Expected witness error, got: ${res.errors.join('; ')}`,
  );
});

test('ci-check fails when baseline or control is not 100% clean-kept', () => {
  const stored = loadSynthetic();
  const curBase = loadSynthetic();
  const baseline = curBase.suites.find((s) => s.id === 'baseline')!;
  baseline.perApp.tasklist.kept.n = 9;
  baseline.perApp.tasklist.broken = 1;

  const resBase = evaluateCiCheck({ stored, current: curBase });
  assert.equal(resBase.ok, false);
  assert.ok(
    resBase.errors.some((e) => e.includes('baseline') && e.includes('tasklist')),
    `Expected baseline clean-kept error, got: ${resBase.errors.join('; ')}`,
  );

  const curCtrl = loadSynthetic();
  const ctrl = curCtrl.suites.find((s) => s.id === 'aria-control')!;
  ctrl.perApp.helpdesk.holdoutFalseAlarms.n = 1;

  const resCtrl = evaluateCiCheck({ stored, current: curCtrl });
  assert.equal(resCtrl.ok, false);
  assert.ok(
    resCtrl.errors.some((e) => e.includes('aria-control') && e.includes('helpdesk')),
    `Expected aria-control false-alarm error, got: ${resCtrl.errors.join('; ')}`,
  );
});

test('ci-check fails when a CI run drops an app that the stored run has', () => {
  const stored = loadSynthetic();
  const current = loadSynthetic();
  const dsl = current.suites.find((s) => s.id === '9b-dsl-s1')!;
  delete (dsl.perApp as Record<string, unknown>).klinik;

  const res = evaluateCiCheck({ stored, current });
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.includes('9b-dsl-s1') && e.includes('klinik')), res.errors.join('\n'));
});

test('ci-check fails when a 32-mutant report has only 31 witnessed', () => {
  const stored = loadSynthetic();
  const current = loadSynthetic();
  stored.mutants.total = 32;
  stored.mutants.witnessed = { n: 32, of: 32 };
  current.mutants.total = 32;
  current.mutants.witnessed = { n: 31, of: 32 };

  const res = evaluateCiCheck({ stored, current });
  assert.equal(res.ok, false);
  assert.ok(
    res.errors.some((e) => e.includes('31 of 32') && /witness/i.test(e)),
    `Expected 31 of 32 witness error, got: ${res.errors.join('; ')}`,
  );
});
