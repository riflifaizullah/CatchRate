import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import * as acorn from 'acorn';
import {
  createPlanV2Schema,
  generateSuite,
  getPlanV2JsonSchema,
  makeSuiteId,
  MAX_REPAIR_ATTEMPTS,
  normalizeErrorForRepair,
  repairSuite,
} from '../src/agent.ts';
import { compileScriptToSpec, ROLES, validateAndCompileScript, type AppConfig, type DslStep } from '../src/dsl.ts';
import {
  buildObservedTargetEnum,
  createV2DslAssertionsSchema,
  createV2DslStepsSchema,
  formatObservedTargetList,
  getV2DslAssertionsJsonSchema,
  getV2DslStepsJsonSchema,
  parseTargetString,
  v2ScriptToDsl,
  v2StepsToDsl,
} from '../src/dsl-v2.ts';
import { exploreApp, type ExploredApp, type ExploredState } from '../src/explore.ts';
import { gateFreeformBody } from '../src/freeform.ts';
import { verifyFreezeFile } from '../src/freeze.ts';
import {
  computeMetrics,
  loadAppGroups,
  type AppGroupsConfig,
  type MetricsReport,
  type SuiteManifest,
} from '../src/metrics.ts';
import type { Mutant } from '../src/mutate.ts';
import type { RawRow } from '../src/reporter.ts';
import {
  buildCompactTransitionIndex,
  buildTransitionPrefixDsl,
  compilePrefixStepsToPlaywright,
  DEFAULT_TRANSITION_DIFF_BUDGET_BYTES,
  deriveTransitions,
  diffAriaSnapshots,
  hasMatchingDslPrefix,
  hasMatchingFreeformPrefix,
  validatePreservedDslPrefix,
  validatePreservedFreeformPrefix,
} from '../src/transitions.ts';
import { evaluateCiCheck } from '../tools/ci-check.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

function makeTempDir(prefix: string): string {
  const dir = path.join(ROOT, '.work', `${prefix}-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function makeSampleExplored(): ExploredApp {
  const s01Snap = [
    '- banner:',
    '  - navigation "Main":',
    '    - link "Home"',
    '    - link "Details"',
    '- main:',
    '  - heading "Items" [level=1]',
    '  - status: 2 open',
    '  - textbox "Item title"',
    '  - spinbutton "Count": "1"',
    '  - combobox "Kind":',
    '    - option "Alpha" [selected]',
    '    - option "Beta"',
    '  - button "Save"',
    '  - table "Rows":',
    '    - row "Row A Remove":',
    '      - cell "Row A"',
    '      - cell "Remove":',
    '        - button "Remove"',
    '    - row "Row B Remove":',
    '      - cell "Row B"',
    '      - cell "Remove":',
    '        - button "Remove"',
  ].join('\n');

  const s02Snap = [
    '- banner:',
    '  - navigation "Main":',
    '    - link "Home"',
    '    - link "Details"',
    '- main:',
    '  - heading "Items" [level=1]',
    '  - status: 2 open',
    '  - alert: Title is required',
    '  - textbox "Item title"',
    '  - spinbutton "Count": "1"',
    '  - combobox "Kind":',
    '    - option "Alpha" [selected]',
    '    - option "Beta"',
    '  - button "Save"',
    '  - table "Rows":',
    '    - row "Row A Remove":',
    '      - cell "Row A"',
    '      - cell "Remove":',
    '        - button "Remove"',
    '    - row "Row B Remove":',
    '      - cell "Row B"',
    '      - cell "Remove":',
    '        - button "Remove"',
  ].join('\n');

  const s03Snap = [
    '- banner:',
    '  - navigation "Main":',
    '    - link "Home"',
    '    - link "Details"',
    '- main:',
    '  - heading "Items" [level=1]',
    '  - status: 3 open',
    '  - textbox "Item title"',
    '  - spinbutton "Count": "1"',
    '  - combobox "Kind":',
    '    - option "Alpha" [selected]',
    '    - option "Beta"',
    '  - button "Save"',
    '  - table "Rows":',
    '    - row "Row A Remove":',
    '      - cell "Row A"',
    '      - cell "Remove":',
    '        - button "Remove"',
    '    - row "Row B Remove":',
    '      - cell "Row B"',
    '      - cell "Remove":',
    '        - button "Remove"',
    '    - row "Sample entry text Remove":',
    '      - cell "Sample entry text"',
    '      - cell "Remove":',
    '        - button "Remove"',
  ].join('\n');

  const states: ExploredState[] = [
    {
      id: 'S01',
      setup: 'none',
      startPath: '/',
      depth: 0,
      actions: [],
      urlPath: '/',
      ariaSnapshot: s01Snap,
      snapshotBytes: Buffer.byteLength(s01Snap, 'utf8'),
      snapshotHash: 'h1',
      summary: 'url=/',
    },
    {
      id: 'S02',
      setup: 'none',
      startPath: '/',
      depth: 1,
      actions: [{ op: 'clickButton', name: 'Save' }],
      urlPath: '/',
      ariaSnapshot: s02Snap,
      snapshotBytes: Buffer.byteLength(s02Snap, 'utf8'),
      snapshotHash: 'h2',
      summary: 'url=/',
    },
    {
      id: 'S03',
      setup: 'none',
      startPath: '/',
      depth: 1,
      actions: [
        {
          op: 'fillAndSubmit',
          fields: [
            { kind: 'input', name: 'Item title', value: 'Sample entry text' },
            { kind: 'input', name: 'Count', value: '2' },
            { kind: 'select', name: 'Kind', value: 'Beta' },
          ],
          submitName: 'Save',
        },
      ],
      urlPath: '/',
      ariaSnapshot: s03Snap,
      snapshotBytes: Buffer.byteLength(s03Snap, 'utf8'),
      snapshotHash: 'h3',
      summary: 'url=/',
    },
    {
      id: 'S04',
      setup: 'none',
      startPath: '/',
      depth: 1,
      actions: [{ op: 'clickButton', name: 'Remove' }],
      urlPath: '/',
      ariaSnapshot: '- main:\n  - dialog "Confirm remove":\n    - button "Confirm"',
      snapshotBytes: 60,
      snapshotHash: 'h4',
      summary: 'url=/',
    },
    // Orphan state (parent with action clickButton("Nonexistent") does not exist in explored.states)
    {
      id: 'S05',
      setup: 'none',
      startPath: '/',
      depth: 2,
      actions: [
        { op: 'clickButton', name: 'Nonexistent' },
        { op: 'clickButton', name: 'Save' },
      ],
      urlPath: '/',
      ariaSnapshot: s02Snap,
      snapshotBytes: Buffer.byteLength(s02Snap, 'utf8'),
      snapshotHash: 'h5',
      summary: 'url=/',
    },
    // Setup-based root and child
    {
      id: 'S06',
      setup: 'auth',
      startPath: '/login',
      depth: 0,
      actions: [],
      urlPath: '/home',
      ariaSnapshot: '- main:\n  - link "Edit"\n  - table "T":\n    - row "First Edit":\n      - cell "First"\n      - link "Edit"\n    - row "Second Edit":\n      - cell "Second"\n      - link "Edit"',
      snapshotBytes: 150,
      snapshotHash: 'h6',
      summary: 'url=/home',
    },
    {
      id: 'S07',
      setup: 'auth',
      startPath: '/login',
      depth: 1,
      actions: [{ op: 'clickLink', name: 'Edit', href: '/items/2/edit', nth: 2 }],
      urlPath: '/items/2/edit',
      ariaSnapshot: '- main:\n  - heading "Edit Second" [level=1]',
      snapshotBytes: 42,
      snapshotHash: 'h7',
      summary: 'url=/items/2/edit',
    },
  ];

  return {
    app: 'demo',
    maxDepth: 3,
    maxStates: 25,
    snapshotTrimRule: 'rule',
    states,
  };
}

test('v2 target enum builder filters to DSL roles, deduplicates, sorts by code unit, and caps list by bytes', () => {
  const explored: ExploredApp = {
    app: 'demo',
    maxDepth: 3,
    maxStates: 25,
    snapshotTrimRule: 'rule',
    states: [
      {
        id: 'S01',
        setup: 'none',
        startPath: '/',
        depth: 0,
        actions: [],
        urlPath: '/',
        ariaSnapshot: [
          '- banner "Top"', // banner is NOT in DSL ROLES
          '- group "Filter group"', // group is NOT in DSL ROLES
          '- button "zeta"',
          '- button "Alpha"',
          '- button "Alpha"', // duplicate
          '- textbox "Price: 10"', // colon inside name
          '- heading "Welcome" [level=1]',
        ].join('\n'),
        snapshotBytes: 100,
        snapshotHash: 'h',
        summary: 's',
      },
    ],
  };

  const targets = buildObservedTargetEnum(explored);
  assert.deepEqual(targets, [
    'button: Alpha',
    'button: zeta',
    'heading: Welcome',
    'textbox: Price: 10',
  ]);

  // Every role is in DSL ROLES
  const roleSet = new Set<string>(ROLES);
  for (const t of targets) {
    const parsed = parseTargetString(t);
    assert.equal(roleSet.has(parsed.role), true);
    assert.ok(parsed.name.length > 0);
  }
  assert.deepEqual(parseTargetString('textbox: Price: 10'), { role: 'textbox', name: 'Price: 10' });

  // Code-unit sort does not depend on localeCompare
  const saved = String.prototype.localeCompare;
  String.prototype.localeCompare = () => -1;
  try {
    assert.deepEqual(buildObservedTargetEnum(explored), targets);
  } finally {
    String.prototype.localeCompare = saved;
  }

  // Deterministic byte-capped target list for prompts
  const capped = formatObservedTargetList(targets, 45);
  assert.ok(Buffer.byteLength(capped, 'utf8') <= 45, `Expected <= 45 bytes, got ${Buffer.byteLength(capped, 'utf8')}`);
  assert.equal(capped, formatObservedTargetList(targets, 45));
});

test('v2 JSON schemas (plan, full steps, assertions-only) contain no $ref, $defs, or oneOf and map via v2ScriptToDsl to valid v1 DSL', () => {
  const app: AppConfig = {
    id: 'demo',
    startPaths: ['/'],
    setups: { auth: [{ op: 'goto', path: '/login' }] },
    setupLanding: { auth: '/home' },
    destructiveExempt: [{ path: '/', name: 'Remove' }],
  };
  const targets = [
    'button: Remove',
    'button: Save',
    'checkbox: Done',
    'combobox: Kind',
    'dialog: Confirm remove',
    'heading: Items',
    'spinbutton: Count',
    'textbox: Item title',
  ];

  for (const [label, schema] of [
    ['plan-v2', getPlanV2JsonSchema(app, ['S01', 'S02'], ['S02'])],
    ['dsl-v2-steps', getV2DslStepsJsonSchema(targets)],
    ['dsl-v2-assertions', getV2DslAssertionsJsonSchema(targets, 6)],
  ] as const) {
    const raw = JSON.stringify(schema);
    assert.equal(raw.includes('"$ref"'), false, `${label} must not contain $ref`);
    assert.equal(raw.includes('"$defs"'), false, `${label} must not contain $defs`);
    assert.equal(raw.includes('"oneOf"'), false, `${label} must not contain oneOf`);
  }

  // Full v2 steps schema rejects ungrounded target, accepts grounded target
  const fullSchema = createV2DslStepsSchema(targets);
  assert.equal(
    fullSchema.safeParse({
      steps: [
        { op: 'click', target: 'button: Hallucinated' },
        { op: 'expectText', text: 'ok' },
      ],
    }).success,
    false,
  );

  // Assertions-only schema allows 1..6 expect* ops and rejects actions
  const assertSchema = createV2DslAssertionsSchema(targets, 6);
  assert.equal(
    assertSchema.safeParse({ steps: [{ op: 'click', target: 'button: Save' }] }).success,
    false,
  );
  assert.equal(assertSchema.safeParse({ steps: [] }).success, false);
  assert.equal(
    assertSchema.safeParse({
      steps: [
        { op: 'expectVisible', target: 'heading: Items' },
        { op: 'expectHidden', target: 'dialog: Confirm remove' },
        { op: 'expectText', text: 'Saved', target: 'heading: Items' },
        { op: 'expectNoText', text: 'Error' },
        { op: 'expectValue', target: 'textbox: Item title', value: 'x' },
        { op: 'expectChecked', target: 'checkbox: Done', checked: true },
      ],
    }).success,
    true,
  );
  // 7 assertions exceeds max 6
  assert.equal(
    assertSchema.safeParse({
      steps: Array.from({ length: 7 }, () => ({ op: 'expectText', text: 'x' })),
    }).success,
    false,
  );

  // Plan v2 schema accepts nullable transition from closed enum and rejects unknown transition
  const planSchema = createPlanV2Schema(app, ['S01', 'S02'], ['S02']);
  assert.equal(
    planSchema.safeParse({
      cases: [
        { title: 'With transition', requirement: 'R1', setup: 'none', states: ['S02'], transition: 'S02', goal: 'Check alert' },
        { title: 'Without transition', requirement: 'R2', setup: 'none', states: ['S01'], transition: null, goal: 'Check initial' },
      ],
    }).success,
    true,
  );
  assert.equal(
    planSchema.safeParse({
      cases: [
        { title: 'Bad transition', requirement: 'R1', setup: 'none', states: ['S01'], transition: 'S99', goal: 'Bad' },
      ],
    }).success,
    false,
  );

  // v2ScriptToDsl maps every target back to role + name and compiles unchanged through dsl.ts
  const v2Script = {
    id: 'T01',
    title: 'Grounded roundtrip',
    requirement: 'R1' as const,
    setup: 'none',
    steps: [
      { op: 'goto' as const, path: '/' },
      { op: 'fill' as const, target: 'textbox: Item title', value: 'Milk' },
      { op: 'select' as const, target: 'combobox: Kind', value: 'Beta' },
      { op: 'click' as const, target: 'button: Remove', within: { role: 'row' as const, text: 'Row A' } },
      { op: 'press' as const, key: 'Enter', target: 'button: Save' },
      { op: 'expectVisible' as const, target: 'heading: Items' },
      { op: 'expectText' as const, text: 'Items', target: 'heading: Items' },
      { op: 'expectValue' as const, target: 'spinbutton: Count', value: '1' },
      { op: 'expectChecked' as const, target: 'checkbox: Done', checked: false },
      { op: 'expectCount' as const, role: 'row' as const, count: 2 },
    ],
  };

  const dslScript = v2ScriptToDsl(v2Script);
  assert.deepEqual(dslScript.steps[1], { op: 'fill', role: 'textbox', name: 'Item title', value: 'Milk' });
  assert.deepEqual(dslScript.steps[3], {
    op: 'click',
    role: 'button',
    name: 'Remove',
    within: { role: 'row', text: 'Row A' },
  });
  assert.deepEqual(dslScript.steps[5], { op: 'expectVisible', role: 'heading', name: 'Items' });

  const compiled = compileScriptToSpec(app, dslScript, '../../_shared/fixture.ts');
  assert.equal(compiled.ok, true, compiled.ok ? '' : compiled.message);
  if (compiled.ok) {
    assert.doesNotThrow(() => acorn.parse(compiled.code, { ecmaVersion: 2024, sourceType: 'module' }));
  }
});

test('deriveTransitions and diffAriaSnapshots preserve indentation, use multiset semantics in order, cap bytes, and skip orphans', () => {
  // Multiset diff preserving leading indentation and snapshot order
  const before = ['  - line A', '  - line A', '    - line B', '  - line C'].join('\n');
  const after = ['  - line A', '    - line B', '  - line D', '    - line B'].join('\n');
  const diff = diffAriaSnapshots(before, after, 600);
  // before has two "  - line A", after has one -> one removed; before has "  - line C" -> removed
  assert.deepEqual(diff.removed, ['  - line A', '  - line C']);
  // after has "  - line D" and an extra "    - line B" -> added in appearance order
  assert.deepEqual(diff.added, ['  - line D', '    - line B']);
  // Indentation MUST be preserved (not trimmed)
  assert.equal(diff.added[1].startsWith('    - '), true);

  // Byte cap with marker line when cut
  const manyLines = Array.from({ length: 40 }, (_, i) => `    - listitem "Long added line number ${i + 1} with payload"`).join('\n');
  const capped = diffAriaSnapshots('', manyLines, 200);
  assert.ok(Buffer.byteLength(capped.added.join('\n'), 'utf8') <= 200);
  assert.match(capped.added[capped.added.length - 1], /truncated/i);
  assert.deepEqual(capped.added, diffAriaSnapshots('', manyLines, 200).added);
  assert.equal(DEFAULT_TRANSITION_DIFF_BUDGET_BYTES, 600);

  // deriveTransitions on sample explored app
  const explored = makeSampleExplored();
  const transitions = deriveTransitions(explored);
  // S01, S06 have 0 actions -> no transition; S05 is orphan -> no transition
  assert.deepEqual(
    transitions.map((t) => ({ id: t.id, from: t.from, op: t.action.op })),
    [
      { id: 'S02', from: 'S01', op: 'clickButton' },
      { id: 'S03', from: 'S01', op: 'fillAndSubmit' },
      { id: 'S04', from: 'S01', op: 'clickButton' },
      { id: 'S07', from: 'S06', op: 'clickLink' },
    ],
  );
  const tS02 = transitions.find((t) => t.id === 'S02')!;
  assert.deepEqual(tS02.added, ['  - alert: Title is required']);
  assert.deepEqual(tS02.removed, []);

  // Deterministic compact transition index, byte-capped
  const idxFull = buildCompactTransitionIndex(explored, transitions, 2000);
  assert.ok(idxFull.includes('S02'));
  assert.ok(idxFull.includes('from=S01'));
  const idxCapped = buildCompactTransitionIndex(explored, transitions, 120);
  assert.ok(Buffer.byteLength(idxCapped, 'utf8') <= 120);
  assert.equal(idxCapped, buildCompactTransitionIndex(explored, transitions, 120));
});

test('action prefix generator mirrors exploreApp for both DSL and free-form arms', () => {
  const explored = makeSampleExplored();
  const app: AppConfig = {
    id: 'demo',
    startPaths: ['/'],
    setups: { auth: [{ op: 'goto', path: '/login' }] },
    setupLanding: { auth: '/home' },
    destructiveExempt: [{ path: '/', name: 'Remove' }],
  };

  // S03: setup=none -> starts with goto '/', fillAndSubmit resolves spinbutton for Count, combobox for Kind, textbox for Item title
  const s03 = explored.states.find((s) => s.id === 'S03')!;
  const p3 = buildTransitionPrefixDsl(s03, explored);
  assert.equal(p3.setup, 'none');
  assert.deepEqual(p3.steps, [
    { op: 'goto', path: '/' },
    { op: 'fill', role: 'textbox', name: 'Item title', value: 'Sample entry text' },
    { op: 'fill', role: 'spinbutton', name: 'Count', value: '2' },
    { op: 'select', role: 'combobox', name: 'Kind', value: 'Beta' },
    { op: 'click', role: 'button', name: 'Save' },
  ]);

  // S04: duplicate button "Remove" gets disambiguating within on first row ("Row A")
  const s04 = explored.states.find((s) => s.id === 'S04')!;
  const p4 = buildTransitionPrefixDsl(s04, explored);
  assert.deepEqual(p4.steps, [
    { op: 'goto', path: '/' },
    { op: 'click', role: 'button', name: 'Remove', within: { role: 'row', text: 'Row A' } },
  ]);

  // S07: setup=auth -> NO leading goto (runSetup handles it!), clickLink nth=2 resolves to row "Second"
  const s07 = explored.states.find((s) => s.id === 'S07')!;
  const p7 = buildTransitionPrefixDsl(s07, explored);
  assert.equal(p7.setup, 'auth');
  assert.equal(p7.steps[0].op !== 'goto', true, 'setup-based prefix must not emit redundant goto before setup');
  assert.deepEqual(p7.steps, [
    { op: 'click', role: 'link', name: 'Edit', within: { role: 'row', text: 'Second' } },
  ]);

  // Compiled DSL prefix + assertion compiles cleanly via dsl.ts
  const compiledDsl = validateAndCompileScript(app, {
    id: 'T01',
    title: 'Prefix test',
    requirement: 'R1',
    setup: p3.setup,
    steps: [...p3.steps, { op: 'expectText', text: 'Sample entry text' }],
  });
  assert.equal(compiledDsl.ok, true, compiledDsl.ok ? '' : compiledDsl.message);

  // Free-form prefix + assertion passes AST gate
  const ffPrefix = compilePrefixStepsToPlaywright(p3.steps);
  const ffFull = `${ffPrefix}\nawait expect(page.getByText('Sample entry text')).toBeVisible();`;
  const gated = gateFreeformBody(app, ffFull);
  assert.equal(gated.ok, true, gated.ok ? '' : gated.message);

  const ffPrefix4 = compilePrefixStepsToPlaywright(p4.steps);
  const gated4 = gateFreeformBody(app, `${ffPrefix4}\nawait expect(page.getByRole('dialog')).toBeVisible();`);
  assert.equal(gated4.ok, true, gated4.ok ? '' : gated4.message);
});

test('prefix-preserving repair check accepts matching prefix and rejects any modified prefix', () => {
  assert.equal(MAX_REPAIR_ATTEMPTS, 3);

  const prefix: DslStep[] = [
    { op: 'goto', path: '/' },
    { op: 'click', role: 'button', name: 'Save' },
  ];
  const good: DslStep[] = [...prefix, { op: 'expectText', text: 'Saved' }];
  const altered: DslStep[] = [
    { op: 'goto', path: '/' },
    { op: 'click', role: 'button', name: 'Other' },
    { op: 'expectText', text: 'Saved' },
  ];
  const shortened: DslStep[] = [{ op: 'goto', path: '/' }];

  assert.equal(hasMatchingDslPrefix(prefix, good), true);
  assert.equal(validatePreservedDslPrefix(prefix, good).ok, true);
  assert.equal(hasMatchingDslPrefix(prefix, altered), false);
  const badRes = validatePreservedDslPrefix(prefix, altered);
  assert.equal(badRes.ok, false);
  if (!badRes.ok) assert.equal(badRes.reason, 'prefix_modified');
  assert.equal(hasMatchingDslPrefix(prefix, shortened), false);

  const ffPrefix = `await page.goto("/");\nawait page.getByRole("button", { name: "Save", exact: true }).click();`;
  const ffGood = `${ffPrefix}\nawait expect(page.getByText('Saved')).toBeVisible();`;
  const ffBad = `await page.goto("/");\nawait page.getByRole("button", { name: "Other", exact: true }).click();\nawait expect(page.getByText('Saved')).toBeVisible();`;

  assert.equal(hasMatchingFreeformPrefix(ffPrefix, ffGood), true);
  assert.equal(validatePreservedFreeformPrefix(ffPrefix, ffGood).ok, true);
  assert.equal(hasMatchingFreeformPrefix(ffPrefix, ffBad), false);
  const ffBadRes = validatePreservedFreeformPrefix(ffPrefix, ffBad);
  assert.equal(ffBadRes.ok, false);
  if (!ffBadRes.ok) assert.equal(ffBadRes.reason, 'prefix_modified');

  // normalizeErrorForRepair normalizes Playwright's variable indentation on `- unexpected value`
  const err9 = '    9 × locator resolved to <p>\n      - unexpected value "a"';
  const err10 = '    10 × locator resolved to <p>\n       - unexpected value "a"';
  assert.equal(normalizeErrorForRepair(err9), normalizeErrorForRepair(err10));
});

test('makeSuiteId supports v2 prefix and metrics support unionWithControl, groups, fresh group, and data-driven ci-check', () => {
  assert.equal(makeSuiteId('qwen3.5:9b', 'dsl', 1, false, 2), 'v2-9b-dsl-s1');
  assert.equal(makeSuiteId('qwen3.5:9b', 'freeform', 2, true, 2), 'v2-9b-freeform-s2-repair');
  assert.equal(makeSuiteId('qwen3.5:9b', 'dsl', 1), '9b-dsl-s1');

  const makeMutant = (id: string, app: string): Mutant => ({
    id,
    app,
    class: 'logic',
    requirement: 'R1',
    author: 'test',
    description: id,
    edits: [{ file: 'server.ts', find: 'a', replace: 'b' }],
    witness: {
      kind: 'dsl',
      script: { id: `W-${id}`, title: 'w', requirement: 'R1', steps: [{ op: 'goto', path: '/' }, { op: 'expectText', text: 'x' }] },
    },
  });
  const makeRows = (
    suite: string,
    app: string,
    testName: string,
    variant: string,
    phase: RawRow['phase'],
    count: number,
    status: 'pass' | 'fail',
  ): RawRow[] =>
    Array.from({ length: count }, (_, i) => ({
      suite,
      app,
      test: testName,
      variant,
      phase,
      rep: i + 1,
      status,
      failKind: status === 'pass' ? null : 'assert',
      ms: 10,
    }));

  const mutants = [
    makeMutant('A-01', 'tasklist'),
    makeMutant('A-02', 'tasklist'),
    makeMutant('B-01', 'helpdesk'),
    makeMutant('D-01', 'kedai'),
    makeMutant('D-02', 'kedai'),
  ];
  const manifests: SuiteManifest[] = [
    { id: 'aria-control', arm: 'aria-control', author: 'none', model: null, modelDigest: null, repair: false, seed: null },
    { id: 'v2-9b-dsl-s1', arm: 'dsl', author: 'qwen3.5:9b', model: 'qwen3.5:9b', modelDigest: 'd', repair: false, seed: 1, agentVersion: 2 },
  ];

  // aria-control catches A-01 and D-01; v2-9b-dsl-s1 catches A-02, B-01, and D-01
  const rows: RawRow[] = [
    // filter + holdout passes
    ...(['aria-control', 'v2-9b-dsl-s1'] as const).flatMap((suite) =>
      (['tasklist', 'helpdesk', 'kedai'] as const).flatMap((app) => [
        ...makeRows(suite, app, 'T01', 'clean', 'filter', 5, 'pass'),
        ...makeRows(suite, app, 'T01', 'clean', 'holdout', 5, 'pass'),
      ]),
    ),
    // aria-control catches A-01, D-01
    ...makeRows('aria-control', 'tasklist', 'T01', 'A-01', 'mutant', 3, 'fail'),
    ...makeRows('aria-control', 'tasklist', 'T01', 'A-02', 'mutant', 1, 'pass'),
    ...makeRows('aria-control', 'helpdesk', 'T01', 'B-01', 'mutant', 1, 'pass'),
    ...makeRows('aria-control', 'kedai', 'T01', 'D-01', 'mutant', 3, 'fail'),
    ...makeRows('aria-control', 'kedai', 'T01', 'D-02', 'mutant', 1, 'pass'),
    // v2-9b-dsl-s1 catches A-02, B-01, D-01
    ...makeRows('v2-9b-dsl-s1', 'tasklist', 'T01', 'A-01', 'mutant', 1, 'pass'),
    ...makeRows('v2-9b-dsl-s1', 'tasklist', 'T01', 'A-02', 'mutant', 3, 'fail'),
    ...makeRows('v2-9b-dsl-s1', 'helpdesk', 'T01', 'B-01', 'mutant', 3, 'fail'),
    ...makeRows('v2-9b-dsl-s1', 'kedai', 'T01', 'D-01', 'mutant', 3, 'fail'),
    ...makeRows('v2-9b-dsl-s1', 'kedai', 'T01', 'D-02', 'mutant', 1, 'pass'),
  ];

  const groups: AppGroupsConfig = {
    dev: ['tasklist'],
    heldOut: ['helpdesk', 'klinik'],
    fresh: ['kedai'],
  };
  const report = computeMetrics({
    runId: 'v2-test',
    commit: 'abc',
    rows,
    manifests,
    mutants,
    groups,
    witnessResults: mutants.map((m) => ({ id: m.id, kind: 'dsl', valid: true })),
  });

  const aiSuite = report.suites.find((s) => s.id === 'v2-9b-dsl-s1')!;
  assert.deepEqual(aiSuite.dev.caught, { n: 1, of: 2 });
  assert.deepEqual(aiSuite.heldOut.caught, { n: 1, of: 1 });
  assert.deepEqual(aiSuite.fresh?.caught, { n: 1, of: 2 });
  assert.deepEqual(aiSuite.total.caught, { n: 3, of: 5 });

  // unionWithControl: tasklist catches A-01 (ctrl) + A-02 (ai) = 2/2; helpdesk = 1/1; kedai = D-01 (both) = 1/2; total = 4/5
  const u = report.unionWithControl?.find((x) => x.suite === 'v2-9b-dsl-s1');
  assert.ok(u, 'Expected unionWithControl entry for v2-9b-dsl-s1');
  assert.deepEqual(u.perApp.tasklist.caught, { n: 2, of: 2 });
  assert.deepEqual(u.perApp.helpdesk.caught, { n: 1, of: 1 });
  assert.deepEqual(u.perApp.kedai.caught, { n: 1, of: 2 });
  assert.deepEqual(u.total.caught, { n: 4, of: 5 });

  // loadAppGroups reads JSON when present and returns undefined when absent
  const tmp = makeTempDir('groups');
  try {
    assert.equal(loadAppGroups(path.join(tmp, 'missing.json')), undefined);
    const gp = path.join(tmp, 'groups.json');
    fs.writeFileSync(gp, JSON.stringify(groups), 'utf8');
    assert.deepEqual(loadAppGroups(gp), groups);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // ci-check witness rule works for arbitrary mutant totals (e.g. 32 of 32, and fails on 31 of 32)
  const synth = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'test', 'fixtures', 'synthetic-metrics.json'), 'utf8'),
  ) as MetricsReport;
  const cur32 = structuredClone(synth);
  cur32.mutants.total = 32;
  cur32.mutants.witnessed = { n: 32, of: 32 };
  assert.equal(evaluateCiCheck({ stored: synth, current: cur32 }).ok, true);

  const cur31 = structuredClone(cur32);
  cur31.mutants.witnessed = { n: 31, of: 32 };
  const fail31 = evaluateCiCheck({ stored: synth, current: cur31 });
  assert.equal(fail31.ok, false);
  assert.ok(fail31.errors.some((e) => e.includes('31 of 32') && e.includes('32 of 32')));
});

test('v1 metrics recompute byte-identically for suites, cells, and versusBaseline from results/phase3-grid-r2/raw.jsonl', () => {
  const rawPath = path.join(ROOT, 'results', 'phase3-grid-r2', 'raw.jsonl');
  const storedPath = path.join(ROOT, 'results', 'phase3-grid-r2', 'metrics.json');
  const stored = JSON.parse(fs.readFileSync(storedPath, 'utf8')) as MetricsReport;
  const rows: RawRow[] = fs
    .readFileSync(rawPath, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as RawRow);

  // Derive mutant stubs (id, app) from raw.jsonl without opening mutants/
  const seenMutants = new Map<string, string>();
  for (const r of rows) {
    if (r.phase === 'mutant' && r.variant !== 'clean') {
      seenMutants.set(r.variant, r.app);
    }
  }
  const mutants: Mutant[] = [...seenMutants.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([id, app]) => ({
      id,
      app,
      class: 'logic',
      requirement: 'R1',
      author: 'stub',
      description: id,
      edits: [{ file: 'server.ts', find: 'a', replace: 'b' }],
      witness: {
        kind: 'dsl',
        script: { id: `W-${id}`, title: 'w', requirement: 'R1', steps: [{ op: 'goto', path: '/' }, { op: 'expectText', text: 'x' }] },
      },
    }));
  assert.equal(mutants.length, stored.mutants.total);

  // Load manifests for every suite in raw.jsonl
  const suiteIds = [...new Set(rows.map((r) => r.suite))].sort();
  const manifests: SuiteManifest[] = suiteIds.map((id) => {
    if (id === 'baseline') {
      const frozenPath = path.join(ROOT, 'suites', 'baseline', 'FROZEN.json');
      const author = JSON.parse(fs.readFileSync(frozenPath, 'utf8')).author as string;
      return { id: 'baseline', arm: 'baseline', author, model: null, modelDigest: null, repair: false, seed: null };
    }
    // v1 inputs come from tag v1: v2 later added app D to the shared control manifests.
    return JSON.parse(
      execFileSync('git', ['show', `v1:suites/generated/${id}/manifest.json`], { cwd: ROOT, encoding: 'utf8' }),
    ) as SuiteManifest;
  });

  const recomputed = computeMetrics({
    runId: stored.runId,
    commit: stored.commit,
    env: stored.env,
    frozen: stored.frozen,
    rows,
    manifests,
    mutants,
  });

  assert.equal(JSON.stringify(recomputed.suites), JSON.stringify(stored.suites), 'suites must be byte-identical to v1');
  assert.equal(JSON.stringify(recomputed.cells), JSON.stringify(stored.cells), 'cells must be byte-identical to v1');
  assert.equal(
    JSON.stringify(recomputed.versusBaseline),
    JSON.stringify(stored.versusBaseline),
    'versusBaseline must be byte-identical to v1',
  );
  // unionWithControl should also be computed for AI suites against aria-control
  assert.ok(Array.isArray(recomputed.unionWithControl) && recomputed.unionWithControl.length > 0);
});

test('cli freeze --out writes to custom path without touching frozen.json', () => {
  const tmp = makeTempDir('freeze-cli');
  const outPath = path.join(tmp, 'custom-frozen.json');
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'src', 'cli.ts'), 'freeze', '--mutants-sha', 'abc123', '--out', outPath], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    assert.equal(fs.existsSync(outPath), true);
    const verified = verifyFreezeFile(ROOT, outPath);
    assert.equal(verified.mutantsSha, 'abc123');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('v2 generateSuite + repairSuite end-to-end on miniapp preserves prefix, sets agentVersion=2, and replays offline byte-identically', async () => {
  const dir = makeTempDir('agent-v2-e2e');
  const appsDir = path.join(dir, 'apps');
  const exploredDir = path.join(dir, 'explored');
  const cacheDir = path.join(dir, 'cache');
  const out1 = path.join(dir, 'out1');
  const out2 = path.join(dir, 'out2');

  fs.cpSync(path.join(ROOT, 'test', 'fixtures', 'miniapp'), path.join(appsDir, 'miniapp'), { recursive: true });
  fs.writeFileSync(
    path.join(appsDir, 'miniapp', 'SPEC.md'),
    '# MiniApp\n1. **R1**: Shows Price: 10 and Count: 0.\n2. **R2**: Clicking Add one increments Count to 1.\n',
    'utf8',
  );

  const explored = await exploreApp({ appDir: path.join(appsDir, 'miniapp') });
  const transitions = deriveTransitions(explored);
  assert.ok(transitions.length >= 1, 'miniapp should have at least 1 transition');
  const transId = transitions[0].id;

  fs.mkdirSync(path.join(exploredDir, 'miniapp'), { recursive: true });
  fs.writeFileSync(path.join(exploredDir, 'miniapp', 'states.json'), `${JSON.stringify(explored, null, 2)}\n`, 'utf8');

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      if (req.url === '/api/version') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ version: '0.40.18' }));
        return;
      }
      if (req.url === '/api/tags') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ models: [{ name: 'qwen3.5:9b', digest: 'fake-v2-digest' }] }));
        return;
      }
      if (req.url === '/api/chat') {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
          messages: Array<{ role: string; content: string }>;
        };
        const sys = body.messages[0]?.content ?? '';
        const usr = body.messages[1]?.content ?? '';
        let content = '{}';

        if (sys.includes('test planner')) {
          content = JSON.stringify({
            cases: [
              { title: 'Initial price', requirement: 'R1', setup: 'none', states: ['S01'], transition: null, goal: 'Check Price: 10' },
              {
                title: 'Increment via transition',
                requirement: 'R2',
                setup: 'none',
                states: [transId],
                transition: transId,
                goal: 'Verify Count: 1 after click',
              },
            ],
          });
        } else if (sys.includes('repairing')) {
          // Repair T02 (assertion-only v2 DSL)
          content = JSON.stringify({
            steps: [{ op: 'expectText', text: 'Count: 1' }],
          });
        } else if (usr.includes('- ID: T01')) {
          // Non-transition case using v2 grounded target schema
          content = JSON.stringify({
            steps: [
              { op: 'goto', path: '/' },
              { op: 'expectVisible', target: 'button: Add one' },
              { op: 'expectText', text: 'Price: 10' },
            ],
          });
        } else {
          // Transition case T02: initially wrong assertion -> will be repaired while keeping prefix
          content = JSON.stringify({
            steps: [{ op: 'expectText', text: 'Count: 999' }],
          });
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            message: { role: 'assistant', content },
            done: true,
            done_reason: 'stop',
            prompt_eval_count: 100,
            eval_count: 30,
            total_duration: 150_000_000,
          }),
        );
        return;
      }
      res.writeHead(404);
      res.end();
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const fakeUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const gen1 = await generateSuite({
      rootDir: ROOT,
      appsDir,
      exploredDir,
      cacheDir,
      outRootDir: out1,
      baseUrl: fakeUrl,
      model: 'qwen3.5:9b',
      seed: 1,
      arm: 'dsl',
      apps: ['miniapp'],
      offline: false,
      agentVersion: 2,
    });
    assert.equal(gen1.suiteId, 'v2-9b-dsl-s1');
    assert.equal(gen1.manifest.agentVersion, 2);
    assert.equal(gen1.manifest.perApp?.miniapp.generated, 2);
    assert.equal(gen1.manifest.perApp?.miniapp.casesWithTransition, 1);

    const rep1 = await repairSuite({
      rootDir: ROOT,
      suiteId: gen1.suiteId,
      apps: ['miniapp'],
      appsDir,
      exploredDir,
      cacheDir,
      suitesRootDir: out1,
      outRootDir: out1,
      workDir: path.join(dir, 'work1'),
      baseUrl: fakeUrl,
      offline: false,
    });
    assert.equal(rep1.suiteId, 'v2-9b-dsl-s1-repair');
    assert.equal(rep1.manifest.agentVersion, 2);
    assert.equal(rep1.manifest.repairStats?.attempted, 1);
    assert.equal(rep1.manifest.repairStats?.accepted, 1);

    // Verify repaired T02 still has the exact action prefix from transition
    const repScripts = JSON.parse(fs.readFileSync(path.join(out1, rep1.suiteId, 'scripts.json'), 'utf8'));
    const t02 = repScripts.miniapp.find((r: { id: string }) => r.id === 'T02');
    const expectedPrefix = buildTransitionPrefixDsl(explored.states.find((s) => s.id === transId)!, explored).steps;
    assert.equal(hasMatchingDslPrefix(expectedPrefix, t02.steps), true);

    // Offline replay must be byte-identical
    await new Promise<void>((resolve) => server.close(() => resolve()));
    const gen2 = await generateSuite({
      rootDir: ROOT,
      appsDir,
      exploredDir,
      cacheDir,
      outRootDir: out2,
      baseUrl: 'http://127.0.0.1:1',
      model: 'qwen3.5:9b',
      seed: 1,
      arm: 'dsl',
      apps: ['miniapp'],
      offline: true,
      agentVersion: 2,
    });
    const rep2 = await repairSuite({
      rootDir: ROOT,
      suiteId: gen2.suiteId,
      apps: ['miniapp'],
      appsDir,
      exploredDir,
      cacheDir,
      suitesRootDir: out2,
      outRootDir: out2,
      workDir: path.join(dir, 'work2'),
      baseUrl: 'http://127.0.0.1:1',
      offline: true,
    });

    for (const suite of [gen1.suiteId, rep1.suiteId]) {
      const files1 = fs.readdirSync(path.join(out1, suite)).sort();
      const files2 = fs.readdirSync(path.join(out2, suite)).sort();
      assert.deepEqual(files1, files2);
      for (const f of files1) {
        assert.equal(
          fs.readFileSync(path.join(out1, suite, f)).equals(fs.readFileSync(path.join(out2, suite, f))),
          true,
          `Offline replay mismatch in ${suite}/${f}`,
        );
      }
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve())).catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
