import { z } from 'zod';

export const ROLES = [
  'alert',
  'button',
  'cell',
  'checkbox',
  'columnheader',
  'combobox',
  'dialog',
  'heading',
  'link',
  'list',
  'listitem',
  'main',
  'navigation',
  'option',
  'radio',
  'region',
  'row',
  'searchbox',
  'spinbutton',
  'status',
  'tab',
  'table',
  'tabpanel',
  'textbox',
] as const;

export type Role = (typeof ROLES)[number];

export const REQUIREMENTS = [
  'R1',
  'R2',
  'R3',
  'R4',
  'R5',
  'R6',
  'R7',
  'R8',
  'R9',
  'R10',
  'R11',
  'R12',
] as const;

export type RequirementId = (typeof REQUIREMENTS)[number];

const RoleSchema = z.enum(ROLES);

const WithinSchema = z.object({
  role: RoleSchema,
  text: z.string().min(1),
});

export const ActionStepSchema = z.union([
  z.object({ op: z.literal('goto'), path: z.string().min(1) }),
  z.object({ op: z.literal('reload') }),
  z.object({
    op: z.literal('click'),
    role: RoleSchema,
    name: z.string().min(1),
    within: WithinSchema.optional(),
  }),
  z.object({
    op: z.literal('fill'),
    role: RoleSchema,
    name: z.string().min(1),
    value: z.string(),
    within: WithinSchema.optional(),
  }),
  z.object({
    op: z.literal('select'),
    role: RoleSchema,
    name: z.string().min(1),
    value: z.string(),
    within: WithinSchema.optional(),
  }),
  z.object({
    op: z.literal('press'),
    key: z.string().min(1),
    role: RoleSchema.optional(),
    name: z.string().min(1).optional(),
    within: WithinSchema.optional(),
  }),
]);

export const AssertionStepSchema = z.union([
  z.object({
    op: z.literal('expectVisible'),
    role: RoleSchema,
    name: z.string().min(1).optional(),
    text: z.string().min(1).optional(),
    within: WithinSchema.optional(),
  }),
  z.object({
    op: z.literal('expectHidden'),
    role: RoleSchema,
    name: z.string().min(1).optional(),
    text: z.string().min(1).optional(),
    within: WithinSchema.optional(),
  }),
  z.object({
    op: z.literal('expectText'),
    text: z.string().min(1),
    role: RoleSchema.optional(),
    name: z.string().min(1).optional(),
    within: WithinSchema.optional(),
  }),
  z.object({
    op: z.literal('expectNoText'),
    text: z.string().min(1),
    role: RoleSchema.optional(),
    name: z.string().min(1).optional(),
    within: WithinSchema.optional(),
  }),
  z.object({
    op: z.literal('expectUrl'),
    path: z.string().min(1),
  }),
  z.object({
    op: z.literal('expectValue'),
    role: RoleSchema,
    name: z.string().min(1),
    value: z.string(),
    within: WithinSchema.optional(),
  }),
  z.object({
    op: z.literal('expectChecked'),
    role: RoleSchema,
    name: z.string().min(1),
    checked: z.boolean(),
    within: WithinSchema.optional(),
  }),
  z.object({
    op: z.literal('expectCount'),
    role: RoleSchema,
    name: z.string().min(1).optional(),
    text: z.string().min(1).optional(),
    count: z.number().int().min(0),
    within: WithinSchema.optional(),
  }),
  z.object({
    op: z.literal('expectOrder'),
    role: RoleSchema,
    texts: z.array(z.string().min(1)).min(2),
    within: WithinSchema.optional(),
  }),
  z.object({
    op: z.literal('expectLang'),
    lang: z.string().min(1),
  }),
]);

export const StepSchema = z.union([ActionStepSchema, AssertionStepSchema]);

export type ActionStep = z.infer<typeof ActionStepSchema>;
export type AssertionStep = z.infer<typeof AssertionStepSchema>;
export type DslStep = z.infer<typeof StepSchema>;

const BaseScriptSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  requirement: z.enum(REQUIREMENTS),
  setup: z.string().min(1).optional(),
  steps: z.array(StepSchema).min(2).max(14),
});

export type DslScript = z.infer<typeof BaseScriptSchema>;

export const AppConfigSchema = z.object({
  id: z.string().min(1),
  startPaths: z.array(z.string().min(1)).min(1),
  setups: z.record(z.string(), z.array(ActionStepSchema)),
  // Path the app shows after a setup finishes (a setup can end in a redirect the compiler cannot see).
  setupLanding: z.record(z.string(), z.string().min(1)).optional(),
  destructiveExempt: z.array(
    z.object({
      path: z.string().min(1),
      name: z.string().min(1),
    }),
  ),
});

export type AppConfig = z.infer<typeof AppConfigSchema>;

export type CompileErrorReason =
  | 'schema_invalid'
  | 'unknown_setup'
  | 'invalid_path'
  | 'no_assertion_after_last_action'
  | 'destructive_target';

export type CompileScriptResult =
  | { ok: true; script: DslScript; body: string }
  | { ok: false; reason: CompileErrorReason; message: string };

const ACTION_OPS = new Set(['goto', 'reload', 'click', 'fill', 'select', 'press']);

const DESTRUCTIVE_WORDS_RE = new RegExp(
  '\\b(?:' +
    [
      // English
      'delete', 'remove', 'destroy', 'drop', 'purge', 'wipe', 'erase', 'reset', 'clear', 'deactivate',
      'logout', 'log\\s+out', 'sign\\s+out', 'pay', 'purchase',
      // Indonesian
      'hapus', 'buang', 'kosongkan', 'musnahkan', 'nonaktifkan', 'keluar', 'bayar', 'setel\\s+ulang',
      // Malay
      'padam', 'padamkan', 'hapuskan', 'singkir', 'musnah', 'nyahaktif', 'set\\s+semula',
    ].join('|') +
    ')\\b',
  'i',
);

export function isDestructiveName(name: string): boolean {
  return DESTRUCTIVE_WORDS_RE.test(name);
}

export function isSafeRelativePath(p: string): boolean {
  if (!p.startsWith('/')) return false;
  if (p.startsWith('//')) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(p)) return false;
  if (/[\r\n\0]/.test(p)) return false;
  try {
    const u = new URL(p, 'http://127.0.0.1');
    return u.origin === 'http://127.0.0.1';
  } catch {
    return false;
  }
}

// An exemption path ending in * is a prefix.
export function pathMatches(pattern: string, pathname: string): boolean {
  return pattern.endsWith('*') ? pathname.startsWith(pattern.slice(0, -1)) : normalizePathname(pattern) === pathname;
}

export function isExemptDestructive(app: AppConfig, pathname: string, name: string): boolean {
  const norm = normalizePathname(pathname);
  return app.destructiveExempt.some((ex) => pathMatches(ex.path, norm) && ex.name === name);
}

export function isDestructiveBlocked(app: AppConfig, pathname: string, name: string): boolean {
  return isDestructiveName(name) && !isExemptDestructive(app, pathname, name);
}

export const DslStepsOnlySchema = z.object({
  steps: z.array(StepSchema).min(2).max(14),
});

export function getDslStepsJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(DslStepsOnlySchema, { reused: 'inline' }) as Record<string, unknown>;
}

export function countDslAssertions(steps: readonly DslStep[]): number {
  return steps.filter((s) => !ACTION_OPS.has(s.op)).length;
}

export function dslAssertionSignature(steps: readonly DslStep[]): string {
  return JSON.stringify(steps.filter((s) => !ACTION_OPS.has(s.op)));
}

function normalizePathname(rawPath: string): string {
  const u = new URL(rawPath, 'http://127.0.0.1');
  return u.pathname;
}

export function jsString(value: string): string {
  return JSON.stringify(value)
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}

export function createAppScriptSchema(app: AppConfig) {
  const setupNames = ['none', ...Object.keys(app.setups)] as [string, ...string[]];
  return z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    requirement: z.enum(REQUIREMENTS),
    setup: z.enum(setupNames),
    steps: z.array(StepSchema).min(2).max(14),
  });
}

export function getDslJsonSchema(app: AppConfig): Record<string, unknown> {
  const schema = createAppScriptSchema(app);
  return z.toJSONSchema(schema, { reused: 'inline' }) as Record<string, unknown>;
}

function buildContainerExpr(within?: { role: Role; text: string }): string {
  if (!within) return 'page';
  return `page.getByRole(${jsString(within.role)}).filter({ hasText: ${jsString(within.text)} }).first()`;
}

function buildRoleLocatorExpr(
  role: Role,
  name: string | undefined,
  text: string | undefined,
  within: { role: Role; text: string } | undefined,
): string {
  const base = buildContainerExpr(within);
  let expr =
    name !== undefined
      ? `${base}.getByRole(${jsString(role)}, { name: ${jsString(name)}, exact: true })`
      : `${base}.getByRole(${jsString(role)})`;
  if (text !== undefined) {
    expr += `.filter({ hasText: ${jsString(text)} })`;
  }
  return expr;
}

function emitSettleLines(): string[] {
  return [
    "  await page.waitForLoadState('domcontentloaded');",
    '  await page.waitForTimeout(250);',
  ];
}

function emitStepLines(step: DslStep): string[] {
  switch (step.op) {
    case 'goto':
      return [`  await page.goto(${jsString(step.path)});`];
    case 'reload':
      return ['  await page.reload();'];
    case 'click': {
      const loc = buildRoleLocatorExpr(step.role, step.name, undefined, step.within);
      return [`  await ${loc}.click();`];
    }
    case 'fill': {
      const loc = buildRoleLocatorExpr(step.role, step.name, undefined, step.within);
      return [`  await ${loc}.fill(${jsString(step.value)});`];
    }
    case 'select': {
      const loc = buildRoleLocatorExpr(step.role, step.name, undefined, step.within);
      return [`  await ${loc}.selectOption(${jsString(step.value)});`];
    }
    case 'press': {
      if (step.role !== undefined && step.name !== undefined) {
        const loc = buildRoleLocatorExpr(step.role, step.name, undefined, step.within);
        return [`  await ${loc}.press(${jsString(step.key)});`];
      }
      return [`  await page.keyboard.press(${jsString(step.key)});`];
    }
    case 'expectVisible': {
      const loc = buildRoleLocatorExpr(step.role, step.name, step.text, step.within);
      return [`  await expect(${loc}.filter({ visible: true }).first()).toBeVisible();`];
    }
    case 'expectHidden': {
      const loc = buildRoleLocatorExpr(step.role, step.name, step.text, step.within);
      return [
        ...emitSettleLines(),
        `  await expect(${loc}.filter({ visible: true })).toHaveCount(0);`,
      ];
    }
    case 'expectText': {
      const base = buildContainerExpr(step.within);
      if (step.role !== undefined) {
        const loc = buildRoleLocatorExpr(step.role, step.name, step.text, step.within);
        return [`  await expect(${loc}.filter({ visible: true }).first()).toContainText(${jsString(step.text)});`];
      }
      return [`  await expect(${base}.getByText(${jsString(step.text)}).filter({ visible: true }).first()).toBeVisible();`];
    }
    case 'expectNoText': {
      const base = buildContainerExpr(step.within);
      const loc =
        step.role !== undefined
          ? buildRoleLocatorExpr(step.role, step.name, step.text, step.within)
          : `${base}.getByText(${jsString(step.text)})`;
      return [
        ...emitSettleLines(),
        `  await expect(${loc}.filter({ visible: true })).toHaveCount(0);`,
      ];
    }
    case 'expectUrl':
      return [
        `  await expect(page).toHaveURL((u) => (u.pathname + u.search) === ${jsString(step.path)});`,
      ];
    case 'expectValue': {
      const loc = buildRoleLocatorExpr(step.role, step.name, undefined, step.within);
      return [`  await expect(${loc}).toHaveValue(${jsString(step.value)});`];
    }
    case 'expectChecked': {
      const loc = buildRoleLocatorExpr(step.role, step.name, undefined, step.within);
      const lines = step.checked ? [] : emitSettleLines();
      lines.push(`  await expect(${loc}).toBeChecked({ checked: ${step.checked ? 'true' : 'false'} });`);
      return lines;
    }
    case 'expectCount': {
      const loc = buildRoleLocatorExpr(step.role, step.name, step.text, step.within);
      const lines = step.count === 0 ? emitSettleLines() : [];
      lines.push(`  await expect(${loc}).toHaveCount(${step.count});`);
      return lines;
    }
    case 'expectOrder': {
      const base = buildContainerExpr(step.within);
      const expectedArray = `[${step.texts.map(jsString).join(', ')}]`;
      return [
        `  await expect.poll(async () => {`,
        `    const all = await ${base}.getByRole(${jsString(step.role)}).filter({ visible: true }).allInnerTexts();`,
        `    const expected = ${expectedArray};`,
        '    let idx = -1;',
        '    for (const needle of expected) {',
        '      const next = all.findIndex((text, i) => i > idx && text.includes(needle));',
        '      if (next === -1) return false;',
        '      idx = next;',
        '    }',
        '    return true;',
        '  }).toBe(true);',
      ];
    }
    case 'expectLang':
      return [`  await expect(page.locator('html')).toHaveAttribute('lang', ${jsString(step.lang)});`];
  }
}

export function validateAndCompileScript(app: AppConfig, raw: unknown, index = 0): CompileScriptResult {
  const parsed = BaseScriptSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      reason: 'schema_invalid',
      message: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    };
  }

  const script = parsed.data;
  const setupName = script.setup ?? 'none';
  if (setupName !== 'none' && !(setupName in app.setups)) {
    return {
      ok: false,
      reason: 'unknown_setup',
      message: `Unknown setup "${setupName}" for app "${app.id}"`,
    };
  }

  let lastActionIdx = -1;
  let lastAssertionIdx = -1;
  for (let i = 0; i < script.steps.length; i++) {
    if (ACTION_OPS.has(script.steps[i].op)) {
      lastActionIdx = i;
    } else {
      lastAssertionIdx = i;
    }
  }
  if (lastAssertionIdx === -1 || lastAssertionIdx < lastActionIdx) {
    return {
      ok: false,
      reason: 'no_assertion_after_last_action',
      message: 'Script must include at least one assertion after its last action',
    };
  }

  // Static path tracking starts from startPaths[0] and updates only on explicit `goto` steps.
  // Limitation: it cannot know about runtime navigations caused by link clicks, form submissions,
  // client-side router pushState, or HTTP redirects.
  let currentPath = normalizePathname(app.startPaths[0] || '/');
  const setupSteps = setupName !== 'none' ? app.setups[setupName] : [];
  for (const s of setupSteps) {
    if (s.op === 'goto' && isSafeRelativePath(s.path)) {
      currentPath = normalizePathname(s.path);
    }
  }

  const landing = setupName !== 'none' ? app.setupLanding?.[setupName] : undefined;
  if (landing) currentPath = normalizePathname(landing);

  for (const step of script.steps) {
    if (step.op === 'goto' || step.op === 'expectUrl') {
      if (!isSafeRelativePath(step.path)) {
        return {
          ok: false,
          reason: 'invalid_path',
          message: `Disallowed path "${step.path}"`,
        };
      }
      if (step.op === 'goto') {
        currentPath = normalizePathname(step.path);
      }
    } else if (step.op === 'click' || step.op === 'press') {
      if (step.name !== undefined && isDestructiveName(step.name)) {
        const exempt = app.destructiveExempt.some(
          (ex) => pathMatches(ex.path, currentPath) && ex.name === step.name,
        );
        if (!exempt) {
          return {
            ok: false,
            reason: 'destructive_target',
            message: `Destructive target "${step.name}" is not exempt on path "${currentPath}"`,
          };
        }
      }
    }
  }

  // Titles key every result row and the Playwright test list, so they never come from the model.
  const testTitle = `T${String(index + 1).padStart(2, '0')} [${script.requirement}]`;
  const lines: string[] = [];
  lines.push(
    `test(${jsString(testTitle)}, { annotation: { type: 'title', description: ${jsString(script.title)} } }, async ({ page }) => {`,
  );
  if (setupName === 'none' && script.steps[0].op !== 'goto') {
    lines.push(`  await page.goto(${jsString(app.startPaths[0])});`);
  }
  if (setupName !== 'none') {
    lines.push(`  await runSetup(page, ${jsString(app.id)}, ${jsString(setupName)});`);
  }
  for (const step of script.steps) {
    lines.push(...emitStepLines(step));
  }
  lines.push('});');

  return { ok: true, script, body: lines.join('\n') };
}

function buildFileHeader(fixtureImportPath: string): string {
  return [
    "import { expect } from '@playwright/test';",
    `import { test, runSetup } from '${fixtureImportPath}';`,
    '',
  ].join('\n');
}

export function compileScriptToSpec(
  app: AppConfig,
  raw: unknown,
  fixtureImportPath: string,
): { ok: true; code: string; script: DslScript } | { ok: false; reason: CompileErrorReason; message: string } {
  const res = validateAndCompileScript(app, raw);
  if (!res.ok) return res;
  const code = `${buildFileHeader(fixtureImportPath)}${res.body}\n`;
  return { ok: true, code, script: res.script };
}

export function compileScriptsToSpec(
  app: AppConfig,
  rawScripts: unknown[],
  fixtureImportPath: string,
): {
  code: string;
  compiledCount: number;
  rejected: Array<{ index: number; reason: CompileErrorReason; message: string }>;
  rejectedByReason: Record<string, number>;
} {
  const blocks: string[] = [];
  const rejected: Array<{ index: number; reason: CompileErrorReason; message: string }> = [];
  const rejectedByReason: Record<string, number> = {};

  for (let i = 0; i < rawScripts.length; i++) {
    const res = validateAndCompileScript(app, rawScripts[i], i);
    if (res.ok) {
      blocks.push(res.body);
    } else {
      rejected.push({ index: i, reason: res.reason, message: res.message });
      rejectedByReason[res.reason] = (rejectedByReason[res.reason] ?? 0) + 1;
    }
  }

  const header = buildFileHeader(fixtureImportPath);
  const code = blocks.length > 0 ? `${header}${blocks.join('\n\n')}\n` : `${header}`;
  return { code, compiledCount: blocks.length, rejected, rejectedByReason };
}
