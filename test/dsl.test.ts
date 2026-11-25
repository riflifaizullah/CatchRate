import assert from 'node:assert/strict';
import test from 'node:test';
import * as acorn from 'acorn';
import {
  compileScriptsToSpec,
  compileScriptToSpec,
  getDslJsonSchema,
  validateAndCompileScript,
  type AppConfig,
} from '../src/dsl.ts';

const SAMPLE_APP: AppConfig = {
  id: 'helpdesk',
  startPaths: ['/login', '/tickets'],
  setups: {
    login: [
      { op: 'goto', path: '/login' },
      { op: 'fill', role: 'textbox', name: 'Email', value: 'agent@desklite.local' },
      { op: 'fill', role: 'textbox', name: 'Password', value: 'desk-pass-2026' },
      { op: 'click', role: 'button', name: 'Sign in' },
    ],
  },
  destructiveExempt: [{ path: '/tickets', name: 'Delete' }],
};

test('getDslJsonSchema emits closed enums and no $ref, $defs, or oneOf', () => {
  const schema = getDslJsonSchema(SAMPLE_APP);
  const raw = JSON.stringify(schema);
  assert.equal(raw.includes('"$ref"'), false, 'must not contain $ref');
  assert.equal(raw.includes('"$defs"'), false, 'must not contain $defs');
  assert.equal(raw.includes('"oneOf"'), false, 'must not contain oneOf');

  const props = (schema as { properties: Record<string, { enum?: string[] }> }).properties;
  assert.deepEqual(props.requirement.enum, [
    'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10', 'R11', 'R12',
  ]);
  assert.deepEqual(props.setup.enum, ['none', 'login']);
});

test('compileScriptToSpec is pure, byte-stable, and restricts imports', () => {
  const script = {
    id: 'T03',
    title: 'Deleted ticket disappears',
    requirement: 'R10',
    setup: 'login',
    steps: [
      { op: 'goto', path: '/tickets' },
      { op: 'click', role: 'button', name: 'Delete', within: { role: 'row', text: 'Printer' } },
      { op: 'click', role: 'button', name: 'Confirm' },
      { op: 'expectNoText', text: 'Printer' },
    ],
  };

  const out1 = compileScriptToSpec(SAMPLE_APP, script, '../../suites/_shared/fixture.ts');
  const out2 = compileScriptToSpec(SAMPLE_APP, script, '../../suites/_shared/fixture.ts');
  assert.equal(out1.ok, true);
  assert.equal(out2.ok, true);
  if (!out1.ok || !out2.ok) return;
  assert.equal(out1.code, out2.code);

  const importLines = out1.code.split('\n').filter((line) => line.startsWith('import '));
  assert.equal(importLines.length, 2);
  assert.match(importLines[0], /from '@playwright\/test';$/);
  assert.match(importLines[1], /from '\.\.\/\.\.\/suites\/_shared\/fixture\.ts';$/);

  assert.match(out1.code, /exact: true/);
  assert.match(out1.code, /waitForLoadState\('domcontentloaded'\)/);
  assert.match(out1.code, /waitForTimeout\(250\)/);
  assert.doesNotThrow(() => acorn.parse(out1.code, { ecmaVersion: 2024, sourceType: 'module' }));
});

test('compiler rejects missing assertion after last action', () => {
  const noAssert = validateAndCompileScript(SAMPLE_APP, {
    id: 'T01',
    title: 'No assertion',
    requirement: 'R1',
    steps: [
      { op: 'goto', path: '/login' },
      { op: 'reload' },
    ],
  });
  assert.equal(noAssert.ok, false);
  if (!noAssert.ok) assert.equal(noAssert.reason, 'no_assertion_after_last_action');

  const actionAfterAssert = validateAndCompileScript(SAMPLE_APP, {
    id: 'T02',
    title: 'Trailing click',
    requirement: 'R1',
    steps: [
      { op: 'goto', path: '/login' },
      { op: 'expectText', text: 'Sign in' },
      { op: 'click', role: 'button', name: 'Sign in' },
    ],
  });
  assert.equal(actionAfterAssert.ok, false);
  if (!actionAfterAssert.ok) assert.equal(actionAfterAssert.reason, 'no_assertion_after_last_action');
});

test('compiler rejects absolute, protocol-relative, and off-origin paths', () => {
  for (const badPath of ['https://evil.example/x', 'http://127.0.0.1/x', '//evil.example/x', 'javascript:alert(1)', 'tickets']) {
    const res = validateAndCompileScript(SAMPLE_APP, {
      id: 'T01',
      title: 'Bad path',
      requirement: 'R1',
      steps: [
        { op: 'goto', path: badPath },
        { op: 'expectText', text: 'Hi' },
      ],
    });
    assert.equal(res.ok, false, `expected ${badPath} to fail`);
    if (!res.ok) assert.equal(res.reason, 'invalid_path');
  }
});

test('compiler rejects unknown setup', () => {
  const res = validateAndCompileScript(SAMPLE_APP, {
    id: 'T01',
    title: 'Unknown setup',
    requirement: 'R1',
    setup: 'adminLogin',
    steps: [
      { op: 'goto', path: '/tickets' },
      { op: 'expectText', text: 'Tickets' },
    ],
  });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.reason, 'unknown_setup');
});

test('compiler enforces EN/ID/MS destructive word checks with (path, name) exemptions', () => {
  // Exempt on /tickets
  const allowed = validateAndCompileScript(SAMPLE_APP, {
    id: 'T10',
    title: 'Exempt delete',
    requirement: 'R10',
    setup: 'login',
    steps: [
      { op: 'goto', path: '/tickets?status=Open' },
      { op: 'click', role: 'button', name: 'Delete' },
      { op: 'expectVisible', role: 'dialog' },
    ],
  });
  assert.equal(allowed.ok, true);

  // Same name "Delete" on non-exempt path /login must be rejected
  const wrongPath = validateAndCompileScript(SAMPLE_APP, {
    id: 'T11',
    title: 'Delete on wrong path',
    requirement: 'R10',
    steps: [
      { op: 'goto', path: '/login' },
      { op: 'click', role: 'button', name: 'Delete' },
      { op: 'expectText', text: 'gone' },
    ],
  });
  assert.equal(wrongPath.ok, false);
  if (!wrongPath.ok) assert.equal(wrongPath.reason, 'destructive_target');

  // EN, ID, MS destructive targets must all be rejected when not exempt
  for (const name of ['Drop database', 'Clear all data', 'Hapus akun', 'Kosongkan senarai', 'Padam rekod', 'Buang semua']) {
    const res = validateAndCompileScript(SAMPLE_APP, {
      id: 'T12',
      title: `Destructive ${name}`,
      requirement: 'R10',
      steps: [
        { op: 'goto', path: '/tickets' },
        { op: 'click', role: 'button', name },
        { op: 'expectText', text: 'done' },
      ],
    });
    assert.equal(res.ok, false, `expected "${name}" to be rejected`);
    if (!res.ok) assert.equal(res.reason, 'destructive_target');
  }
});

test('compiler safely escapes quotes, backticks, newlines, template syntax, and unicode line separators', () => {
  const nasty = `quote' "double" \`tick\` \n\r \${process.exit(1)} \u2028line\u2029para`;
  const res = compileScriptToSpec(
    SAMPLE_APP,
    {
      id: 'T99',
      title: nasty,
      requirement: 'R12',
      steps: [
        { op: 'goto', path: '/tickets' },
        { op: 'fill', role: 'textbox', name: 'Search', value: nasty },
        { op: 'expectText', text: nasty },
      ],
    },
    '../../suites/_shared/fixture.ts',
  );
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.code.includes('\u2028'), false, 'raw U+2028 must be escaped');
  assert.equal(res.code.includes('\u2029'), false, 'raw U+2029 must be escaped');
  const ast = acorn.parse(res.code, { ecmaVersion: 2024, sourceType: 'module' });
  const serializedAst = JSON.stringify(ast);
  assert.equal(serializedAst.includes('"TemplateLiteral"'), false, 'must emit no template literals');
  assert.equal(serializedAst.includes(JSON.stringify(nasty)), true, 'parsed string literal preserves exact value');
});

test('compileScriptsToSpec compiles all assertions including expectOrder, expectUrl, expectLang, expectCount, expectChecked, expectValue', () => {
  const res = compileScriptsToSpec(
    SAMPLE_APP,
    [
      {
        id: 'T20',
        title: 'Full assertion coverage',
        requirement: 'R6',
        setup: 'none',
        steps: [
          { op: 'goto', path: '/tickets?sort=title' },
          { op: 'expectUrl', path: '/tickets?sort=title' },
          { op: 'expectLang', lang: 'en' },
          { op: 'expectText', text: 'Tickets' },
          { op: 'expectVisible', role: 'heading', name: 'Tickets' },
          { op: 'expectOrder', role: 'row', texts: ['Alpha', 'Beta'] },
          { op: 'expectCount', role: 'row', count: 0 },
          { op: 'expectValue', role: 'textbox', name: 'Search', value: '' },
          { op: 'expectChecked', role: 'checkbox', name: 'Done', checked: true },
          { op: 'expectHidden', role: 'dialog', name: 'Confirm delete' },
        ],
      },
    ],
    '../../suites/_shared/fixture.ts',
  );
  assert.equal(res.rejected.length, 0);
  assert.equal(res.compiledCount, 1);
  assert.match(res.code, /u\.pathname \+ u\.search/);
  assert.match(res.code, /toHaveAttribute\('lang'/);
  assert.match(res.code, /filter\(\{ visible: true \}\)\.first\(\)/);
  assert.doesNotThrow(() => acorn.parse(res.code, { ecmaVersion: 2024, sourceType: 'module' }));
});
