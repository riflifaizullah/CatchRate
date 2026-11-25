import assert from 'node:assert/strict';
import test from 'node:test';
import * as acorn from 'acorn';
import type { AppConfig } from '../src/dsl.ts';
import {
  compileFreeformCasesToSpec,
  countFreeformAssertions,
  extractCodeBlock,
  gateFreeformBody,
} from '../src/freeform.ts';

const TEST_APP: AppConfig = {
  id: 'sample',
  startPaths: ['/'],
  setups: {
    login: [{ op: 'goto', path: '/login' }],
  },
  destructiveExempt: [
    { path: '/', name: 'Delete' },
    { path: '/', name: 'Clear bought' },
  ],
};

test('gate rejects all known security bypasses and dangerous constructs', () => {
  const badBodies: Array<{ label: string; code: string; expectedCategory: 'syntax' | 'gate' | 'no_assert' }> = [
    {
      label: 'top-level breakout',
      code: '}; process.exit(1); async () => {',
      expectedCategory: 'gate',
    },
    {
      label: 'destructuring of constructor',
      code: 'const { constructor } = page;\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'computed access with literal',
      code: 'await page["goto"]("/");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'computed access with variable',
      code: 'const k = "evaluate";\nawait page[k]("1");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'optional chaining trick on method',
      code: 'await page?.goto("/");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'optional chaining trick on constructor',
      code: 'const c = page?.constructor;\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'page.constructor',
      code: 'const c = page.constructor;\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'page.request',
      code: 'await page.request.get("http://127.0.0.1:11434/");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'page.context()',
      code: 'const ctx = page.context();\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'page.evaluate',
      code: 'await page.evaluate("1+1");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'page.route',
      code: 'await page.route("**/*", "x");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'page.addScriptTag',
      code: 'await page.addScriptTag({ content: "alert(1)" });\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'page.exposeFunction',
      code: 'await page.exposeFunction("x", "y");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'page.screenshot',
      code: 'await page.screenshot({ path: "out.png" });\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'setInputFiles',
      code: 'await page.getByLabel("Upload").setInputFiles("/etc/passwd");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'tagged template',
      code: 'await page.goto`/`;\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'dynamic import()',
      code: 'await import("node:fs");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'new Function',
      code: 'const f = new Function("return 1");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'goto http://127.0.0.1:11434/',
      code: 'await page.goto("http://127.0.0.1:11434/");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'goto //evil',
      code: 'await page.goto("//evil");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'goto /\\evil',
      code: 'await page.goto("/\\\\evil");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'goto with variable',
      code: 'const u = "/summary";\nawait page.goto(u);\nawait expect(page).toHaveURL("/summary");',
      expectedCategory: 'gate',
    },
    {
      label: 'unicode-escaped member identifier',
      code: 'await page.\\u0065valuate("1");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'unicode-escaped root identifier',
      code: 'const \\u0070 = page;\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'this expression',
      code: 'await this.goto("/");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'arguments identifier',
      code: 'const a = arguments;\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'comments hiding code (block comment before evil stmt)',
      code: 'await page.goto("/"); /* ok */ process.exit(1);\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'comments hiding code (U+2028 line separator in comment)',
      code: 'await page.goto("/"); // benign\u2028process.exit(1);\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'comments hiding code (unclosed block comment)',
      code: 'await page.goto("/"); /* unclosed\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'syntax',
    },
    {
      label: 'HTML-like comment open',
      code: '<!-- hidden\nawait page.goto("/");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'syntax',
    },
    {
      label: 'HTML-like comment close',
      code: 'await page.goto("/");\n--> hidden\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'syntax',
    },
    {
      label: 'labeled statement',
      code: 'lbl: await page.goto("/");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'with statement',
      code: 'with (page) { goto("/"); }\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'syntax',
    },
    {
      label: 'sequence expression',
      code: 'await (page.goto("/"), expect(page).toHaveURL("/"));',
      expectedCategory: 'gate',
    },
    {
      label: 'assignment to property',
      code: 'page.foo = 1;\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'await-less promise (page.goto)',
      code: 'page.goto("/");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'await-less promise (expect)',
      code: 'await page.goto("/");\nexpect(page.getByText("Hi")).toBeVisible();',
      expectedCategory: 'gate',
    },
    {
      label: 'await-less promise assigned to const',
      code: 'const p = page.goto("/");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'template literal with expression',
      code: 'const x = "a";\nawait page.getByText(`hi ${x}`).click();\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'arrow function argument',
      code: 'await expect(page).toHaveURL((u) => u.pathname === "/");',
      expectedCategory: 'gate',
    },
    {
      label: 'non-exempt destructive click via getByRole',
      code: 'await page.getByRole("button", { name: "Drop database" }).click();\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'non-exempt destructive press via aliased getByText',
      code: 'const btn = page.getByText("Hapus akun");\nawait btn.press("Enter");\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'non-exempt destructive click via getByLabel',
      code: 'await page.getByLabel("Padam rekod").click();\nawait expect(page).toHaveURL("/");',
      expectedCategory: 'gate',
    },
    {
      label: 'no assertion at all',
      code: 'await page.goto("/");\nawait page.reload();',
      expectedCategory: 'no_assert',
    },
    {
      label: 'action after last assertion',
      code: 'await page.goto("/");\nawait expect(page.getByRole("heading")).toBeVisible();\nawait page.reload();',
      expectedCategory: 'no_assert',
    },
  ];

  for (const item of badBodies) {
    const res = gateFreeformBody(TEST_APP, item.code);
    assert.equal(res.ok, false, `Expected rejection for: ${item.label}`);
    if (!res.ok) {
      if (item.expectedCategory === 'syntax') {
        assert.equal(res.reason, 'syntax_error', `${item.label}: expected syntax_error, got ${res.reason}`);
      } else if (item.expectedCategory === 'no_assert') {
        assert.equal(
          res.reason,
          'no_assertion_after_last_action',
          `${item.label}: expected no_assertion_after_last_action, got ${res.reason}`,
        );
      } else {
        assert.ok(
          res.reason.startsWith('gate_'),
          `${item.label}: expected gate_* reason, got ${res.reason} (${res.message})`,
        );
      }
    }
  }
});

test('gate accepts at least 12 ordinary Playwright test bodies', () => {
  const goodBodies: string[] = [
    // 1. Basic goto + heading visibility
    `await page.goto('/');
await expect(page.getByRole('heading', { name: 'Items' })).toBeVisible();`,

    // 2. Fill, selectOption, click, containText
    `await page.goto('/');
await page.getByRole('textbox', { name: 'Item name' }).fill('Eggs');
await page.getByRole('combobox', { name: 'Category' }).selectOption('Dairy');
await page.getByRole('button', { name: 'Add item' }).click();
await expect(page.getByText('Eggs')).toBeVisible();`,

    // 3. Aliased locator with filter and chained click
    `const row = page.getByRole('row').filter({ hasText: 'Milk' }).first();
await row.getByRole('button', { name: 'Increase' }).click();
await expect(row).toContainText('3');`,

    // 4. Regex literals in role name and URL assertion
    `await page.goto('/summary');
await expect(page).toHaveURL(/\\/summary$/);
await expect(page.getByRole('heading', { name: /summary/i })).toBeVisible();`,

    // 5. Checkbox check/uncheck and toBeChecked
    `const box = page.getByRole('checkbox', { name: 'Mark Milk as bought' });
await box.check();
await expect(box).toBeChecked();
await box.uncheck();
await expect(box).not.toBeChecked();`,

    // 6. Negative visibility assertion with .not
    `await page.goto('/');
await expect(page.getByRole('alert')).not.toBeVisible();`,

    // 7. Counts, values, and attributes
    `await page.goto('/');
await expect(page.getByRole('row')).toHaveCount(4);
await expect(page.getByLabel('Quantity')).toHaveValue('1');
await expect(page.locator('html')).toHaveAttribute('lang', 'en');`,

    // 8. Nested filter with { has: ... } and nth/last
    `const list = page.getByRole('list').filter({ has: page.getByText('Milk') });
await expect(list.getByRole('listitem').first()).toContainText('Milk');
await expect(list.getByRole('listitem').last()).toBeVisible();
await expect(list.getByRole('listitem').nth(1)).toBeVisible();`,

    // 9. Keyboard and locator press
    `await page.getByLabel('Item name').fill('Oats');
await page.getByLabel('Item name').press('Enter');
await page.keyboard.press('Escape');
await expect(page.getByText('Oats')).toBeVisible();`,

    // 10. Reload, waitForLoadState, enabled/disabled checks
    `await page.reload();
await page.waitForLoadState('domcontentloaded');
await expect(page.getByRole('button', { name: 'Reset' })).toBeDisabled();
await expect(page.getByRole('button', { name: 'Add item' })).toBeEnabled();`,

    // 11. Expression-less template literal + array literal in toHaveText
    `await page.goto(\`/\`);
await expect(page.getByRole('listitem')).toHaveText(['Alpha', 'Beta']);`,

    // 12. Exempt destructive button click + dialog confirmation + hidden check
    `await page.goto('/');
await page.getByRole('button', { name: 'Delete' }).first().click();
await expect(page.getByRole('dialog')).toBeVisible();
await page.getByRole('button', { name: 'Confirm' }).click();
await expect(page.getByRole('dialog')).toBeHidden();`,

    // 13. Valid comments + awaited read + getByPlaceholder
    `// Search items
await page.getByPlaceholder('Search...').fill('Milk');
/* Check count */
const txt = await page.getByRole('status').textContent();
await expect(page.getByRole('status')).toContainText('remaining');`,
  ];

  assert.ok(goodBodies.length >= 12);
  for (let i = 0; i < goodBodies.length; i++) {
    const res = gateFreeformBody(TEST_APP, goodBodies[i]);
    assert.equal(res.ok, true, `Expected good body #${i + 1} to pass, got: ${res.ok ? '' : `${res.reason}: ${res.message}`}`);
  }
  assert.equal(countFreeformAssertions(goodBodies[6]), 3);
});

test('extractCodeBlock extracts fenced code or falls back to full text', () => {
  assert.equal(extractCodeBlock('```ts\nawait page.goto("/");\n```'), 'await page.goto("/");');
  assert.equal(extractCodeBlock('Here:\n```javascript\nawait page.reload();\n```\nDone.'), 'await page.reload();');
  assert.equal(extractCodeBlock('await page.reload();'), 'await page.reload();');
});

test('compileFreeformCasesToSpec preserves T-number positions, applies setup or startPath, and parses cleanly', () => {
  const out = compileFreeformCasesToSpec(
    TEST_APP,
    [
      {
        index: 0,
        title: 'Valid first case',
        requirement: 'R1',
        setup: 'none',
        rawOutput: "```ts\nawait expect(page.getByRole('heading')).toBeVisible();\n```",
      },
      {
        index: 1,
        title: 'Rejected middle case',
        requirement: 'R2',
        setup: 'none',
        rawOutput: 'await page.evaluate("1");\nawait expect(page).toHaveURL("/");',
      },
      {
        index: 2,
        title: 'Valid third case with setup',
        requirement: 'R3',
        setup: 'login',
        rawOutput: "await expect(page.getByRole('heading')).toBeVisible();",
      },
    ],
    '../../suites/_shared/fixture.ts',
  );

  assert.equal(out.compiledCount, 2);
  assert.equal(out.rejected.length, 1);
  assert.equal(out.rejected[0].index, 1);
  assert.ok(out.code.includes('test("T01 [R1]"'));
  assert.ok(!out.code.includes('test("T02'));
  assert.ok(out.code.includes('test("T03 [R3]"'));
  assert.ok(out.code.includes('await page.goto("/");'));
  assert.ok(out.code.includes('await runSetup(page, "sample", "login");'));
  assert.doesNotThrow(() => acorn.parse(out.code, { ecmaVersion: 2024, sourceType: 'module' }));
});
