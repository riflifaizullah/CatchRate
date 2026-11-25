import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { compileScriptsToSpec, getDslJsonSchema, validateAndCompileScript, type AppConfig } from '../src/dsl.ts';
import { freezeBaseline, runMatrix } from '../src/matrix.ts';
import { assertCompleteRows, computeMetrics, type SuiteManifest } from '../src/metrics.ts';
import { loadMutantsFromDir, type Mutant } from '../src/mutate.ts';
import type { RawRow } from '../src/reporter.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const FIXTURES = path.join(ROOT, 'test', 'fixtures');
const APP: AppConfig = {
  id: 'helpdesk',
  startPaths: ['/login', '/tickets'],
  setups: { login: [{ op: 'goto', path: '/login' }] },
  setupLanding: { login: '/tickets' },
  destructiveExempt: [{ path: '/tickets*', name: 'Delete' }],
};
const script = (over: Record<string, unknown> = {}) => ({
  id: 'T01',
  title: 'same title',
  requirement: 'R1',
  setup: 'none',
  steps: [
    { op: 'goto', path: '/login' },
    { op: 'expectText', text: 'x' },
  ],
  ...over,
});

test('titles written by a model cannot collide or break the test list', () => {
  const out = compileScriptsToSpec(
    APP,
    [script(), script({ title: 'a › b\n@tag' }), script({ id: 'x'.repeat(400) })],
    './f.ts',
  );
  const titles = [...out.code.matchAll(/^test\((".*?"),/gm)].map((m) => JSON.parse(m[1]) as string);
  assert.equal(titles.length, 3);
  assert.equal(new Set(titles).size, 3);
  for (const t of titles) assert.match(t, /^T\d\d \[R\d+\]$/);
});

test('LLM schema makes setup required', () => {
  assert.ok((getDslJsonSchema(APP) as { required: string[] }).required.includes('setup'));
});

test('script without a setup or a leading goto starts at the start path', () => {
  const steps = [
    { op: 'expectText', text: 'a' },
    { op: 'expectText', text: 'b' },
  ];
  const r = validateAndCompileScript(APP, script({ steps }));
  assert.ok(r.ok && r.body.includes('await page.goto("/login")'));
  const s = validateAndCompileScript(APP, script({ setup: 'login', steps }));
  assert.ok(s.ok && !s.body.includes('page.goto'));
});

test('destructive rule: logout and pay in three languages, press, landing path, path prefix', () => {
  const run = (steps: unknown[], setup = 'none') => {
    const r = validateAndCompileScript(APP, script({ setup, steps: [...steps, { op: 'expectText', text: 'x' }] }));
    return r.ok ? 'ok' : r.reason;
  };
  for (const name of ['Sign out', 'Log out', 'Logout', 'Pay now', 'Keluar', 'Bayar', 'Log keluar', 'Hapus akun', 'Padam']) {
    assert.equal(run([{ op: 'click', role: 'button', name }]), 'destructive_target', name);
  }
  for (const name of ['Cancel', 'Batal', 'Batalkan', 'Save', 'Format', 'Repayment plan']) {
    assert.equal(run([{ op: 'click', role: 'button', name }]), 'ok', name);
  }
  assert.equal(run([{ op: 'press', key: 'Enter', role: 'button', name: 'Delete' }]), 'destructive_target');
  const del = { op: 'click', role: 'button', name: 'Delete' };
  assert.equal(run([del], 'login'), 'ok');
  assert.equal(run([{ op: 'goto', path: '/tickets/TK-101' }, del]), 'ok');
  assert.equal(run([{ op: 'goto', path: '/other' }, del]), 'destructive_target');
});

test('matrix refuses to append to an existing raw log, and a suite with no tests keeps zero', async () => {
  const dir = path.join(ROOT, '.work', `review1-${Date.now()}`);
  fs.mkdirSync(dir, { recursive: true });
  const spec = path.join(dir, 'empty.spec.ts');
  fs.writeFileSync(spec, compileScriptsToSpec(APP, [], '../../suites/_shared/fixture.ts').code);
  const raw = path.join(dir, 'raw.jsonl');
  const opts = {
    rootDir: ROOT,
    appsDir: FIXTURES,
    workDir: path.join(dir, 'w'),
    rawLogPath: raw,
    targets: [{ suite: 'empty', app: 'miniapp', specPath: spec }],
  };
  try {
    const { timings } = await runMatrix(opts);
    assert.equal(timings[0].keptCount, 0);
    fs.writeFileSync(raw, '{}\n');
    await assert.rejects(runMatrix(opts), /already exists/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const manifest: SuiteManifest = {
  id: 's',
  arm: 'dsl',
  author: 'a',
  model: null,
  modelDigest: null,
  repair: false,
  seed: null,
  perApp: { miniapp: {} },
};
const mutant: Mutant = {
  id: 'M1',
  app: 'miniapp',
  class: 'logic',
  requirement: 'R1',
  author: 't',
  description: 'd',
  edits: [{ file: 'a', find: 'a', replace: 'b' }],
  witness: { kind: 'dsl', script: {} },
};
const rows = (phase: RawRow['phase'], variant: string, n: number, status: RawRow['status']): RawRow[] =>
  Array.from({ length: n }, (_, i) => ({
    suite: 's',
    app: 'miniapp',
    test: 'T',
    variant,
    phase,
    rep: i + 1,
    status,
    failKind: null,
    ms: 1,
  }));

test('incomplete runs are rejected instead of scored as misses', () => {
  const filter = rows('filter', 'clean', 5, 'pass');
  const clean = [...filter, ...rows('holdout', 'clean', 5, 'pass')];
  assert.doesNotThrow(() => assertCompleteRows([...clean, ...rows('mutant', 'M1', 1, 'pass')], [manifest], [mutant]));
  assert.doesNotThrow(() => assertCompleteRows([...clean, ...rows('mutant', 'M1', 3, 'fail')], [manifest], [mutant]));
  assert.throws(() => assertCompleteRows(clean, [manifest], [mutant]), /M1/);
  assert.throws(() => assertCompleteRows([...clean, ...rows('mutant', 'M1', 1, 'fail')], [manifest], [mutant]), /M1/);
  assert.throws(() => assertCompleteRows([...filter, ...rows('holdout', 'clean', 4, 'pass')], [manifest], []), /holdout/);
  assert.throws(() => assertCompleteRows(rows('filter', 'clean', 10, 'pass'), [manifest], []), /filter/);
});

test('metrics claim no DSL ceiling without witness results', () => {
  const m = computeMetrics({ runId: 'r', commit: '', rows: [], manifests: [manifest], mutants: [mutant] });
  assert.deepEqual(m.mutants.dslCeiling, { n: 0, of: 1 });
  assert.equal(m.env.playwright, '');
});

test('freeze-baseline never overwrites an existing freeze', () => {
  const dir = path.join(ROOT, '.work', `freeze2-${Date.now()}`);
  fs.mkdirSync(dir, { recursive: true });
  try {
    fs.writeFileSync(path.join(dir, 'x.spec.ts'), 'a');
    freezeBaseline(dir, ['x']);
    assert.throws(() => freezeBaseline(dir, ['x']), /already frozen/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('duplicate mutant ids are rejected', () => {
  const dir = path.join(ROOT, '.work', `dup-${Date.now()}`);
  fs.mkdirSync(dir, { recursive: true });
  try {
    for (const f of ['a.json', 'b.json']) fs.writeFileSync(path.join(dir, f), JSON.stringify(mutant));
    assert.throws(() => loadMutantsFromDir(dir), /duplicate/i);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
