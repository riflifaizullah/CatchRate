import assert from 'node:assert/strict';
import test from 'node:test';
import { computeMetrics, type SuiteManifest } from '../src/metrics.ts';
import type { Mutant } from '../src/mutate.ts';
import type { RawRow } from '../src/reporter.ts';

function makeMutant(id: string, app: string, cls: Mutant['class'], kind: 'dsl' | 'playwright' = 'dsl'): Mutant {
  return {
    id,
    app,
    class: cls,
    requirement: 'R1',
    author: 'test',
    description: `bug ${id}`,
    edits: [{ file: 'server.ts', find: 'a', replace: 'b' }],
    witness:
      kind === 'dsl'
        ? {
            kind: 'dsl',
            script: {
              id: `W-${id}`,
              title: 'w',
              requirement: 'R1',
              steps: [
                { op: 'goto', path: '/' },
                { op: 'expectText', text: 'x' },
              ],
            },
          }
        : { kind: 'playwright', file: `${id}.spec.ts` },
  };
}

function makeRows(
  suite: string,
  app: string,
  testName: string,
  variant: string,
  phase: RawRow['phase'],
  outcomes: Array<{ status: 'pass' | 'fail'; failKind?: RawRow['failKind'] }>,
): RawRow[] {
  return outcomes.map((o, i) => ({
    suite,
    app,
    test: testName,
    variant,
    phase,
    rep: i + 1,
    status: o.status,
    failKind: o.status === 'pass' ? null : (o.failKind ?? 'assert'),
    ms: 100,
  }));
}

test('computeMetrics handles kept, broken, flaky, 2-of-3 non-catch, action-only catch, holdout false alarm, and broken-test exclusion', () => {
  const mutants: Mutant[] = [
    makeMutant('A-01', 'tasklist', 'logic', 'dsl'),
    makeMutant('A-02', 'tasklist', 'ui-state', 'dsl'),
    makeMutant('A-03', 'tasklist', 'validation', 'playwright'),
    makeMutant('B-01', 'helpdesk', 'navigation', 'dsl'),
  ];

  const manifests: SuiteManifest[] = [
    {
      id: 'baseline',
      arm: 'baseline',
      author: 'gemini-4-neon',
      model: null,
      modelDigest: null,
      repair: false,
      seed: null,
      perApp: {
        tasklist: { requested: 10, generated: 4, rejected: {}, ungroundedTargets: 0 },
        helpdesk: { requested: 10, generated: 1, rejected: {}, ungroundedTargets: 0 },
      },
    },
  ];

  const rows: RawRow[] = [
    // T1: kept (5/5 pass in filter), 1 holdout false alarm (1 fail out of 5)
    ...makeRows('baseline', 'tasklist', 'T1', 'clean', 'filter', Array(5).fill({ status: 'pass' })),
    ...makeRows('baseline', 'tasklist', 'T1', 'clean', 'holdout', [
      { status: 'pass' },
      { status: 'fail', failKind: 'assert' },
      { status: 'pass' },
      { status: 'pass' },
      { status: 'pass' },
    ]),
    // T2: kept (5/5 pass in filter), 0 holdout false alarms
    ...makeRows('baseline', 'tasklist', 'T2', 'clean', 'filter', Array(5).fill({ status: 'pass' })),
    ...makeRows('baseline', 'tasklist', 'T2', 'clean', 'holdout', Array(5).fill({ status: 'pass' })),
    // T3: flaky (3 pass, 2 fail in filter) -> MUST NOT get credit on mutants
    ...makeRows('baseline', 'tasklist', 'T3', 'clean', 'filter', [
      { status: 'pass' },
      { status: 'fail', failKind: 'assert' },
      { status: 'pass' },
      { status: 'fail', failKind: 'assert' },
      { status: 'pass' },
    ]),
    // T4: broken (5/5 fail in filter) -> would fail 3/3 on every mutant, MUST get ZERO credit
    ...makeRows('baseline', 'tasklist', 'T4', 'clean', 'filter', Array(5).fill({ status: 'fail', failKind: 'assert' })),

    // Mutant A-01: caught by T1 via assertion (3/3 assert fails)
    ...makeRows('baseline', 'tasklist', 'T1', 'A-01', 'mutant', Array(3).fill({ status: 'fail', failKind: 'assert' })),
    // Mutant A-02: caught by T2 via action-only (3/3 action fails) -> caught=yes, caughtByAssertion=no
    ...makeRows('baseline', 'tasklist', 'T2', 'A-02', 'mutant', Array(3).fill({ status: 'fail', failKind: 'action' })),
    // Mutant A-03: T1 fails only 2 of 3 (NOT caught!), T3 (flaky) and T4 (broken) fail 3/3 (must get NO credit!)
    ...makeRows('baseline', 'tasklist', 'T1', 'A-03', 'mutant', [
      { status: 'fail', failKind: 'assert' },
      { status: 'fail', failKind: 'assert' },
      { status: 'pass' },
    ]),
    ...makeRows('baseline', 'tasklist', 'T3', 'A-03', 'mutant', Array(3).fill({ status: 'fail', failKind: 'assert' })),
    ...makeRows('baseline', 'tasklist', 'T4', 'A-03', 'mutant', Array(3).fill({ status: 'fail', failKind: 'assert' })),

    // Helpdesk: H1 kept, catches B-01 by assertion
    ...makeRows('baseline', 'helpdesk', 'H1', 'clean', 'filter', Array(5).fill({ status: 'pass' })),
    ...makeRows('baseline', 'helpdesk', 'H1', 'clean', 'holdout', Array(5).fill({ status: 'pass' })),
    ...makeRows('baseline', 'helpdesk', 'H1', 'B-01', 'mutant', Array(3).fill({ status: 'fail', failKind: 'assert' })),
  ];

  const m1 = computeMetrics({
    runId: 'run-1',
    commit: 'abc123',
    rows,
    manifests,
    mutants,
    witnessResults: [
      { id: 'A-01', kind: 'dsl', valid: true },
      { id: 'A-02', kind: 'dsl', valid: true },
      { id: 'A-03', kind: 'playwright', valid: true },
      { id: 'B-01', kind: 'dsl', valid: true },
    ],
  });
  const m2 = computeMetrics({
    runId: 'run-1',
    commit: 'abc123',
    rows,
    manifests,
    mutants,
    witnessResults: [
      { id: 'A-01', kind: 'dsl', valid: true },
      { id: 'A-02', kind: 'dsl', valid: true },
      { id: 'A-03', kind: 'playwright', valid: true },
      { id: 'B-01', kind: 'dsl', valid: true },
    ],
  });

  // Deterministic output
  assert.equal(JSON.stringify(m1), JSON.stringify(m2));
  assert.equal(m1.schemaVersion, 1);
  assert.equal(m1.mutants.total, 4);
  assert.deepEqual(m1.mutants.witnessed, { n: 4, of: 4 });
  assert.deepEqual(m1.mutants.dslCeiling, { n: 3, of: 4 });

  const s = m1.suites[0];
  const tl = s.perApp.tasklist;
  assert.equal(tl.broken, 1);
  assert.equal(tl.flaky, 1);
  assert.deepEqual(tl.kept, { n: 2, of: 10 });
  assert.deepEqual(tl.holdoutFalseAlarms, { n: 1, of: 10 });
  assert.deepEqual(tl.caught, { n: 2, of: 3 });
  assert.deepEqual(tl.caughtIds, ['A-01', 'A-02']);
  assert.deepEqual(tl.caughtByAssertion, { n: 1, of: 3 });

  assert.deepEqual(s.dev.caught, { n: 2, of: 3 });
  assert.deepEqual(s.heldOut.caught, { n: 1, of: 1 });
  assert.deepEqual(s.total.caught, { n: 3, of: 4 });
});
