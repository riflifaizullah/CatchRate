import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import {
  AppConfigSchema,
  isDestructiveBlocked,
  isSafeRelativePath,
  jsString,
  type ActionStep,
  type AppConfig,
} from './dsl.ts';
import type { SuiteManifest } from './metrics.ts';
import { startApp } from './serve.ts';

export const EXPLORE_MAX_DEPTH = 3;
export const EXPLORE_MAX_STATES = 25;
export const DEFAULT_SNAPSHOT_BUDGET_BYTES = 2400;
export const SNAPSHOT_TRIM_RULE =
  'LF-normalized body.ariaSnapshot() trimmed from the end at line boundaries to fit within maxBytes UTF-8 bytes, appending a truncation marker line when exceeded.';

export interface FillFieldAction {
  kind: 'input' | 'textarea' | 'select';
  name: string;
  value: string;
}

export type ExploreAction =
  | { op: 'clickLink'; name: string; href: string; nth: number }
  | { op: 'clickButton'; name: string }
  | { op: 'selectOption'; name: string; value: string }
  | { op: 'fillAndSubmit'; fields: FillFieldAction[]; submitName: string };

export interface ExploredState {
  id: string;
  setup: string;
  startPath: string;
  depth: number;
  actions: ExploreAction[];
  urlPath: string;
  ariaSnapshot: string;
  snapshotBytes: number;
  snapshotHash: string;
  summary: string;
}

export interface ExploredApp {
  app: string;
  maxDepth: number;
  maxStates: number;
  snapshotTrimRule: string;
  states: ExploredState[];
}

interface QueueItem {
  setup: string;
  startPath: string;
  depth: number;
  actions: ExploreAction[];
}

function normalizeLF(text: string): string {
  return text.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
}

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

export function trimAriaSnapshot(
  snapshot: string,
  maxBytes = DEFAULT_SNAPSHOT_BUDGET_BYTES,
): { text: string; truncated: boolean; originalBytes: number } {
  const norm = normalizeLF(snapshot);
  const originalBytes = Buffer.byteLength(norm, 'utf8');
  if (originalBytes <= maxBytes) {
    return { text: norm, truncated: false, originalBytes };
  }

  const lines = norm.split('\n');
  // Reserve space for the marker line
  const kept: string[] = [];
  let usedBytes = 0;

  for (let i = 0; i < lines.length; i++) {
    const remaining = lines.length - i;
    const marker = `\n... [truncated to ${maxBytes} bytes; ${remaining} lines omitted]`;
    const markerBytes = Buffer.byteLength(marker, 'utf8');
    const linePrefix = kept.length > 0 ? '\n' : '';
    const lineBytes = Buffer.byteLength(linePrefix + lines[i], 'utf8');
    if (usedBytes + lineBytes + markerBytes <= maxBytes) {
      kept.push(lines[i]);
      usedBytes += lineBytes;
    } else {
      break;
    }
  }

  if (kept.length === 0) {
    // Even the first line + marker exceeded maxBytes; hard-slice UTF-8 safely
    const marker = `... [truncated to ${maxBytes} bytes]`;
    const markerBytes = Buffer.byteLength(marker, 'utf8');
    if (markerBytes >= maxBytes) {
      return { text: marker.slice(0, maxBytes), truncated: true, originalBytes };
    }
    const avail = maxBytes - markerBytes - 1;
    let slice = lines[0];
    while (Buffer.byteLength(slice, 'utf8') > avail && slice.length > 0) {
      slice = slice.slice(0, -1);
    }
    return { text: `${slice}\n${marker}`, truncated: true, originalBytes };
  }

  const omitted = lines.length - kept.length;
  const text = `${kept.join('\n')}\n... [truncated to ${maxBytes} bytes; ${omitted} lines omitted]`;
  return { text, truncated: true, originalBytes };
}

async function createFirewalledContext(browser: Browser, baseUrl: string): Promise<BrowserContext> {
  const context = await browser.newContext({ baseURL: baseUrl });
  const allowedOrigin = new URL(baseUrl).origin;
  await context.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith('http://') || url.startsWith('https://')) {
      if (new URL(url).origin !== allowedOrigin) {
        await route.abort('blockedbyclient');
        return;
      }
    }
    await route.continue();
  });
  return context;
}

async function executeDslAction(page: Page, step: ActionStep): Promise<void> {
  switch (step.op) {
    case 'goto':
      await page.goto(step.path);
      return;
    case 'reload':
      await page.reload();
      return;
    case 'click': {
      const root = step.within
        ? page.getByRole(step.within.role).filter({ hasText: step.within.text }).first()
        : page;
      await root.getByRole(step.role, { name: step.name, exact: true }).click();
      return;
    }
    case 'fill': {
      const root = step.within
        ? page.getByRole(step.within.role).filter({ hasText: step.within.text }).first()
        : page;
      await root.getByRole(step.role, { name: step.name, exact: true }).fill(step.value);
      return;
    }
    case 'select': {
      const root = step.within
        ? page.getByRole(step.within.role).filter({ hasText: step.within.text }).first()
        : page;
      await root.getByRole(step.role, { name: step.name, exact: true }).selectOption(step.value);
      return;
    }
    case 'press': {
      if (step.role && step.name) {
        const root = step.within
          ? page.getByRole(step.within.role).filter({ hasText: step.within.text }).first()
          : page;
        await root.getByRole(step.role, { name: step.name, exact: true }).press(step.key);
      } else {
        await page.keyboard.press(step.key);
      }
      return;
    }
  }
}

async function executeExploreAction(page: Page, action: ExploreAction): Promise<void> {
  switch (action.op) {
    case 'clickLink':
      await page.getByRole('link', { name: action.name, exact: true }).nth(action.nth).click({ timeout: 3000 });
      return;
    case 'clickButton':
      await page.getByRole('button', { name: action.name, exact: true }).first().click({ timeout: 3000 });
      return;
    case 'selectOption':
      await page.getByRole('combobox', { name: action.name, exact: true }).first().selectOption(action.value, { timeout: 3000 });
      return;
    case 'fillAndSubmit':
      for (const f of action.fields) {
        if (f.kind === 'select') {
          await page.getByLabel(f.name, { exact: true }).first().selectOption(f.value, { timeout: 3000 });
        } else {
          await page.getByLabel(f.name, { exact: true }).first().fill(f.value, { timeout: 3000 });
        }
      }
      await page.getByRole('button', { name: action.submitName, exact: true }).first().click({ timeout: 3000 });
      return;
  }
}

async function replayToState(
  page: Page,
  app: AppConfig,
  item: QueueItem,
): Promise<{ urlPath: string; ariaSnapshot: string }> {
  if (item.setup !== 'none') {
    const steps = app.setups[item.setup] ?? [];
    for (const step of steps) {
      await executeDslAction(page, step);
    }
  } else {
    await page.goto(item.startPath, { timeout: 5000 });
  }
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(80);

  for (const action of item.actions) {
    await executeExploreAction(page, action);
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(80);
  }

  const u = new URL(page.url());
  const urlPath = u.pathname + u.search;
  const ariaSnapshot = normalizeLF(await page.locator('body').ariaSnapshot({ timeout: 3000 }));
  return { urlPath, ariaSnapshot };
}

interface RawDiscovered {
  links: Array<{ name: string; href: string; nth: number }>;
  buttons: Array<{ name: string }>;
  selects: Array<{ name: string; options: string[]; currentValue: string }>;
  forms: Array<{
    fields: FillFieldAction[];
    submits: string[];
  }>;
}

export function isExplorableName(app: AppConfig, pathname: string, name: string): boolean {
  return !isDestructiveBlocked(app, pathname, name);
}

async function discoverCandidateActions(page: Page, app: AppConfig, currentPathname: string): Promise<ExploreAction[]> {
  const raw = await page.evaluate((): RawDiscovered => {
    const isVisible = (el: Element): boolean => {
      if (el.closest('[hidden], [aria-hidden="true"]')) return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const collapse = (s: string | null | undefined): string => (s || '').replace(/\s+/g, ' ').trim();

    const getControlLabel = (el: Element): string => {
      const ariaLabel = collapse(el.getAttribute('aria-label'));
      if (ariaLabel) return ariaLabel;
      const labelledBy = el.getAttribute('aria-labelledby');
      if (labelledBy) {
        const parts = labelledBy
          .split(/\s+/)
          .map((id) => collapse(document.getElementById(id)?.textContent))
          .filter(Boolean);
        if (parts.length > 0) return parts.join(' ');
      }
      const id = el.getAttribute('id');
      if (id) {
        const lbl = document.querySelector(`label[for="${CSS.escape(id)}"]`);
        if (lbl) {
          const t = collapse(lbl.textContent);
          if (t) return t;
        }
      }
      const parentLabel = el.closest('label');
      if (parentLabel) {
        const clone = parentLabel.cloneNode(true) as Element;
        for (const child of clone.querySelectorAll('input, select, textarea, button')) {
          child.remove();
        }
        const t = collapse(clone.textContent);
        if (t) return t;
      }
      return collapse((el as HTMLElement).innerText || el.textContent);
    };

    const getButtonOrLinkName = (el: Element): string => {
      const ariaLabel = collapse(el.getAttribute('aria-label'));
      if (ariaLabel) return ariaLabel;
      const text = collapse((el as HTMLElement).innerText || el.textContent);
      if (text) return text;
      if (el instanceof HTMLInputElement && el.value) return collapse(el.value);
      return '';
    };

    // If a visible modal dialog is open, scope discovery to that dialog
    const visibleDialogs = Array.from(document.querySelectorAll('[role="dialog"]')).filter(isVisible);
    const scopeRoot: Element = visibleDialogs.length > 0 ? visibleDialogs[visibleDialogs.length - 1] : document.body;

    // 1. Links
    const links: Array<{ name: string; href: string; nth: number }> = [];
    const linkNameCounts = new Map<string, number>();
    const seenLinkKeys = new Set<string>();
    for (const a of Array.from(scopeRoot.querySelectorAll('a[href]'))) {
      if (!isVisible(a)) continue;
      const name = getButtonOrLinkName(a);
      if (!name) continue;
      const nth = linkNameCounts.get(name) ?? 0;
      linkNameCounts.set(name, nth + 1);
      const rawHref = a.getAttribute('href') || '';
      try {
        const resolved = new URL(rawHref, window.location.href);
        if (resolved.origin !== window.location.origin) continue;
        const rel = resolved.pathname + resolved.search;
        const key = `${name}\0${rel}`;
        if (!seenLinkKeys.has(key)) {
          seenLinkKeys.add(key);
          links.push({ name, href: rel, nth });
        }
      } catch {
        // skip invalid href
      }
    }

    // 2. Buttons
    const buttons: Array<{ name: string }> = [];
    const seenButtons = new Set<string>();
    for (const el of Array.from(scopeRoot.querySelectorAll('button, input[type="submit"], input[type="button"], [role="button"]'))) {
      if (!isVisible(el)) continue;
      if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') continue;
      const name = getButtonOrLinkName(el);
      if (!name || seenButtons.has(name)) continue;
      seenButtons.add(name);
      buttons.push({ name });
    }

    // 3. Selects
    const selects: Array<{ name: string; options: string[]; currentValue: string }> = [];
    const seenSelects = new Set<string>();
    for (const sel of Array.from(scopeRoot.querySelectorAll('select'))) {
      if (!isVisible(sel) || sel.disabled) continue;
      const name = getControlLabel(sel);
      if (!name || seenSelects.has(name)) continue;
      seenSelects.add(name);
      const options = Array.from(sel.options)
        .filter((o) => !o.disabled)
        .map((o) => o.value);
      selects.push({ name, options, currentValue: sel.value });
    }

    // 4. Forms ("fill all fields with fixed samples, then each submit")
    const forms: Array<{ fields: FillFieldAction[]; submits: string[] }> = [];
    for (const form of Array.from(scopeRoot.querySelectorAll('form'))) {
      if (!isVisible(form)) continue;
      const fields: FillFieldAction[] = [];
      const seenFieldNames = new Set<string>();
      for (const ctrl of Array.from(form.querySelectorAll('input, textarea, select'))) {
        if (!isVisible(ctrl)) continue;
        if ((ctrl as HTMLInputElement).disabled || (ctrl as HTMLInputElement).readOnly) continue;
        if (ctrl instanceof HTMLInputElement) {
          const t = (ctrl.type || 'text').toLowerCase();
          if (['hidden', 'submit', 'button', 'reset', 'checkbox', 'radio', 'file', 'image'].includes(t)) {
            continue;
          }
          const name = getControlLabel(ctrl);
          if (!name || seenFieldNames.has(name)) continue;
          seenFieldNames.add(name);
          let value = 'Sample entry text';
          if (t === 'number') {
            const minNum = Number(ctrl.min);
            value = Number.isFinite(minNum) && ctrl.min !== '' ? String(Math.max(1, minNum)) : '2';
          } else if (t === 'date') {
            value = ctrl.min && /^\d{4}-\d{2}-\d{2}$/.test(ctrl.min) ? ctrl.min : '2026-12-15';
          } else if (t === 'email') {
            value = 'user@example.test';
          } else if (t === 'tel') {
            value = '+12345678901';
          } else if (t === 'password') {
            value = 'sample-pass-1';
          }
          fields.push({ kind: 'input', name, value });
        } else if (ctrl instanceof HTMLTextAreaElement) {
          const name = getControlLabel(ctrl);
          if (!name || seenFieldNames.has(name)) continue;
          seenFieldNames.add(name);
          fields.push({ kind: 'textarea', name, value: 'Sample description text' });
        } else if (ctrl instanceof HTMLSelectElement) {
          const name = getControlLabel(ctrl);
          if (!name || seenFieldNames.has(name)) continue;
          seenFieldNames.add(name);
          const opts = Array.from(ctrl.options).filter((o) => !o.disabled);
          const chosen = opts.length > 1 ? opts[1].value : (opts[0]?.value ?? '');
          if (chosen !== '') {
            fields.push({ kind: 'select', name, value: chosen });
          }
        }
      }
      if (fields.length === 0) continue;

      const submits: string[] = [];
      const seenSubmits = new Set<string>();
      for (const btn of Array.from(form.querySelectorAll('button[type="submit"], button:not([type]), input[type="submit"]'))) {
        if (!isVisible(btn) || (btn as HTMLButtonElement).disabled) continue;
        const name = getButtonOrLinkName(btn);
        if (!name || seenSubmits.has(name)) continue;
        seenSubmits.add(name);
        submits.push(name);
      }
      if (submits.length > 0) {
        forms.push({ fields, submits });
      }
    }

    return { links, buttons, selects, forms };
  });

  const actions: ExploreAction[] = [];

  for (const link of raw.links) {
    if (!isSafeRelativePath(link.href) || !isExplorableName(app, currentPathname, link.name)) continue;
    actions.push({ op: 'clickLink', name: link.name, href: link.href, nth: link.nth });
  }

  for (const btn of raw.buttons) {
    if (!isExplorableName(app, currentPathname, btn.name)) continue;
    actions.push({ op: 'clickButton', name: btn.name });
  }

  for (const sel of raw.selects) {
    for (const val of sel.options) {
      if (val === sel.currentValue) continue;
      actions.push({ op: 'selectOption', name: sel.name, value: val });
    }
  }

  for (const form of raw.forms) {
    for (const submitName of form.submits) {
      if (!isExplorableName(app, currentPathname, submitName)) continue;
      actions.push({ op: 'fillAndSubmit', fields: form.fields, submitName });
    }
  }

  return actions;
}

function summarizeSnapshot(urlPath: string, ariaSnapshot: string): string {
  const headings: string[] = [];
  const controls: string[] = [];
  for (const line of ariaSnapshot.split('\n')) {
    const trimmed = line.trim();
    const hMatch = /^-\s+heading\s+"((?:\\.|[^"\\])*)"/.exec(trimmed);
    if (hMatch && headings.length < 3) {
      headings.push(hMatch[1].replaceAll('\\"', '"'));
      continue;
    }
    const cMatch = /^-\s+(button|link|textbox|combobox|checkbox|spinbutton|dialog|alert)\s+"((?:\\.|[^"\\])*)"/.exec(trimmed);
    if (cMatch && controls.length < 8) {
      controls.push(`${cMatch[1]}:${cMatch[2].replaceAll('\\"', '"')}`);
    }
  }
  const parts = [`url=${urlPath}`];
  if (headings.length > 0) parts.push(`headings=[${headings.join(', ')}]`);
  if (controls.length > 0) parts.push(`controls=[${controls.join(', ')}]`);
  return parts.join(' | ');
}

function formatActionShort(a: ExploreAction): string {
  switch (a.op) {
    case 'clickLink':
      return `link(${a.name})`;
    case 'clickButton':
      return `click(${a.name})`;
    case 'selectOption':
      return `select(${a.name}=${a.value})`;
    case 'fillAndSubmit':
      return `fill+submit(${a.submitName})`;
  }
}

export function buildCompactStateIndex(explored: ExploredApp): string {
  const lines: string[] = [];
  for (const s of explored.states) {
    const pathDesc =
      s.actions.length === 0
        ? s.setup !== 'none'
          ? `setup:${s.setup}`
          : `goto:${s.startPath}`
        : `${s.setup !== 'none' ? `setup:${s.setup}` : `goto:${s.startPath}`} -> ${s.actions.map(formatActionShort).join(' -> ')}`;
    lines.push(`${s.id} | setup=${s.setup} | path=${pathDesc} | ${s.summary}`);
  }
  return lines.join('\n');
}

export function extractObservedTargets(explored: ExploredApp): {
  roleNames: Set<string>;
  names: Set<string>;
} {
  const roleNames = new Set<string>();
  const names = new Set<string>();
  const re = /^-\s+([a-z]+)\s+"((?:\\.|[^"\\])*)"/;
  for (const state of explored.states) {
    for (const line of state.ariaSnapshot.split('\n')) {
      const m = re.exec(line.trim());
      if (m) {
        const role = m[1];
        const name = m[2].replaceAll('\\"', '"');
        roleNames.add(`${role}\0${name}`);
        names.add(name);
      }
    }
  }
  return { roleNames, names };
}

export async function exploreApp(opts: {
  appDir: string;
  maxDepth?: number;
  maxStates?: number;
}): Promise<ExploredApp> {
  const maxDepth = opts.maxDepth ?? EXPLORE_MAX_DEPTH;
  const maxStates = opts.maxStates ?? EXPLORE_MAX_STATES;

  const cfgPath = path.join(opts.appDir, 'app.json');
  const app = AppConfigSchema.parse(JSON.parse(fs.readFileSync(cfgPath, 'utf8')));

  const running = await startApp(opts.appDir);
  const browser = await chromium.launch({ headless: true });

  try {
    if (!(await running.healthCheck())) {
      throw new Error(`Health check failed before exploring ${app.id}`);
    }

    const queue: QueueItem[] = [];
    for (const startPath of app.startPaths) {
      queue.push({ setup: 'none', startPath, depth: 0, actions: [] });
    }
    for (const setupName of Object.keys(app.setups).sort()) {
      queue.push({ setup: setupName, startPath: app.startPaths[0], depth: 0, actions: [] });
    }

    const seenHashes = new Set<string>();
    const states: ExploredState[] = [];

    while (queue.length > 0 && states.length < maxStates) {
      const item = queue.shift()!;
      const context = await createFirewalledContext(browser, running.url);
      try {
        const page = await context.newPage();
        page.setDefaultTimeout(3000);
        let captured: { urlPath: string; ariaSnapshot: string };
        try {
          captured = await replayToState(page, app, item);
        } catch {
          // Action became non-actionable on this path; skip deterministically
          continue;
        }

        const snapshotHash = sha256(`${captured.urlPath}\0${captured.ariaSnapshot}`);
        if (seenHashes.has(snapshotHash)) {
          continue;
        }
        seenHashes.add(snapshotHash);

        const stateId = `S${String(states.length + 1).padStart(2, '0')}`;
        states.push({
          id: stateId,
          setup: item.setup,
          startPath: item.startPath,
          depth: item.depth,
          actions: item.actions,
          urlPath: captured.urlPath,
          ariaSnapshot: captured.ariaSnapshot,
          snapshotBytes: Buffer.byteLength(captured.ariaSnapshot, 'utf8'),
          snapshotHash,
          summary: summarizeSnapshot(captured.urlPath, captured.ariaSnapshot),
        });

        if (item.depth < maxDepth && states.length < maxStates) {
          const currentPathname = new URL(captured.urlPath, 'http://127.0.0.1').pathname;
          const nextActions = await discoverCandidateActions(page, app, currentPathname);
          for (const act of nextActions) {
            queue.push({
              setup: item.setup,
              startPath: item.startPath,
              depth: item.depth + 1,
              actions: [...item.actions, act],
            });
          }
        }
      } finally {
        await context.close();
      }
    }

    if (!(await running.healthCheck())) {
      throw new Error(`Health check failed after exploring ${app.id}`);
    }

    return {
      app: app.id,
      maxDepth,
      maxStates,
      snapshotTrimRule: SNAPSHOT_TRIM_RULE,
      states,
    };
  } finally {
    await browser.close();
    await running.stop();
  }
}

function emitExploreActionCode(action: ExploreAction): string[] {
  switch (action.op) {
    case 'clickLink':
      return [`  await page.getByRole('link', { name: ${jsString(action.name)}, exact: true }).nth(${action.nth}).click();`];
    case 'clickButton':
      return [`  await page.getByRole('button', { name: ${jsString(action.name)}, exact: true }).first().click();`];
    case 'selectOption':
      return [`  await page.getByRole('combobox', { name: ${jsString(action.name)}, exact: true }).first().selectOption(${jsString(action.value)});`];
    case 'fillAndSubmit': {
      const lines: string[] = [];
      for (const f of action.fields) {
        if (f.kind === 'select') {
          lines.push(`  await page.getByLabel(${jsString(f.name)}, { exact: true }).first().selectOption(${jsString(f.value)});`);
        } else {
          lines.push(`  await page.getByLabel(${jsString(f.name)}, { exact: true }).first().fill(${jsString(f.value)});`);
        }
      }
      lines.push(`  await page.getByRole('button', { name: ${jsString(action.submitName)}, exact: true }).first().click();`);
      return lines;
    }
  }
}

export function generateAriaControlSpec(
  explored: ExploredApp,
  fixtureImportPath: string,
  limit?: number,
): string {
  const selected = limit !== undefined ? explored.states.slice(0, limit) : explored.states;
  const header = [
    "import { expect } from '@playwright/test';",
    `import { test, runSetup } from '${fixtureImportPath}';`,
    '',
  ].join('\n');

  const blocks = selected.map((state) => {
    const lines: string[] = [];
    lines.push(
      `test(${jsString(state.id)}, { annotation: { type: 'title', description: ${jsString(state.summary)} } }, async ({ page }) => {`,
    );
    if (state.setup !== 'none') {
      lines.push(`  await runSetup(page, ${jsString(explored.app)}, ${jsString(state.setup)});`);
    } else {
      lines.push(`  await page.goto(${jsString(state.startPath)});`);
    }
    for (const action of state.actions) {
      lines.push(...emitExploreActionCode(action));
    }
    lines.push(
      `  await expect.poll(async () => (await page.locator('body').ariaSnapshot()).replaceAll('\\r\\n', '\\n')).toBe(${jsString(state.ariaSnapshot)});`,
    );
    lines.push('});');
    return lines.join('\n');
  });

  return blocks.length > 0 ? `${header}${blocks.join('\n\n')}\n` : header;
}

export function writeAriaControlSuites(opts: {
  exploredDir: string;
  outRootDir: string;
  apps: readonly string[];
  fixtureAbsPath: string;
}): { budgetedDir: string; allDir: string } {
  const budgetedDir = path.join(opts.outRootDir, 'aria-control');
  const allDir = path.join(opts.outRootDir, 'aria-control-all');
  fs.mkdirSync(budgetedDir, { recursive: true });
  fs.mkdirSync(allDir, { recursive: true });

  const budgetedFixture = '../../_shared/fixture.ts';
  const allFixture = '../../_shared/fixture.ts';

  const budgetedPerApp: NonNullable<SuiteManifest['perApp']> = {};
  const allPerApp: NonNullable<SuiteManifest['perApp']> = {};

  for (const app of opts.apps) {
    const statesPath = path.join(opts.exploredDir, app, 'states.json');
    if (!fs.existsSync(statesPath)) {
      throw new Error(`Missing explored states for "${app}" at ${statesPath}. Run "explore" first.`);
    }
    const explored = JSON.parse(fs.readFileSync(statesPath, 'utf8')) as ExploredApp;

    const budgetedCount = Math.min(10, explored.states.length);
    const budgetedCode = generateAriaControlSpec(explored, budgetedFixture, 10);
    fs.writeFileSync(path.join(budgetedDir, `${app}.spec.ts`), budgetedCode, 'utf8');
    budgetedPerApp[app] = {
      requested: budgetedCount,
      generated: budgetedCount,
      rejected: {},
      ungroundedTargets: 0,
    };

    const allCode = generateAriaControlSpec(explored, allFixture);
    fs.writeFileSync(path.join(allDir, `${app}.spec.ts`), allCode, 'utf8');
    allPerApp[app] = {
      requested: explored.states.length,
      generated: explored.states.length,
      rejected: {},
      ungroundedTargets: 0,
    };
  }

  const budgetedManifest: SuiteManifest = {
    id: 'aria-control',
    arm: 'aria-control',
    author: 'none',
    model: null,
    modelDigest: null,
    repair: false,
    seed: null,
    perApp: budgetedPerApp,
  };
  fs.writeFileSync(path.join(budgetedDir, 'manifest.json'), `${JSON.stringify(budgetedManifest, null, 2)}\n`, 'utf8');

  const allManifest: SuiteManifest = {
    id: 'aria-control-all',
    arm: 'aria-control',
    author: 'none',
    model: null,
    modelDigest: null,
    repair: false,
    seed: null,
    perApp: allPerApp,
  };
  fs.writeFileSync(path.join(allDir, 'manifest.json'), `${JSON.stringify(allManifest, null, 2)}\n`, 'utf8');

  return { budgetedDir, allDir };
}
