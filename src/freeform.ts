import * as acorn from 'acorn';
import {
  isDestructiveName,
  isSafeRelativePath,
  jsString,
  type AppConfig,
} from './dsl.ts';

// Allow-lists chosen up front from Playwright documentation (Locator, Page, Keyboard, Web-first assertions).
export const LOCATOR_GETTERS = new Set([
  'locator',
  'getByRole',
  'getByText',
  'getByLabel',
  'getByPlaceholder',
  'getByAltText',
  'getByTitle',
  'getByTestId',
  'filter',
  'first',
  'last',
  'nth',
  'and',
  'or',
]);

export const PAGE_ASYNC_ACTIONS = new Set([
  'goto',
  'reload',
  'goBack',
  'goForward',
  'waitForLoadState',
  'waitForURL',
  'waitForSelector',
  'waitForTimeout',
]);

export const KEYBOARD_ASYNC_ACTIONS = new Set(['press', 'type']);

export const LOCATOR_ASYNC_ACTIONS = new Set([
  'click',
  'dblclick',
  'fill',
  'clear',
  'type',
  'press',
  'pressSequentially',
  'selectOption',
  'check',
  'uncheck',
  'setChecked',
  'hover',
  'focus',
  'blur',
  'tap',
  'scrollIntoViewIfNeeded',
  'waitFor',
]);

// focus, check and typing count too: each can trigger the control, directly or through a later Enter.
export const DESTRUCTIVE_CHECK_ACTIONS = new Set([
  'click',
  'dblclick',
  'tap',
  'press',
  'focus',
  'check',
  'uncheck',
  'setChecked',
  'type',
  'pressSequentially',
]);

export const PAGE_ASYNC_READS = new Set(['title']);
export const PAGE_SYNC_READS = new Set(['url']);

export const LOCATOR_ASYNC_READS = new Set([
  'textContent',
  'innerText',
  'allTextContents',
  'allInnerTexts',
  'inputValue',
  'getAttribute',
  'count',
  'isVisible',
  'isHidden',
  'isEnabled',
  'isDisabled',
  'isChecked',
  'isEditable',
]);

export const WEB_FIRST_ASSERTIONS = new Set([
  'toBeAttached',
  'toBeChecked',
  'toBeDisabled',
  'toBeEditable',
  'toBeEmpty',
  'toBeEnabled',
  'toBeFocused',
  'toBeHidden',
  'toBeInViewport',
  'toBeVisible',
  'toContainText',
  'toHaveAccessibleDescription',
  'toHaveAccessibleName',
  'toHaveAttribute',
  'toHaveClass',
  'toHaveCount',
  'toHaveCSS',
  'toHaveId',
  'toHaveJSProperty',
  'toHaveRole',
  'toHaveText',
  'toHaveTitle',
  'toHaveURL',
  'toHaveValue',
  'toHaveValues',
]);

const RESERVED_CONST_NAMES = new Set([
  'page',
  'expect',
  'arguments',
  'eval',
  'this',
  '__catchrate_body__',
  'runSetup',
  'test',
  'constructor',
  '__proto__',
  'prototype',
]);

const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export type FreeformRejectReason =
  | 'syntax_error'
  | 'no_assertion_after_last_action'
  | 'gate_program_shape'
  | 'gate_disallowed_statement'
  | 'gate_disallowed_expression'
  | 'gate_disallowed_root'
  | 'gate_disallowed_member'
  | 'gate_computed_access'
  | 'gate_optional_chain'
  | 'gate_unicode_escape'
  | 'gate_invalid_goto'
  | 'gate_await_required'
  | 'gate_destructive_target'
  | 'gate_invalid_const';

export interface FreeformActionTarget {
  kind: 'role' | 'text' | 'label';
  role?: string;
  name: string;
}

export type FreeformGateResult =
  | {
      ok: true;
      body: string;
      assertionCount: number;
      assertionSignature: string;
      startsWithGoto: boolean;
      actionTargets: FreeformActionTarget[];
    }
  | {
      ok: false;
      reason: FreeformRejectReason;
      message: string;
    };

class GateFailure extends Error {
  readonly reason: FreeformRejectReason;
  constructor(reason: FreeformRejectReason, message: string) {
    super(message);
    this.reason = reason;
  }
}

interface ConstInfo {
  kind: 'locator' | 'value';
  texts: string[];
  names: Array<{ literal: string; exact: boolean; kind: 'role' | 'text' | 'label'; role?: string }>;
}

interface ExprAnalysis {
  kind: 'page' | 'locator' | 'value' | 'async_action' | 'async_read' | 'async_assert';
  /** Every literal that takes part in selecting the element, for the destructive check. */
  texts?: string[];
  names: Array<{ literal: string; exact: boolean; kind: 'role' | 'text' | 'label'; role?: string }>;
  isGoto?: boolean;
}

export function extractCodeBlock(raw: string): string {
  const normalized = raw.replaceAll('\r\n', '\n').replaceAll('\r', '\n').trim();
  const match = /```(?:[a-zA-Z0-9_-]*)\n([\s\S]*?)```/.exec(normalized);
  if (match) {
    return match[1].trim();
  }
  return normalized;
}

function checkNoUnicodeEscape(source: string, node: { start: number; end: number }): void {
  const raw = source.slice(node.start, node.end);
  if (raw.includes('\\')) {
    throw new GateFailure('gate_unicode_escape', `Unicode-escaped identifier is not allowed: ${raw}`);
  }
}

function extractStaticString(node: acorn.AnyNode): string | null {
  if (node.type === 'Literal' && typeof node.value === 'string') {
    return node.value;
  }
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0 && node.quasis.length === 1) {
    return node.quasis[0].value.cooked ?? node.quasis[0].value.raw;
  }
  return null;
}

function extractTargetNameArg(node: acorn.AnyNode): { literal: string; exact: boolean } | null {
  const str = extractStaticString(node);
  if (str !== null) {
    return { literal: str, exact: true };
  }
  if (node.type === 'Literal' && 'regex' in node && node.regex) {
    return { literal: node.regex.pattern, exact: false };
  }
  return null;
}

function extractRoleOptionName(arg: acorn.AnyNode | undefined): { literal: string; exact: boolean } | null {
  if (!arg || arg.type !== 'ObjectExpression') return null;
  for (const prop of arg.properties) {
    if (prop.type !== 'Property' || prop.computed) continue;
    const keyName =
      prop.key.type === 'Identifier'
        ? prop.key.name
        : prop.key.type === 'Literal' && typeof prop.key.value === 'string'
          ? prop.key.value
          : null;
    if (keyName === 'name') {
      return extractTargetNameArg(prop.value);
    }
  }
  return null;
}

function validateSafeGotoLiteral(arg: acorn.AnyNode | undefined): void {
  if (!arg) {
    throw new GateFailure('gate_invalid_goto', 'page.goto() requires a relative path string literal');
  }
  const str = extractStaticString(arg);
  if (str === null) {
    throw new GateFailure('gate_invalid_goto', 'page.goto() path must be a string literal');
  }
  if (str.includes('\\') || !isSafeRelativePath(str)) {
    throw new GateFailure('gate_invalid_goto', `Disallowed page.goto() path "${str}"`);
  }
}

/**
 * AST security gate for free-form Playwright test bodies.
 *
 * Note on destructive-target exemptions:
 * Unlike the DSL compiler, free-form code can alias locators across statements and navigate dynamically,
 * so static per-path tracking is not possible here. A destructive literal anywhere in the locator that is
 * clicked, pressed, focused, checked or typed into is allowed only if that exact name is exempt anywhere in app.json.
 * Known gap: a control reached by position only (nth, Tab then Enter) carries no name to check.
 */
export function gateFreeformBody(app: AppConfig, rawBody: string): FreeformGateResult {
  const body = rawBody.replaceAll('\r\n', '\n').replaceAll('\r', '\n').trim();

  if (body.includes('\u2028') || body.includes('\u2029') || body.includes('\0')) {
    return {
      ok: false,
      reason: 'gate_disallowed_statement',
      message: 'Body contains forbidden control or Unicode line separator characters',
    };
  }

  const prefix = 'async function __catchrate_body__(page, expect) {\n';
  const suffix = '\n}\n';
  const source = `${prefix}${body}${suffix}`;

  let program: acorn.Program;
  try {
    program = acorn.parse(source, {
      ecmaVersion: 2024,
      sourceType: 'module',
      allowHashBang: false,
    });
  } catch (err) {
    return {
      ok: false,
      reason: 'syntax_error',
      message: err instanceof Error ? err.message : String(err),
    };
  }

  // Program shape check defeats wrapper breakout (`}; evil(); async () => {`)
  if (program.body.length !== 1) {
    return {
      ok: false,
      reason: 'gate_program_shape',
      message: `Expected single wrapper function, found ${program.body.length} top-level nodes`,
    };
  }
  const fnNode = program.body[0];
  if (
    fnNode.type !== 'FunctionDeclaration' ||
    !fnNode.async ||
    fnNode.generator ||
    fnNode.id?.name !== '__catchrate_body__' ||
    fnNode.params.length !== 2 ||
    fnNode.params[0].type !== 'Identifier' ||
    fnNode.params[0].name !== 'page' ||
    fnNode.params[1].type !== 'Identifier' ||
    fnNode.params[1].name !== 'expect' ||
    fnNode.body.type !== 'BlockStatement'
  ) {
    return {
      ok: false,
      reason: 'gate_program_shape',
      message: 'Wrapper function shape was altered',
    };
  }

  const declaredConsts = new Map<string, ConstInfo>();
  const actionTargets: FreeformActionTarget[] = [];
  const assertionSnippets: string[] = [];

  function checkArgument(node: acorn.AnyNode): void {
    switch (node.type) {
      case 'Literal':
        // string, number, boolean, null, or regex literal
        return;
      case 'TemplateLiteral':
        if (node.expressions.length > 0) {
          throw new GateFailure('gate_disallowed_expression', 'Template literal expressions are not allowed');
        }
        return;
      case 'UnaryExpression':
        if (node.operator === '-' && node.argument.type === 'Literal' && typeof node.argument.value === 'number') {
          return;
        }
        throw new GateFailure('gate_disallowed_expression', `Disallowed unary expression "${node.operator}"`);
      case 'Identifier':
        checkNoUnicodeEscape(source, node);
        if (node.name === 'undefined') return;
        if (declaredConsts.has(node.name)) return;
        throw new GateFailure('gate_disallowed_root', `Undeclared identifier "${node.name}" in argument`);
      case 'ArrayExpression':
        for (const elem of node.elements) {
          if (!elem || elem.type === 'SpreadElement') {
            throw new GateFailure('gate_disallowed_expression', 'Spread or sparse arrays are not allowed');
          }
          checkArgument(elem);
        }
        return;
      case 'ObjectExpression':
        for (const prop of node.properties) {
          if (prop.type !== 'Property' || prop.kind !== 'init' || prop.method || prop.computed) {
            throw new GateFailure('gate_disallowed_expression', 'Only plain object properties are allowed');
          }
          let keyName: string;
          if (prop.key.type === 'Identifier') {
            checkNoUnicodeEscape(source, prop.key);
            keyName = prop.key.name;
          } else if (prop.key.type === 'Literal' && typeof prop.key.value === 'string') {
            keyName = prop.key.value;
          } else {
            throw new GateFailure('gate_disallowed_expression', 'Object key must be an identifier or string literal');
          }
          if (FORBIDDEN_OBJECT_KEYS.has(keyName)) {
            throw new GateFailure('gate_disallowed_member', `Forbidden object key "${keyName}"`);
          }
          // Allow locator expressions inside filter options like { has: page.getByText(...) }
          if (keyName === 'has' || keyName === 'hasNot') {
            const valInfo = analyzeExpression(prop.value, false);
            if (valInfo.kind !== 'locator') {
              throw new GateFailure('gate_disallowed_expression', `Option "${keyName}" must be a Locator expression`);
            }
          } else {
            checkArgument(prop.value);
          }
        }
        return;
      default:
        throw new GateFailure('gate_disallowed_expression', `Disallowed argument expression: ${node.type}`);
    }
  }

  function checkDestructiveTargets(texts: readonly string[]): void {
    const exempt = new Set(app.destructiveExempt.map((ex) => ex.name));
    for (const text of texts) {
      if (exempt.has(text)) continue;
      // A quoted exempt name inside a selector, like button:has-text("Delete"), is exempt as well.
      const rest = text.replace(/"([^"]*)"|'([^']*)'/g, (m, a, b) => (exempt.has(a ?? b) ? '' : m));
      if (isDestructiveName(rest)) {
        throw new GateFailure('gate_destructive_target', `Destructive target "${text}" is not exempt in app.json`);
      }
    }
  }

  /** Literals inside locator arguments, following consts and nested locators. Runs after the arguments were validated. */
  function literalsIn(node: acorn.AnyNode): string[] {
    const str = extractStaticString(node);
    if (str !== null) return [str];
    switch (node.type) {
      case 'Literal':
        return 'regex' in node && node.regex ? [node.regex.pattern] : [];
      case 'Identifier':
        return declaredConsts.get(node.name)?.texts ?? [];
      case 'ObjectExpression':
        return node.properties.flatMap((p) => (p.type === 'Property' ? literalsIn(p.value) : []));
      case 'ArrayExpression':
        return node.elements.flatMap((e) => (e ? literalsIn(e) : []));
      case 'CallExpression':
        return [...(node.callee.type === 'MemberExpression' ? literalsIn(node.callee.object) : []), ...node.arguments.flatMap(literalsIn)];
      default:
        return [];
    }
  }

  function analyzeMemberProp(member: acorn.MemberExpression): string {
    if (member.optional) {
      throw new GateFailure('gate_optional_chain', 'Optional chaining is not allowed');
    }
    if (member.computed) {
      throw new GateFailure('gate_computed_access', 'Computed member access is not allowed');
    }
    if (member.property.type !== 'Identifier') {
      throw new GateFailure('gate_disallowed_member', `Expected identifier property, got ${member.property.type}`);
    }
    checkNoUnicodeEscape(source, member.property);
    return member.property.name;
  }

  function analyzeCall(node: acorn.CallExpression, isDirectlyAwaited: boolean): ExprAnalysis {
    if (node.optional) {
      throw new GateFailure('gate_optional_chain', 'Optional chaining in call is not allowed');
    }
    const callee = node.callee;
    if (callee.type === 'ChainExpression') {
      throw new GateFailure('gate_optional_chain', 'Optional chaining is not allowed');
    }
    if (callee.type !== 'MemberExpression') {
      throw new GateFailure('gate_disallowed_expression', `Direct function calls are not allowed (${callee.type})`);
    }

    const propName = analyzeMemberProp(callee);

    // Check expect(...) or expect(...).not.<matcher>(...)
    const obj = callee.object;
    const isExpectDirect =
      obj.type === 'CallExpression' &&
      obj.callee.type === 'Identifier' &&
      obj.callee.name === 'expect';
    const isExpectNot =
      obj.type === 'MemberExpression' &&
      !obj.computed &&
      !obj.optional &&
      obj.property.type === 'Identifier' &&
      obj.property.name === 'not' &&
      obj.object.type === 'CallExpression' &&
      obj.object.callee.type === 'Identifier' &&
      obj.object.callee.name === 'expect';

    if (isExpectDirect || isExpectNot) {
      const expectCall = isExpectDirect
        ? (obj as acorn.CallExpression)
        : ((obj as acorn.MemberExpression).object as acorn.CallExpression);
      if (isExpectNot) {
        checkNoUnicodeEscape(source, (obj as acorn.MemberExpression).property);
      }
      checkNoUnicodeEscape(source, expectCall.callee);
      if (!WEB_FIRST_ASSERTIONS.has(propName)) {
        throw new GateFailure('gate_disallowed_member', `Disallowed assertion matcher "${propName}"`);
      }
      if (!isDirectlyAwaited) {
        throw new GateFailure('gate_await_required', `Assertion ".${propName}()" must be awaited`);
      }
      if (expectCall.arguments.length !== 1 || expectCall.arguments[0].type === 'SpreadElement') {
        throw new GateFailure('gate_disallowed_expression', 'expect() requires exactly one target argument');
      }
      const targetInfo = analyzeExpression(expectCall.arguments[0], false);
      if (targetInfo.kind !== 'page' && targetInfo.kind !== 'locator' && targetInfo.kind !== 'value') {
        throw new GateFailure('gate_disallowed_expression', 'Invalid expect() target');
      }
      for (const arg of node.arguments) {
        if (arg.type === 'SpreadElement') {
          throw new GateFailure('gate_disallowed_expression', 'Spread arguments are not allowed');
        }
        checkArgument(arg);
      }
      return { kind: 'async_assert', names: [] };
    }

    // Check page.keyboard.press / page.keyboard.type
    if (
      obj.type === 'MemberExpression' &&
      !obj.computed &&
      !obj.optional &&
      obj.object.type === 'Identifier' &&
      obj.object.name === 'page' &&
      obj.property.type === 'Identifier' &&
      obj.property.name === 'keyboard'
    ) {
      checkNoUnicodeEscape(source, obj.object);
      checkNoUnicodeEscape(source, obj.property);
      if (!KEYBOARD_ASYNC_ACTIONS.has(propName)) {
        throw new GateFailure('gate_disallowed_member', `Disallowed keyboard method "${propName}"`);
      }
      if (!isDirectlyAwaited) {
        throw new GateFailure('gate_await_required', `Keyboard action ".${propName}()" must be awaited`);
      }
      for (const arg of node.arguments) {
        if (arg.type === 'SpreadElement') {
          throw new GateFailure('gate_disallowed_expression', 'Spread arguments are not allowed');
        }
        checkArgument(arg);
      }
      return { kind: 'async_action', names: [] };
    }

    // Evaluate receiver
    const receiver = analyzeExpression(obj, false);

    // Validate arguments (special-case goto first)
    if (receiver.kind === 'page' && propName === 'goto') {
      if (!isDirectlyAwaited) {
        throw new GateFailure('gate_await_required', 'page.goto() must be awaited');
      }
      if (node.arguments.length < 1 || node.arguments[0].type === 'SpreadElement') {
        throw new GateFailure('gate_invalid_goto', 'page.goto() requires a string literal path');
      }
      validateSafeGotoLiteral(node.arguments[0]);
      for (let i = 1; i < node.arguments.length; i++) {
        const arg = node.arguments[i];
        if (arg.type === 'SpreadElement') {
          throw new GateFailure('gate_disallowed_expression', 'Spread arguments are not allowed');
        }
        checkArgument(arg);
      }
      return { kind: 'async_action', names: [], isGoto: true };
    }

    for (const arg of node.arguments) {
      if (arg.type === 'SpreadElement') {
        throw new GateFailure('gate_disallowed_expression', 'Spread arguments are not allowed');
      }
      checkArgument(arg);
    }

    if (receiver.kind === 'page') {
      if (LOCATOR_GETTERS.has(propName)) {
        const names = collectTargetNames(propName, node.arguments);
        return { kind: 'locator', names, texts: node.arguments.flatMap(literalsIn) };
      }
      if (PAGE_ASYNC_ACTIONS.has(propName)) {
        if (!isDirectlyAwaited) {
          throw new GateFailure('gate_await_required', `page.${propName}() must be awaited`);
        }
        return { kind: 'async_action', names: [] };
      }
      if (PAGE_ASYNC_READS.has(propName)) {
        if (!isDirectlyAwaited) {
          throw new GateFailure('gate_await_required', `page.${propName}() must be awaited`);
        }
        return { kind: 'async_read', names: [] };
      }
      if (PAGE_SYNC_READS.has(propName)) {
        return { kind: 'value', names: [] };
      }
      throw new GateFailure('gate_disallowed_member', `Disallowed member on page: "${propName}"`);
    }

    if (receiver.kind === 'locator') {
      if (LOCATOR_GETTERS.has(propName)) {
        const added = collectTargetNames(propName, node.arguments);
        return {
          kind: 'locator',
          names: [...receiver.names, ...added],
          texts: [...(receiver.texts ?? []), ...node.arguments.flatMap(literalsIn)],
        };
      }
      if (LOCATOR_ASYNC_ACTIONS.has(propName)) {
        if (!isDirectlyAwaited) {
          throw new GateFailure('gate_await_required', `Locator action ".${propName}()" must be awaited`);
        }
        if (DESTRUCTIVE_CHECK_ACTIONS.has(propName)) {
          checkDestructiveTargets(receiver.texts ?? []);
        }
        for (const n of receiver.names) {
          if (n.exact) {
            actionTargets.push({ kind: n.kind, role: n.role, name: n.literal });
          }
        }
        return { kind: 'async_action', names: [] };
      }
      if (LOCATOR_ASYNC_READS.has(propName)) {
        if (!isDirectlyAwaited) {
          throw new GateFailure('gate_await_required', `Locator read ".${propName}()" must be awaited`);
        }
        return { kind: 'async_read', names: [] };
      }
      throw new GateFailure('gate_disallowed_member', `Disallowed member on locator: "${propName}"`);
    }

    throw new GateFailure('gate_disallowed_member', `Cannot call ".${propName}()" on ${receiver.kind}`);
  }

  function collectTargetNames(
    method: string,
    args: Array<acorn.Expression | acorn.SpreadElement>,
  ): Array<{ literal: string; exact: boolean; kind: 'role' | 'text' | 'label'; role?: string }> {
    const out: Array<{ literal: string; exact: boolean; kind: 'role' | 'text' | 'label'; role?: string }> = [];
    if (method === 'getByRole') {
      const roleStr = args[0] && args[0].type !== 'SpreadElement' ? extractStaticString(args[0]) : null;
      const optArg = args[1] && args[1].type !== 'SpreadElement' ? args[1] : undefined;
      const nameInfo = extractRoleOptionName(optArg);
      if (nameInfo) {
        out.push({ ...nameInfo, kind: 'role', role: roleStr ?? undefined });
      }
    } else if (method === 'getByText') {
      const arg0 = args[0] && args[0].type !== 'SpreadElement' ? args[0] : undefined;
      const nameInfo = arg0 ? extractTargetNameArg(arg0) : null;
      if (nameInfo) {
        out.push({ ...nameInfo, kind: 'text' });
      }
    } else if (method === 'getByLabel') {
      const arg0 = args[0] && args[0].type !== 'SpreadElement' ? args[0] : undefined;
      const nameInfo = arg0 ? extractTargetNameArg(arg0) : null;
      if (nameInfo) {
        out.push({ ...nameInfo, kind: 'label' });
      }
    }
    return out;
  }

  function analyzeExpression(node: acorn.AnyNode, isDirectlyAwaited: boolean): ExprAnalysis {
    switch (node.type) {
      case 'Identifier': {
        checkNoUnicodeEscape(source, node);
        if (node.name === 'page') {
          return { kind: 'page', names: [] };
        }
        const constInfo = declaredConsts.get(node.name);
        if (constInfo) {
          return { kind: constInfo.kind, names: constInfo.names, texts: constInfo.texts };
        }
        throw new GateFailure('gate_disallowed_root', `Disallowed identifier root "${node.name}"`);
      }
      case 'CallExpression':
        return analyzeCall(node, isDirectlyAwaited);
      case 'AwaitExpression': {
        if (isDirectlyAwaited) {
          throw new GateFailure('gate_disallowed_expression', 'Nested await is not allowed');
        }
        const inner = analyzeExpression(node.argument, true);
        if (inner.kind !== 'async_action' && inner.kind !== 'async_read' && inner.kind !== 'async_assert') {
          throw new GateFailure('gate_disallowed_expression', 'await must wrap an allowed async call');
        }
        return inner;
      }
      case 'Literal':
        return { kind: 'value', names: [] };
      case 'TemplateLiteral':
        if (node.expressions.length > 0) {
          throw new GateFailure('gate_disallowed_expression', 'Template literal expressions are not allowed');
        }
        return { kind: 'value', names: [] };
      case 'ChainExpression':
        throw new GateFailure('gate_optional_chain', 'Optional chaining is not allowed');
      case 'MemberExpression':
        // Bare property reads (like page.constructor or page.request) are disallowed outside allowed call chains.
        if (node.optional) {
          throw new GateFailure('gate_optional_chain', 'Optional chaining is not allowed');
        }
        if (node.computed) {
          throw new GateFailure('gate_computed_access', 'Computed member access is not allowed');
        }
        throw new GateFailure('gate_disallowed_member', 'Bare property access is not allowed');
      case 'TaggedTemplateExpression':
        throw new GateFailure('gate_disallowed_expression', 'Tagged templates are not allowed');
      case 'ImportExpression':
        throw new GateFailure('gate_disallowed_expression', 'Dynamic import() is not allowed');
      case 'NewExpression':
        throw new GateFailure('gate_disallowed_expression', 'new expressions are not allowed');
      case 'ThisExpression':
        throw new GateFailure('gate_disallowed_root', 'this is not allowed');
      case 'SequenceExpression':
        throw new GateFailure('gate_disallowed_expression', 'Sequence expressions are not allowed');
      case 'AssignmentExpression':
        throw new GateFailure('gate_disallowed_expression', 'Assignment expressions are not allowed');
      case 'ArrowFunctionExpression':
      case 'FunctionExpression':
        throw new GateFailure('gate_disallowed_expression', 'Functions are not allowed');
      default:
        throw new GateFailure('gate_disallowed_expression', `Disallowed expression type: ${node.type}`);
    }
  }

  let lastActionIdx = -1;
  let lastAssertIdx = -1;
  let startsWithGoto = false;
  let firstStatementChecked = false;

  try {
    const stmts = fnNode.body.body;
    for (let i = 0; i < stmts.length; i++) {
      const stmt = stmts[i];
      if (stmt.type === 'VariableDeclaration') {
        if (stmt.kind !== 'const' || stmt.declarations.length !== 1) {
          throw new GateFailure('gate_invalid_const', 'Only single-assignment const declarations are allowed');
        }
        const decl = stmt.declarations[0];
        if (decl.id.type !== 'Identifier') {
          throw new GateFailure('gate_invalid_const', 'Destructuring declarations are not allowed');
        }
        checkNoUnicodeEscape(source, decl.id);
        const varName = decl.id.name;
        if (RESERVED_CONST_NAMES.has(varName) || declaredConsts.has(varName)) {
          throw new GateFailure('gate_invalid_const', `Disallowed or duplicate const name "${varName}"`);
        }
        if (!decl.init) {
          throw new GateFailure('gate_invalid_const', 'const declaration requires an initializer');
        }
        const initInfo = analyzeExpression(decl.init, false);
        if (initInfo.kind === 'locator') {
          declaredConsts.set(varName, { kind: 'locator', names: initInfo.names, texts: initInfo.texts ?? [] });
        } else if (initInfo.kind === 'value' || initInfo.kind === 'async_read') {
          declaredConsts.set(varName, { kind: 'value', names: [], texts: literalsIn(decl.init) });
        } else if (initInfo.kind === 'async_action') {
          declaredConsts.set(varName, { kind: 'value', names: [], texts: [] });
          lastActionIdx = i;
        } else {
          throw new GateFailure('gate_invalid_const', `Cannot assign ${initInfo.kind} to const "${varName}"`);
        }
        if (!firstStatementChecked) {
          firstStatementChecked = true;
          startsWithGoto = false;
        }
      } else if (stmt.type === 'ExpressionStatement') {
        if (stmt.expression.type !== 'AwaitExpression') {
          if (stmt.expression.type === 'AssignmentExpression') {
            throw new GateFailure('gate_disallowed_expression', 'Assignment expressions are not allowed');
          }
          if (stmt.expression.type === 'CallExpression') {
            // Run call analyzer with isDirectlyAwaited=false so disallowed members/roots are caught first, else await_required
            analyzeCall(stmt.expression, false);
          }
          throw new GateFailure('gate_await_required', 'Top-level expression statements must be awaited');
        }
        const info = analyzeExpression(stmt.expression, false);
        if (!firstStatementChecked) {
          firstStatementChecked = true;
          startsWithGoto = Boolean(info.isGoto);
        }
        if (info.kind === 'async_action') {
          lastActionIdx = i;
        } else if (info.kind === 'async_assert') {
          lastAssertIdx = i;
          const snippet = source.slice(stmt.start, stmt.end).replace(/\s+/g, ' ').trim();
          assertionSnippets.push(snippet);
        }
      } else {
        throw new GateFailure('gate_disallowed_statement', `Disallowed statement type: ${stmt.type}`);
      }
    }
  } catch (err) {
    if (err instanceof GateFailure) {
      return { ok: false, reason: err.reason, message: err.message };
    }
    throw err;
  }

  if (lastAssertIdx === -1 || lastAssertIdx < lastActionIdx) {
    return {
      ok: false,
      reason: 'no_assertion_after_last_action',
      message: 'Free-form test must include at least one awaited expect after its last action',
    };
  }

  return {
    ok: true,
    body,
    assertionCount: assertionSnippets.length,
    assertionSignature: JSON.stringify(assertionSnippets),
    startsWithGoto,
    actionTargets,
  };
}

export function countFreeformAssertions(rawBody: string): number {
  const dummyApp: AppConfig = {
    id: '_count',
    startPaths: ['/'],
    setups: {},
    destructiveExempt: [],
  };
  // Use a permissive dummy app for counting assertions on already-gated code; parse via gateFreeformBody
  const res = gateFreeformBody(dummyApp, rawBody);
  return res.ok ? res.assertionCount : 0;
}

export interface FreeformCaseInput {
  index: number;
  title: string;
  requirement: string;
  setup: string;
  rawOutput: string;
}

export function wrapFreeformTestBlock(
  app: AppConfig,
  input: {
    index: number;
    title: string;
    requirement: string;
    setup: string;
    body: string;
    startsWithGoto: boolean;
  },
): string {
  const testTitle = `T${String(input.index + 1).padStart(2, '0')} [${input.requirement}]`;
  const lines: string[] = [];
  lines.push(
    `test(${jsString(testTitle)}, { annotation: { type: 'title', description: ${jsString(input.title)} } }, async ({ page }) => {`,
  );
  const setupName = input.setup || 'none';
  if (setupName === 'none' && !input.startsWithGoto) {
    lines.push(`  await page.goto(${jsString(app.startPaths[0])});`);
  }
  if (setupName !== 'none') {
    lines.push(`  await runSetup(page, ${jsString(app.id)}, ${jsString(setupName)});`);
  }
  for (const line of input.body.split('\n')) {
    lines.push(line.length > 0 ? `  ${line}` : '');
  }
  lines.push('});');
  return lines.join('\n');
}

export function compileFreeformCasesToSpec(
  app: AppConfig,
  cases: FreeformCaseInput[],
  fixtureImportPath: string,
): {
  code: string;
  compiledCount: number;
  rejected: Array<{ index: number; reason: FreeformRejectReason; message: string }>;
  rejectedByReason: Record<string, number>;
  actionTargets: FreeformActionTarget[];
  compiledBodies: Map<number, { body: string; assertionCount: number; assertionSignature: string; startsWithGoto: boolean }>;
} {
  const blocks: string[] = [];
  const rejected: Array<{ index: number; reason: FreeformRejectReason; message: string }> = [];
  const rejectedByReason: Record<string, number> = {};
  const actionTargets: FreeformActionTarget[] = [];
  const compiledBodies = new Map<
    number,
    { body: string; assertionCount: number; assertionSignature: string; startsWithGoto: boolean }
  >();

  for (const c of cases) {
    const setupName = c.setup || 'none';
    if (setupName !== 'none' && !(setupName in app.setups)) {
      rejected.push({
        index: c.index,
        reason: 'gate_disallowed_root',
        message: `Unknown setup "${setupName}" for app "${app.id}"`,
      });
      rejectedByReason.unknown_setup = (rejectedByReason.unknown_setup ?? 0) + 1;
      continue;
    }

    const extracted = extractCodeBlock(c.rawOutput);
    const gated = gateFreeformBody(app, extracted);
    if (!gated.ok) {
      rejected.push({ index: c.index, reason: gated.reason, message: gated.message });
      rejectedByReason[gated.reason] = (rejectedByReason[gated.reason] ?? 0) + 1;
      continue;
    }

    actionTargets.push(...gated.actionTargets);
    compiledBodies.set(c.index, {
      body: gated.body,
      assertionCount: gated.assertionCount,
      assertionSignature: gated.assertionSignature,
      startsWithGoto: gated.startsWithGoto,
    });
    blocks.push(
      wrapFreeformTestBlock(app, {
        index: c.index,
        title: c.title,
        requirement: c.requirement,
        setup: setupName,
        body: gated.body,
        startsWithGoto: gated.startsWithGoto,
      }),
    );
  }

  const header = [
    "import { expect } from '@playwright/test';",
    `import { test, runSetup } from '${fixtureImportPath}';`,
    '',
  ].join('\n');
  const code = blocks.length > 0 ? `${header}${blocks.join('\n\n')}\n` : header;
  return { code, compiledCount: blocks.length, rejected, rejectedByReason, actionTargets, compiledBodies };
}
