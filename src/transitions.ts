import { isDeepStrictEqual } from 'node:util';
import { jsString, ROLES, type ActionStep, type DslStep, type Role } from './dsl.ts';
import type { ExploreAction, ExploredApp, ExploredState } from './explore.ts';

export const DEFAULT_TRANSITION_DIFF_BUDGET_BYTES = 600;
export const DEFAULT_TRANSITION_INDEX_BUDGET_BYTES = 2400;

export interface Transition {
  id: string;
  from: string;
  action: ExploreAction;
  added: string[];
  removed: string[];
}

const ROLE_SET = new Set<string>(ROLES);
const CONTAINER_ROLES: readonly Role[] = [
  'row',
  'listitem',
  'dialog',
  'region',
  'navigation',
  'tabpanel',
  'list',
  'table',
  'main',
];

function normalizeLF(text: string): string {
  return text.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
}

function unescapeAriaString(raw: string): string {
  return raw.replaceAll('\\"', '"').replaceAll('\\\\', '\\');
}

function capLinesByBytes(lines: readonly string[], maxBytes: number): string[] {
  if (lines.length === 0) return [];
  const full = lines.join('\n');
  if (Buffer.byteLength(full, 'utf8') <= maxBytes) {
    return [...lines];
  }

  const kept: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const remaining = lines.length - (i + 1);
    const marker = `... [truncated to ${maxBytes} bytes; ${remaining} lines omitted]`;
    const candidate = [...kept, lines[i], marker].join('\n');
    if (Buffer.byteLength(candidate, 'utf8') <= maxBytes) {
      kept.push(lines[i]);
    } else {
      break;
    }
  }

  const omitted = lines.length - kept.length;
  const marker = `... [truncated to ${maxBytes} bytes; ${omitted} lines omitted]`;
  if (kept.length > 0) {
    return [...kept, marker];
  }

  if (Buffer.byteLength(marker, 'utf8') <= maxBytes) {
    return [marker];
  }

  let sliced = `... [truncated to ${maxBytes} bytes]`;
  while (Buffer.byteLength(sliced, 'utf8') > maxBytes && sliced.length > 0) {
    sliced = sliced.slice(0, -1);
  }
  return sliced.length > 0 ? [sliced] : [];
}

/**
 * Line-level multiset diff between two ARIA snapshots.
 * Leading indentation is preserved verbatim; lines stay in appearance order.
 * Both `added` and `removed` are independently capped to `maxBytes` UTF-8 bytes.
 */
export function diffAriaSnapshots(
  before: string,
  after: string,
  maxBytes = DEFAULT_TRANSITION_DIFF_BUDGET_BYTES,
): { added: string[]; removed: string[] } {
  const normBefore = normalizeLF(before);
  const normAfter = normalizeLF(after);
  const beforeLines = normBefore === '' ? [] : normBefore.split('\n');
  const afterLines = normAfter === '' ? [] : normAfter.split('\n');

  const beforeCounts = new Map<string, number>();
  for (const line of beforeLines) {
    beforeCounts.set(line, (beforeCounts.get(line) ?? 0) + 1);
  }
  const afterCounts = new Map<string, number>();
  for (const line of afterLines) {
    afterCounts.set(line, (afterCounts.get(line) ?? 0) + 1);
  }

  const remBefore = new Map(beforeCounts);
  const rawAdded: string[] = [];
  for (const line of afterLines) {
    const c = remBefore.get(line) ?? 0;
    if (c > 0) {
      remBefore.set(line, c - 1);
    } else {
      rawAdded.push(line);
    }
  }

  const remAfter = new Map(afterCounts);
  const rawRemoved: string[] = [];
  for (const line of beforeLines) {
    const c = remAfter.get(line) ?? 0;
    if (c > 0) {
      remAfter.set(line, c - 1);
    } else {
      rawRemoved.push(line);
    }
  }

  return {
    added: capLinesByBytes(rawAdded, maxBytes),
    removed: capLinesByBytes(rawRemoved, maxBytes),
  };
}

export function deriveTransitions(
  explored: ExploredApp,
  maxDiffBytes = DEFAULT_TRANSITION_DIFF_BUDGET_BYTES,
): Transition[] {
  const transitions: Transition[] = [];

  for (const state of explored.states) {
    if (state.actions.length === 0) continue;
    const parentActions = state.actions.slice(0, -1);
    const parent = explored.states.find(
      (candidate) =>
        candidate.setup === state.setup &&
        candidate.startPath === state.startPath &&
        candidate.actions.length === parentActions.length &&
        isDeepStrictEqual(candidate.actions, parentActions),
    );
    if (!parent) continue;

    const { added, removed } = diffAriaSnapshots(parent.ariaSnapshot, state.ariaSnapshot, maxDiffBytes);
    transitions.push({
      id: state.id,
      from: parent.id,
      action: state.actions[state.actions.length - 1],
      added,
      removed,
    });
  }

  return transitions;
}

export function formatExploreActionShort(action: ExploreAction): string {
  switch (action.op) {
    case 'clickLink':
      return `link(${action.name})`;
    case 'clickButton':
      return `click(${action.name})`;
    case 'selectOption':
      return `select(${action.name}=${action.value})`;
    case 'fillAndSubmit':
      return `fill+submit(${action.submitName})`;
  }
}

function previewDiffLines(lines: readonly string[], maxPreviewChars = 70): string {
  const real = lines.filter((l) => !l.startsWith('... [truncated'));
  if (real.length === 0) return '(none)';
  const first = real[0].trim();
  const extra = real.length > 1 ? ` (+${real.length - 1})` : '';
  const body = first.length > maxPreviewChars ? `${first.slice(0, maxPreviewChars - 3)}...` : first;
  return `${body}${extra}`;
}

export function buildCompactTransitionIndex(
  explored: ExploredApp,
  transitions: readonly Transition[],
  maxBytes = DEFAULT_TRANSITION_INDEX_BUDGET_BYTES,
): string {
  if (transitions.length === 0) return '(no transitions)';
  const stateById = new Map(explored.states.map((s) => [s.id, s]));
  const lines = transitions.map((t) => {
    const st = stateById.get(t.id);
    const setupPart = st ? ` | setup=${st.setup}` : '';
    return `${t.id} | from=${t.from}${setupPart} | action=${formatExploreActionShort(t.action)} | + ${previewDiffLines(t.added)} | - ${previewDiffLines(t.removed)}`;
  });
  return capLinesByBytes(lines, maxBytes).join('\n');
}

interface ParsedAriaLine {
  index: number;
  indent: number;
  trimmed: string;
  role: string | null;
  name: string | null;
  textAfterColon: string | null;
}

function parseAriaLines(snapshot: string): ParsedAriaLine[] {
  const rawLines = normalizeLF(snapshot).split('\n');
  const roleNameRe = /^-\s+([a-z]+)\s+"((?:\\.|[^"\\])*)"(?:\s*\[[^\]]*\])*(?::\s*(.*))?$/;
  const roleOnlyRe = /^-\s+([a-z]+)(?:\s*\[[^\]]*\])*:\s*(.*)$/;
  return rawLines.map((line, index) => {
    const trimmed = line.trimStart();
    const indent = line.length - trimmed.length;
    const m1 = roleNameRe.exec(trimmed);
    if (m1) {
      return {
        index,
        indent,
        trimmed,
        role: m1[1],
        name: unescapeAriaString(m1[2]),
        textAfterColon: m1[3] ? m1[3].trim() : null,
      };
    }
    const m2 = roleOnlyRe.exec(trimmed);
    if (m2) {
      return {
        index,
        indent,
        trimmed,
        role: m2[1],
        name: null,
        textAfterColon: m2[2] ? m2[2].trim() : null,
      };
    }
    return { index, indent, trimmed, role: null, name: null, textAfterColon: null };
  });
}

function getSubtreeEnd(lines: readonly ParsedAriaLine[], startIdx: number): number {
  const baseIndent = lines[startIdx].indent;
  let end = startIdx + 1;
  while (end < lines.length && lines[end].indent > baseIndent) {
    end += 1;
  }
  return end;
}

function extractCandidateTextsInSubtree(lines: readonly ParsedAriaLine[], startIdx: number, endIdx: number): string[] {
  const leafCells: string[] = [];
  const otherTexts: string[] = [];

  for (let i = startIdx + 1; i < endIdx; i++) {
    const ln = lines[i];
    const hasChild = i + 1 < endIdx && lines[i + 1].indent > ln.indent;
    if (ln.role === 'cell' && !hasChild && ln.name && ln.name.trim().length > 0) {
      leafCells.push(ln.name.trim());
    } else if (ln.role === 'text' && ln.textAfterColon) {
      const cleaned = ln.textAfterColon.replace(/^"(.*)"$/, '$1').trim();
      if (cleaned.length > 0) otherTexts.push(cleaned);
    } else if ((ln.role === 'heading' || ln.role === 'link') && ln.name && ln.name.trim().length > 0) {
      otherTexts.push(ln.name.trim());
    }
  }

  return [...new Set([...leafCells, ...otherTexts])];
}

function subtreeVisibleTextBlob(lines: readonly ParsedAriaLine[], startIdx: number, endIdx: number): string {
  const parts: string[] = [];
  for (let i = startIdx; i < endIdx; i++) {
    const ln = lines[i];
    if (ln.name) parts.push(ln.name);
    if (ln.textAfterColon) parts.push(ln.textAfterColon);
  }
  return parts.join(' ');
}

function resolveDisambiguatingWithin(
  ariaSnapshot: string | undefined,
  role: Role,
  name: string,
  occurrenceIndex: number,
): { role: Role; text: string } | undefined {
  if (!ariaSnapshot) return undefined;
  const lines = parseAriaLines(ariaSnapshot);
  const matches = lines.filter((l) => l.role === role && l.name === name);
  if (matches.length <= 1) return undefined;

  const target = matches[occurrenceIndex];
  if (!target) return undefined;

  // Walk upward to enclosing container ancestors
  const ancestors: ParsedAriaLine[] = [];
  let curIndent = target.indent;
  for (let i = target.index - 1; i >= 0; i--) {
    if (lines[i].indent < curIndent) {
      curIndent = lines[i].indent;
      if (lines[i].role && CONTAINER_ROLES.includes(lines[i].role as Role)) {
        ancestors.push(lines[i]);
      }
    }
  }

  for (const anc of ancestors) {
    const ancRole = anc.role as Role;
    const ancEnd = getSubtreeEnd(lines, anc.index);
    const sameRoleInside = lines
      .slice(anc.index + 1, ancEnd)
      .filter((l) => l.role === role && l.name === name);
    if (sameRoleInside.length !== 1) continue;

    const candidates = extractCandidateTextsInSubtree(lines, anc.index, ancEnd);
    const allContainers = lines.filter((l) => l.role === ancRole);

    for (const text of candidates) {
      // Find the FIRST container of ancRole whose subtree contains `text`
      const firstMatchingContainer = allContainers.find((c) => {
        const cEnd = getSubtreeEnd(lines, c.index);
        return subtreeVisibleTextBlob(lines, c.index, cEnd).includes(text);
      });
      if (firstMatchingContainer && firstMatchingContainer.index === anc.index) {
        return { role: ancRole, text };
      }
    }
  }

  return undefined;
}

function resolveInputFieldRole(
  fieldName: string,
  parentSnapshot: string | undefined,
  explored: ExploredApp | undefined,
): Role {
  const checkSnapshot = (snap: string): Role | null => {
    const lines = parseAriaLines(snap);
    for (const preferred of ['spinbutton', 'searchbox', 'textbox'] as const) {
      if (lines.some((l) => l.role === preferred && l.name === fieldName)) {
        return preferred;
      }
    }
    return null;
  };

  if (parentSnapshot) {
    const found = checkSnapshot(parentSnapshot);
    if (found) return found;
  }
  if (explored) {
    for (const st of explored.states) {
      const found = checkSnapshot(st.ariaSnapshot);
      if (found) return found;
    }
  }
  return 'textbox';
}

function findStateForPrefix(
  explored: ExploredApp | undefined,
  setup: string,
  startPath: string,
  actions: readonly ExploreAction[],
): ExploredState | undefined {
  if (!explored) return undefined;
  return explored.states.find(
    (s) =>
      s.setup === setup &&
      s.startPath === startPath &&
      s.actions.length === actions.length &&
      isDeepStrictEqual(s.actions, actions),
  );
}

/**
 * Turns a transition state's full action path into v1 DSL ActionSteps,
 * mirroring how `exploreApp` replays the path:
 * - If `state.setup !== 'none'`, `runSetup` handles setup and landing page (no leading `goto`).
 * - If `state.setup === 'none'`, begins with `goto(state.startPath)`.
 * - Then converts each recorded `ExploreAction` into v1 DSL `ActionStep`s.
 */
export function buildTransitionPrefixDsl(
  state: ExploredState,
  explored?: ExploredApp,
): { setup: string; steps: ActionStep[] } {
  const steps: ActionStep[] = [];
  if (state.setup === 'none') {
    steps.push({ op: 'goto', path: state.startPath });
  }

  for (let i = 0; i < state.actions.length; i++) {
    const act = state.actions[i];
    const parentState = findStateForPrefix(explored, state.setup, state.startPath, state.actions.slice(0, i));
    const parentSnap = parentState?.ariaSnapshot;

    switch (act.op) {
      case 'clickButton': {
        const within = resolveDisambiguatingWithin(parentSnap, 'button', act.name, 0);
        steps.push({
          op: 'click',
          role: 'button',
          name: act.name,
          ...(within ? { within } : {}),
        });
        break;
      }
      case 'clickLink': {
        const within = resolveDisambiguatingWithin(parentSnap, 'link', act.name, act.nth);
        if (within) {
          steps.push({ op: 'click', role: 'link', name: act.name, within });
        } else if (act.nth > 0) {
          // Multiple identical links with no disambiguating container: fall back to navigating to the link href
          steps.push({ op: 'goto', path: act.href });
        } else {
          steps.push({ op: 'click', role: 'link', name: act.name });
        }
        break;
      }
      case 'selectOption': {
        const within = resolveDisambiguatingWithin(parentSnap, 'combobox', act.name, 0);
        steps.push({
          op: 'select',
          role: 'combobox',
          name: act.name,
          value: act.value,
          ...(within ? { within } : {}),
        });
        break;
      }
      case 'fillAndSubmit': {
        for (const f of act.fields) {
          if (f.kind === 'select') {
            const within = resolveDisambiguatingWithin(parentSnap, 'combobox', f.name, 0);
            steps.push({
              op: 'select',
              role: 'combobox',
              name: f.name,
              value: f.value,
              ...(within ? { within } : {}),
            });
          } else if (f.kind === 'textarea') {
            const within = resolveDisambiguatingWithin(parentSnap, 'textbox', f.name, 0);
            steps.push({
              op: 'fill',
              role: 'textbox',
              name: f.name,
              value: f.value,
              ...(within ? { within } : {}),
            });
          } else {
            const role = resolveInputFieldRole(f.name, parentSnap, explored);
            const within = resolveDisambiguatingWithin(parentSnap, role, f.name, 0);
            steps.push({
              op: 'fill',
              role,
              name: f.name,
              value: f.value,
              ...(within ? { within } : {}),
            });
          }
        }
        const submitWithin = resolveDisambiguatingWithin(parentSnap, 'button', act.submitName, 0);
        steps.push({
          op: 'click',
          role: 'button',
          name: act.submitName,
          ...(submitWithin ? { within: submitWithin } : {}),
        });
        break;
      }
    }
  }

  return { setup: state.setup, steps };
}

function buildPrefixLocatorExpr(
  role: Role,
  name: string,
  within?: { role: Role; text: string },
): string {
  const base = within
    ? `page.getByRole(${jsString(within.role)}).filter({ hasText: ${jsString(within.text)} }).first()`
    : 'page';
  return `${base}.getByRole(${jsString(role)}, { name: ${jsString(name)}, exact: true })`;
}

/**
 * Compiles v1 DSL ActionSteps into flat Playwright statements suitable for prepending
 * to a free-form test body (passes `gateFreeformBody` and matches `dsl.ts` locators).
 */
export function compilePrefixStepsToPlaywright(steps: readonly ActionStep[]): string {
  const lines: string[] = [];
  for (const step of steps) {
    switch (step.op) {
      case 'goto':
        lines.push(`await page.goto(${jsString(step.path)});`);
        break;
      case 'reload':
        lines.push('await page.reload();');
        break;
      case 'click':
        lines.push(`await ${buildPrefixLocatorExpr(step.role, step.name, step.within)}.click();`);
        break;
      case 'fill':
        lines.push(`await ${buildPrefixLocatorExpr(step.role, step.name, step.within)}.fill(${jsString(step.value)});`);
        break;
      case 'select':
        lines.push(`await ${buildPrefixLocatorExpr(step.role, step.name, step.within)}.selectOption(${jsString(step.value)});`);
        break;
      case 'press':
        if (step.role !== undefined && step.name !== undefined) {
          lines.push(`await ${buildPrefixLocatorExpr(step.role, step.name, step.within)}.press(${jsString(step.key)});`);
        } else {
          lines.push(`await page.keyboard.press(${jsString(step.key)});`);
        }
        break;
    }
  }
  return lines.join('\n');
}

export function hasMatchingDslPrefix(prefix: readonly DslStep[], fullSteps: readonly DslStep[]): boolean {
  if (fullSteps.length < prefix.length) return false;
  return isDeepStrictEqual(fullSteps.slice(0, prefix.length), prefix);
}

export function validatePreservedDslPrefix(
  prefix: readonly DslStep[],
  fullSteps: readonly DslStep[],
): { ok: true } | { ok: false; reason: 'prefix_modified'; message: string } {
  if (!hasMatchingDslPrefix(prefix, fullSteps)) {
    return {
      ok: false,
      reason: 'prefix_modified',
      message: 'Repaired DSL script modified or dropped the generated transition action prefix',
    };
  }
  return { ok: true };
}

export function hasMatchingFreeformPrefix(prefixBody: string, fullBody: string): boolean {
  const normPrefix = normalizeLF(prefixBody).trim();
  if (normPrefix.length === 0) return true;
  const normFull = normalizeLF(fullBody).trim();
  return normFull === normPrefix || normFull.startsWith(`${normPrefix}\n`);
}

export function validatePreservedFreeformPrefix(
  prefixBody: string,
  fullBody: string,
): { ok: true } | { ok: false; reason: 'prefix_modified'; message: string } {
  if (!hasMatchingFreeformPrefix(prefixBody, fullBody)) {
    return {
      ok: false,
      reason: 'prefix_modified',
      message: 'Repaired free-form body modified or dropped the generated transition action prefix',
    };
  }
  return { ok: true };
}

export { ROLE_SET };
