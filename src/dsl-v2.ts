import { z } from 'zod';
import {
  REQUIREMENTS,
  ROLES,
  type AssertionStep,
  type DslScript,
  type DslStep,
  type RequirementId,
  type Role,
} from './dsl.ts';
import { extractObservedTargets, type ExploredApp } from './explore.ts';

export const DEFAULT_TARGET_LIST_BUDGET_BYTES = 1800;

const ROLE_SET = new Set<string>(ROLES);
const RoleSchema = z.enum(ROLES);

const WithinSchema = z.object({
  role: RoleSchema,
  text: z.string().min(1),
});

export type V2Within = z.infer<typeof WithinSchema>;

export type V2DslActionStep =
  | { op: 'goto'; path: string }
  | { op: 'reload' }
  | { op: 'click'; target: string; within?: V2Within }
  | { op: 'fill'; target: string; value: string; within?: V2Within }
  | { op: 'select'; target: string; value: string; within?: V2Within }
  | { op: 'press'; key: string; target?: string; within?: V2Within };

export type V2DslAssertionStep =
  | { op: 'expectVisible'; target: string; text?: string; within?: V2Within }
  | { op: 'expectHidden'; target: string; text?: string; within?: V2Within }
  | { op: 'expectText'; text: string; target?: string; within?: V2Within }
  | { op: 'expectNoText'; text: string; target?: string; within?: V2Within }
  | { op: 'expectUrl'; path: string }
  | { op: 'expectValue'; target: string; value: string; within?: V2Within }
  | { op: 'expectChecked'; target: string; checked: boolean; within?: V2Within }
  | { op: 'expectCount'; role: Role; text?: string; count: number; within?: V2Within }
  | { op: 'expectOrder'; role: Role; texts: string[]; within?: V2Within }
  | { op: 'expectLang'; lang: string };

export type V2DslStep = V2DslActionStep | V2DslAssertionStep;

export interface V2DslScript {
  id: string;
  title: string;
  requirement: RequirementId;
  setup?: string;
  steps: V2DslStep[];
}

/**
 * Builds the closed enum of `"<role>: <name>"` target strings from `extractObservedTargets`,
 * restricted to DSL `ROLES`, deduplicated, and sorted by UTF-16 code unit.
 */
export function buildObservedTargetEnum(explored: ExploredApp): string[] {
  const observed = extractObservedTargets(explored);
  const unique = new Set<string>();
  for (const entry of observed.roleNames) {
    const sep = entry.indexOf('\0');
    if (sep === -1) continue;
    const role = entry.slice(0, sep);
    const name = entry.slice(sep + 1);
    if (!ROLE_SET.has(role) || name.length === 0) continue;
    unique.add(`${role}: ${name}`);
  }
  return [...unique].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function parseTargetString(target: string): { role: Role; name: string } {
  const sep = target.indexOf(': ');
  if (sep <= 0) {
    throw new Error(`Invalid v2 target "${target}": expected "<role>: <name>"`);
  }
  const role = target.slice(0, sep);
  const name = target.slice(sep + 2);
  if (!ROLE_SET.has(role)) {
    throw new Error(`Invalid v2 target role "${role}" in "${target}"`);
  }
  if (name.length === 0) {
    throw new Error(`Invalid v2 target "${target}": empty name`);
  }
  return { role: role as Role, name };
}

/**
 * Deterministically formats the observed target list for prompts, capped by UTF-8 bytes.
 */
export function formatObservedTargetList(
  targets: readonly string[],
  maxBytes = DEFAULT_TARGET_LIST_BUDGET_BYTES,
): string {
  if (targets.length === 0) return '(none)';
  const full = targets.join('\n');
  if (Buffer.byteLength(full, 'utf8') <= maxBytes) {
    return full;
  }

  const kept: string[] = [];
  for (let i = 0; i < targets.length; i++) {
    const remaining = targets.length - (i + 1);
    const marker = `... [${remaining} more targets omitted]`;
    const candidate = [...kept, targets[i], marker].join('\n');
    if (Buffer.byteLength(candidate, 'utf8') <= maxBytes) {
      kept.push(targets[i]);
    } else {
      break;
    }
  }
  const omitted = targets.length - kept.length;
  const marker = `... [${omitted} more targets omitted]`;
  if (kept.length > 0) {
    return `${kept.join('\n')}\n${marker}`;
  }
  let sliced = marker;
  while (Buffer.byteLength(sliced, 'utf8') > maxBytes && sliced.length > 0) {
    sliced = sliced.slice(0, -1);
  }
  return sliced;
}

function buildAssertionStepSchema(targets: readonly string[]) {
  if (targets.length === 0) {
    return z.union([
      z.object({ op: z.literal('expectText'), text: z.string().min(1), within: WithinSchema.optional() }),
      z.object({ op: z.literal('expectNoText'), text: z.string().min(1), within: WithinSchema.optional() }),
      z.object({ op: z.literal('expectUrl'), path: z.string().min(1) }),
      z.object({
        op: z.literal('expectCount'),
        role: RoleSchema,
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
      z.object({ op: z.literal('expectLang'), lang: z.string().min(1) }),
    ]);
  }

  const TargetSchema = z.enum(targets as [string, ...string[]]);
  return z.union([
    z.object({
      op: z.literal('expectVisible'),
      target: TargetSchema,
      text: z.string().min(1).optional(),
      within: WithinSchema.optional(),
    }),
    z.object({
      op: z.literal('expectHidden'),
      target: TargetSchema,
      text: z.string().min(1).optional(),
      within: WithinSchema.optional(),
    }),
    z.object({
      op: z.literal('expectText'),
      text: z.string().min(1),
      target: TargetSchema.optional(),
      within: WithinSchema.optional(),
    }),
    z.object({
      op: z.literal('expectNoText'),
      text: z.string().min(1),
      target: TargetSchema.optional(),
      within: WithinSchema.optional(),
    }),
    z.object({
      op: z.literal('expectUrl'),
      path: z.string().min(1),
    }),
    z.object({
      op: z.literal('expectValue'),
      target: TargetSchema,
      value: z.string(),
      within: WithinSchema.optional(),
    }),
    z.object({
      op: z.literal('expectChecked'),
      target: TargetSchema,
      checked: z.boolean(),
      within: WithinSchema.optional(),
    }),
    z.object({
      op: z.literal('expectCount'),
      role: RoleSchema,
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
}

function buildActionStepSchema(targets: readonly string[]) {
  if (targets.length === 0) {
    return z.union([
      z.object({ op: z.literal('goto'), path: z.string().min(1) }),
      z.object({ op: z.literal('reload') }),
      z.object({ op: z.literal('press'), key: z.string().min(1), within: WithinSchema.optional() }),
    ]);
  }

  const TargetSchema = z.enum(targets as [string, ...string[]]);
  return z.union([
    z.object({ op: z.literal('goto'), path: z.string().min(1) }),
    z.object({ op: z.literal('reload') }),
    z.object({
      op: z.literal('click'),
      target: TargetSchema,
      within: WithinSchema.optional(),
    }),
    z.object({
      op: z.literal('fill'),
      target: TargetSchema,
      value: z.string(),
      within: WithinSchema.optional(),
    }),
    z.object({
      op: z.literal('select'),
      target: TargetSchema,
      value: z.string(),
      within: WithinSchema.optional(),
    }),
    z.object({
      op: z.literal('press'),
      key: z.string().min(1),
      target: TargetSchema.optional(),
      within: WithinSchema.optional(),
    }),
  ]);
}

export function createV2DslStepsSchema(targets: readonly string[]) {
  const stepSchema = z.union([buildActionStepSchema(targets), buildAssertionStepSchema(targets)]);
  return z.object({
    steps: z.array(stepSchema).min(2).max(14),
  });
}

export function getV2DslStepsJsonSchema(targets: readonly string[]): Record<string, unknown> {
  return z.toJSONSchema(createV2DslStepsSchema(targets), { reused: 'inline' }) as Record<string, unknown>;
}

export function createV2DslAssertionsSchema(targets: readonly string[], maxSteps = 6) {
  const cappedMax = Math.max(1, Math.min(6, maxSteps));
  return z.object({
    steps: z.array(buildAssertionStepSchema(targets)).min(1).max(cappedMax),
  });
}

export function getV2DslAssertionsJsonSchema(targets: readonly string[], maxSteps = 6): Record<string, unknown> {
  return z.toJSONSchema(createV2DslAssertionsSchema(targets, maxSteps), { reused: 'inline' }) as Record<string, unknown>;
}

export function v2StepToDsl(step: V2DslStep): DslStep {
  switch (step.op) {
    case 'goto':
      return { op: 'goto', path: step.path };
    case 'reload':
      return { op: 'reload' };
    case 'click': {
      const { role, name } = parseTargetString(step.target);
      return { op: 'click', role, name, ...(step.within ? { within: step.within } : {}) };
    }
    case 'fill': {
      const { role, name } = parseTargetString(step.target);
      return { op: 'fill', role, name, value: step.value, ...(step.within ? { within: step.within } : {}) };
    }
    case 'select': {
      const { role, name } = parseTargetString(step.target);
      return { op: 'select', role, name, value: step.value, ...(step.within ? { within: step.within } : {}) };
    }
    case 'press': {
      const parsed = step.target !== undefined ? parseTargetString(step.target) : undefined;
      return {
        op: 'press',
        key: step.key,
        ...(parsed ? { role: parsed.role, name: parsed.name } : {}),
        ...(step.within ? { within: step.within } : {}),
      };
    }
    case 'expectVisible': {
      const { role, name } = parseTargetString(step.target);
      return {
        op: 'expectVisible',
        role,
        name,
        ...(step.text !== undefined ? { text: step.text } : {}),
        ...(step.within ? { within: step.within } : {}),
      };
    }
    case 'expectHidden': {
      const { role, name } = parseTargetString(step.target);
      return {
        op: 'expectHidden',
        role,
        name,
        ...(step.text !== undefined ? { text: step.text } : {}),
        ...(step.within ? { within: step.within } : {}),
      };
    }
    case 'expectText': {
      const parsed = step.target !== undefined ? parseTargetString(step.target) : undefined;
      return {
        op: 'expectText',
        text: step.text,
        ...(parsed ? { role: parsed.role, name: parsed.name } : {}),
        ...(step.within ? { within: step.within } : {}),
      };
    }
    case 'expectNoText': {
      const parsed = step.target !== undefined ? parseTargetString(step.target) : undefined;
      return {
        op: 'expectNoText',
        text: step.text,
        ...(parsed ? { role: parsed.role, name: parsed.name } : {}),
        ...(step.within ? { within: step.within } : {}),
      };
    }
    case 'expectUrl':
      return { op: 'expectUrl', path: step.path };
    case 'expectValue': {
      const { role, name } = parseTargetString(step.target);
      return {
        op: 'expectValue',
        role,
        name,
        value: step.value,
        ...(step.within ? { within: step.within } : {}),
      };
    }
    case 'expectChecked': {
      const { role, name } = parseTargetString(step.target);
      return {
        op: 'expectChecked',
        role,
        name,
        checked: step.checked,
        ...(step.within ? { within: step.within } : {}),
      };
    }
    case 'expectCount':
      return {
        op: 'expectCount',
        role: step.role,
        ...(step.text !== undefined ? { text: step.text } : {}),
        count: step.count,
        ...(step.within ? { within: step.within } : {}),
      };
    case 'expectOrder':
      return {
        op: 'expectOrder',
        role: step.role,
        texts: [...step.texts],
        ...(step.within ? { within: step.within } : {}),
      };
    case 'expectLang':
      return { op: 'expectLang', lang: step.lang };
  }
}

export function v2StepsToDsl(steps: readonly V2DslStep[]): DslStep[] {
  return steps.map((s) => v2StepToDsl(s));
}

export function v2AssertionsToDsl(steps: readonly V2DslAssertionStep[]): AssertionStep[] {
  return steps.map((s) => v2StepToDsl(s) as AssertionStep);
}

export function v2ScriptToDsl(script: V2DslScript): DslScript {
  return {
    id: script.id,
    title: script.title,
    requirement: script.requirement,
    ...(script.setup !== undefined ? { setup: script.setup } : {}),
    steps: v2StepsToDsl(script.steps),
  };
}

export { REQUIREMENTS };
