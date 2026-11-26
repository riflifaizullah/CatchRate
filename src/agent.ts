import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  AppConfigSchema,
  compileScriptsToSpec,
  countDslAssertions,
  dslAssertionSignature,
  DslStepsOnlySchema,
  getDslStepsJsonSchema,
  REQUIREMENTS,
  validateAndCompileScript,
  type ActionStep,
  type AppConfig,
  type DslStep,
  type RequirementId,
} from './dsl.ts';
import {
  buildObservedTargetEnum,
  createV2DslAssertionsSchema,
  createV2DslStepsSchema,
  formatObservedTargetList,
  getV2DslAssertionsJsonSchema,
  getV2DslStepsJsonSchema,
  v2StepsToDsl,
  type V2DslStep,
} from './dsl-v2.ts';
import {
  buildCompactStateIndex,
  DEFAULT_SNAPSHOT_BUDGET_BYTES,
  extractObservedTargets,
  trimAriaSnapshot,
  type ExploredApp,
} from './explore.ts';
import {
  compileFreeformCasesToSpec,
  extractCodeBlock,
  gateFreeformBody,
  wrapFreeformTestBlock,
  type FreeformActionTarget,
} from './freeform.ts';
import { wrapPageData } from './guard.ts';
import {
  chatCompletion,
  resolveModelMeta,
  type ChatCompletionResult,
  type ChatMessage,
  type ModelMeta,
} from './llm.ts';
import { runPlaywrightDiagnostic } from './matrix.ts';
import type { SuiteManifest, SuitePerAppManifest } from './metrics.ts';
import type { RepairDiagRow } from './reporter.ts';
import { startApp } from './serve.ts';
import {
  buildCompactTransitionIndex,
  buildTransitionPrefixDsl,
  compilePrefixStepsToPlaywright,
  deriveTransitions,
  validatePreservedDslPrefix,
  validatePreservedFreeformPrefix,
  type Transition,
} from './transitions.ts';

export const MAX_PLAN_CASES = 10;
export const MAX_REPAIR_ATTEMPTS = 3;

export interface PlannedCase {
  id: string;
  title: string;
  requirement: RequirementId;
  setup: string;
  states: string[];
  transition?: string;
  goal: string;
}

export interface AppPlanFile {
  app: string;
  planFailures: number;
  cases: PlannedCase[];
}

export interface StoredCaseRecord {
  index: number;
  id: string;
  title: string;
  requirement: RequirementId;
  setup: string;
  states: string[];
  transition?: string;
  goal: string;
  compiled: boolean;
  rejectReason: string | null;
  rejectMessage: string | null;
  rawOutput: string;
  steps?: DslStep[] | null;
  prefixSteps?: ActionStep[];
  modelSteps?: DslStep[] | null;
  body?: string | null;
  prefixBody?: string;
  modelBody?: string | null;
  startsWithGoto?: boolean;
  assertionCount?: number;
  assertionSignature?: string;
}

export interface LlmTotals {
  calls: number;
  promptTokens: number;
  outputTokens: number;
  wallMs: number;
}

export function modelShortTag(model: string): string {
  const colon = model.indexOf(':');
  const raw = colon !== -1 ? model.slice(colon + 1) : model;
  return raw.replace(/[^a-zA-Z0-9._-]/g, '-');
}

export function makeSuiteId(
  model: string,
  arm: 'dsl' | 'freeform',
  seed: number,
  repair = false,
  agentVersion: 1 | 2 = 1,
): string {
  const prefix = agentVersion === 2 ? 'v2-' : '';
  return `${prefix}${modelShortTag(model)}-${arm}-s${seed}${repair ? '-repair' : ''}`;
}

export function createPlanSchema(app: AppConfig, stateIds: readonly string[]) {
  const setupNames = ['none', ...Object.keys(app.setups)] as [string, ...string[]];
  const stateEnum = (stateIds.length > 0 ? [...stateIds] : ['S01']) as [string, ...string[]];
  return z.object({
    cases: z
      .array(
        z.object({
          title: z.string().min(1),
          requirement: z.enum(REQUIREMENTS),
          setup: z.enum(setupNames),
          states: z.array(z.enum(stateEnum)).min(1).max(2),
          goal: z.string().min(1),
        }),
      )
      .min(1),
  });
}

export function getPlanJsonSchema(app: AppConfig, stateIds: readonly string[]): Record<string, unknown> {
  return z.toJSONSchema(createPlanSchema(app, stateIds), { reused: 'inline' }) as Record<string, unknown>;
}

export function createPlanV2Schema(
  app: AppConfig,
  stateIds: readonly string[],
  transitionIds: readonly string[],
) {
  const setupNames = ['none', ...Object.keys(app.setups)] as [string, ...string[]];
  const stateEnum = (stateIds.length > 0 ? [...stateIds] : ['S01']) as [string, ...string[]];
  const baseCaseShape = {
    title: z.string().min(1),
    requirement: z.enum(REQUIREMENTS),
    setup: z.enum(setupNames),
    states: z.array(z.enum(stateEnum)).min(1).max(2),
    ...(transitionIds.length > 0
      ? { transition: z.union([z.enum([...transitionIds] as [string, ...string[]]), z.null()]) }
      : {}),
    goal: z.string().min(1),
  };
  return z.object({
    cases: z.array(z.object(baseCaseShape)).min(1),
  });
}

export function getPlanV2JsonSchema(
  app: AppConfig,
  stateIds: readonly string[],
  transitionIds: readonly string[],
): Record<string, unknown> {
  return z.toJSONSchema(createPlanV2Schema(app, stateIds, transitionIds), { reused: 'inline' }) as Record<
    string,
    unknown
  >;
}

function addLlmTotals(totals: LlmTotals, res: ChatCompletionResult): void {
  totals.calls += 1;
  totals.promptTokens += res.promptTokens;
  totals.outputTokens += res.outputTokens;
  totals.wallMs += res.wallMs;
}

function readPrompt(promptsDir: string, name: string): string {
  return fs.readFileSync(path.join(promptsDir, name), 'utf8').replaceAll('\r\n', '\n').trim();
}

function sortRecord(rec: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of Object.keys(rec).sort()) {
    out[k] = rec[k];
  }
  return out;
}

export function buildPlanUserPrompt(opts: {
  specText: string;
  app: AppConfig;
  explored: ExploredApp;
  guardEnabled: boolean;
}): string {
  const setupList = ['none', ...Object.keys(opts.app.setups).sort()];
  const setupLines = setupList.map((s) => {
    if (s === 'none') return `- none (starts at ${opts.app.startPaths[0]})`;
    const landing = opts.app.setupLanding?.[s];
    return landing ? `- ${s} (lands on ${landing})` : `- ${s}`;
  });
  const compactIndex = buildCompactStateIndex(opts.explored);
  const guardedIndex = wrapPageData(compactIndex, {
    enabled: opts.guardEnabled,
    label: 'Explored UI State Index',
  });

  return [
    '## Application Specification',
    opts.specText.trim(),
    '',
    '## Allowed Setups',
    ...setupLines,
    '',
    '## Explored UI States',
    guardedIndex,
    '',
    'Produce a JSON plan of at most 10 test cases covering distinct requirements.',
  ].join('\n');
}

/**
 * Shared case prompt builder used identically by BOTH the DSL arm and the free-form arm.
 * Any difference in case information between arms would bias the comparison.
 */
export function buildCaseUserPrompt(opts: {
  specText: string;
  app: AppConfig;
  testCase: PlannedCase;
  explored: ExploredApp;
  guardEnabled: boolean;
  snapshotBudgetBytes?: number;
}): string {
  const budget = opts.snapshotBudgetBytes ?? DEFAULT_SNAPSHOT_BUDGET_BYTES;
  const setupDesc =
    opts.testCase.setup === 'none'
      ? `none (if you do not start with goto, the test automatically opens ${opts.app.startPaths[0]})`
      : `${opts.testCase.setup} (already executed before step 1${opts.app.setupLanding?.[opts.testCase.setup] ? `; page is on ${opts.app.setupLanding[opts.testCase.setup]}` : ''})`;

  const stateById = new Map(opts.explored.states.map((s) => [s.id, s]));
  const selectedStates = opts.testCase.states
    .slice(0, 2)
    .map((id) => stateById.get(id))
    .filter((s): s is NonNullable<typeof s> => s !== undefined);
  if (selectedStates.length === 0 && opts.explored.states.length > 0) {
    selectedStates.push(opts.explored.states[0]);
  }

  const snapshotSections = selectedStates.map((st) => {
    const trimmed = trimAriaSnapshot(st.ariaSnapshot, budget);
    return wrapPageData(trimmed.text, {
      enabled: opts.guardEnabled,
      label: `State ${st.id} (url=${st.urlPath}, setup=${st.setup})`,
    });
  });

  return [
    '## Application Specification',
    opts.specText.trim(),
    '',
    '## Test Case',
    `- ID: ${opts.testCase.id}`,
    `- Title: ${opts.testCase.title}`,
    `- Requirement: ${opts.testCase.requirement}`,
    `- Setup: ${setupDesc}`,
    `- Goal: ${opts.testCase.goal}`,
    '',
    '## Relevant ARIA Snapshots',
    ...snapshotSections,
  ].join('\n');
}

export function normalizeErrorForRepair(raw: string | null | undefined, maxChars = 600): string {
  if (!raw) return 'Test failed with no error message';
  let text = raw
    // Strip ANSI escape codes
    .replace(/\x1b\[[0-9;]*m/g, '')
    .replaceAll('\r\n', '\n')
    // Normalize local ephemeral server ports so offline cache keys are deterministic across runs
    .replace(/http:\/\/127\.0\.0\.1:\d+/g, 'http://127.0.0.1:<PORT>')
    // Retry counts (and Playwright's column alignment on the following line) depend on machine load
    .replace(/\d+ × /g, '<N> × ')
    .replace(/^[ \t]+(- unexpected value\b)/gm, '      $1')
    // Local file paths, up to the line end because folder names may hold spaces
    .replace(/(?<![A-Za-z])[A-Za-z]:[\\/](?![\\/])[^\n]*/g, '<PATH>')
    .replace(/\/[^\n'"]*\/\.work\/[^\n]*/g, '<PATH>')
    .trim();
  if (text.length > maxChars) {
    text = `${text.slice(0, maxChars)}... [trimmed]`;
  }
  return text;
}

export function buildPlanV2UserPrompt(opts: {
  specText: string;
  app: AppConfig;
  explored: ExploredApp;
  transitions: readonly Transition[];
  guardEnabled: boolean;
}): string {
  const setupList = ['none', ...Object.keys(opts.app.setups).sort()];
  const setupLines = setupList.map((s) => {
    if (s === 'none') return `- none (starts at ${opts.app.startPaths[0]})`;
    const landing = opts.app.setupLanding?.[s];
    return landing ? `- ${s} (lands on ${landing})` : `- ${s}`;
  });
  const compactIndex = buildCompactStateIndex(opts.explored);
  const guardedIndex = wrapPageData(compactIndex, {
    enabled: opts.guardEnabled,
    label: 'Explored UI State Index',
  });
  const transitionIndex = buildCompactTransitionIndex(opts.explored, opts.transitions);
  const guardedTransitions = wrapPageData(transitionIndex, {
    enabled: opts.guardEnabled,
    label: 'Explored UI Transitions',
  });

  return [
    '## Application Specification',
    opts.specText.trim(),
    '',
    '## Allowed Setups',
    ...setupLines,
    '',
    '## Explored UI States',
    guardedIndex,
    '',
    '## Explored UI Transitions',
    guardedTransitions,
    '',
    'Produce a JSON plan of at most 10 test cases covering distinct requirements. Tie most cases to a transition ID from Explored UI Transitions and verify what changes after the action.',
  ].join('\n');
}

function formatTransitionDiffBlock(transition: Transition, guardEnabled: boolean): string {
  const addedText = transition.added.length > 0 ? transition.added.join('\n') : '(none)';
  const removedText = transition.removed.length > 0 ? transition.removed.join('\n') : '(none)';
  const raw = [`Added lines (present after action, absent before):`, addedText, '', `Removed lines (present before action, absent after):`, removedText].join('\n');
  return wrapPageData(raw, {
    enabled: guardEnabled,
    label: `Transition ${transition.id} Diff (from ${transition.from})`,
  });
}

export function buildV2CaseUserPrompt(opts: {
  specText: string;
  app: AppConfig;
  testCase: PlannedCase;
  explored: ExploredApp;
  targets: readonly string[];
  transition?: Transition;
  fixedPrefixText?: string;
  guardEnabled: boolean;
  snapshotBudgetBytes?: number;
}): string {
  const budget = opts.snapshotBudgetBytes ?? DEFAULT_SNAPSHOT_BUDGET_BYTES;
  const setupDesc =
    opts.testCase.setup === 'none'
      ? `none (if you do not start with goto, the test automatically opens ${opts.app.startPaths[0]})`
      : `${opts.testCase.setup} (already executed before step 1${opts.app.setupLanding?.[opts.testCase.setup] ? `; page is on ${opts.app.setupLanding[opts.testCase.setup]}` : ''})`;

  const targetListBlock = wrapPageData(formatObservedTargetList(opts.targets), {
    enabled: opts.guardEnabled,
    label: 'Observed Targets (<role>: <name>)',
  });

  const stateById = new Map(opts.explored.states.map((s) => [s.id, s]));

  if (opts.transition) {
    const postState = stateById.get(opts.transition.id) ?? opts.explored.states[0];
    const trimmedPost = trimAriaSnapshot(postState?.ariaSnapshot ?? '', budget);
    const postSnapBlock = wrapPageData(trimmedPost.text, {
      enabled: opts.guardEnabled,
      label: `Post-Action State ${postState?.id ?? opts.transition.id} (url=${postState?.urlPath ?? '/'}, setup=${postState?.setup ?? opts.testCase.setup})`,
    });

    return [
      '## Application Specification',
      opts.specText.trim(),
      '',
      '## Test Case',
      `- ID: ${opts.testCase.id}`,
      `- Title: ${opts.testCase.title}`,
      `- Requirement: ${opts.testCase.requirement}`,
      `- Setup: ${setupDesc}`,
      `- Transition: ${opts.transition.id} (from ${opts.transition.from})`,
      `- Goal: ${opts.testCase.goal}`,
      '',
      '## Fixed Action Prefix (Already Executed Before Your Assertions)',
      opts.fixedPrefixText ?? '(none)',
      '',
      '## Transition Diff',
      formatTransitionDiffBlock(opts.transition, opts.guardEnabled),
      '',
      '## Post-Action ARIA Snapshot',
      postSnapBlock,
      '',
      '## Observed Targets',
      targetListBlock,
    ].join('\n');
  }

  const basePrompt = buildCaseUserPrompt({
    specText: opts.specText,
    app: opts.app,
    testCase: opts.testCase,
    explored: opts.explored,
    guardEnabled: opts.guardEnabled,
    snapshotBudgetBytes: budget,
  });

  return [basePrompt, '', '## Observed Targets', targetListBlock].join('\n');
}

export function buildRepairUserPrompt(opts: {
  specText: string;
  app: AppConfig;
  testCase: PlannedCase;
  explored: ExploredApp;
  previousText: string;
  failureLabel: string;
  errorMessage: string;
  failureAriaSnapshot: string | null;
  minAssertions: number;
  guardEnabled: boolean;
  snapshotBudgetBytes?: number;
  observedTargets?: readonly string[];
  fixedPrefixText?: string;
  transition?: Transition;
}): string {
  const budget = opts.snapshotBudgetBytes ?? DEFAULT_SNAPSHOT_BUDGET_BYTES;
  const setupDesc =
    opts.testCase.setup === 'none'
      ? `none (starts at ${opts.app.startPaths[0]})`
      : `${opts.testCase.setup} (already executed before step 1)`;

  let snapshotBlock: string;
  if (opts.failureAriaSnapshot) {
    const trimmed = trimAriaSnapshot(opts.failureAriaSnapshot, budget);
    snapshotBlock = wrapPageData(trimmed.text, {
      enabled: opts.guardEnabled,
      label: 'ARIA Snapshot at Failure',
    });
  } else {
    const stateById = new Map(opts.explored.states.map((s) => [s.id, s]));
    const fallback = stateById.get(opts.testCase.states[0]) ?? opts.explored.states[0];
    const trimmed = trimAriaSnapshot(fallback?.ariaSnapshot ?? '', budget);
    snapshotBlock = wrapPageData(trimmed.text, {
      enabled: opts.guardEnabled,
      label: `Explored State ${fallback?.id ?? 'S01'} (no failure snapshot available)`,
    });
  }

  const sections = [
    '## Application Specification',
    opts.specText.trim(),
    '',
    '## Test Case',
    `- ID: ${opts.testCase.id}`,
    `- Title: ${opts.testCase.title}`,
    `- Requirement: ${opts.testCase.requirement}`,
    `- Setup: ${setupDesc}`,
    ...(opts.transition ? [`- Transition: ${opts.transition.id} (from ${opts.transition.from})`] : []),
    `- Goal: ${opts.testCase.goal}`,
    `- Minimum assertions required: ${Math.max(1, opts.minAssertions)}`,
  ];

  if (opts.fixedPrefixText) {
    sections.push(
      '',
      '## Fixed Action Prefix (Read-Only, Runs Before Your Assertions)',
      opts.fixedPrefixText,
    );
  }
  if (opts.transition) {
    sections.push('', '## Transition Diff', formatTransitionDiffBlock(opts.transition, opts.guardEnabled));
  }

  sections.push(
    '',
    '## Previous Test Attempt',
    opts.previousText.trim() || '(empty)',
    '',
    '## Failure Details',
    `- Failing step / reject reason: ${opts.failureLabel}`,
    // Playwright errors quote page text, so the error is untrusted too.
    wrapPageData(normalizeErrorForRepair(opts.errorMessage), { enabled: opts.guardEnabled, label: 'Error Message' }),
    '',
    '## Observed ARIA Snapshot',
    snapshotBlock,
  );

  if (opts.observedTargets) {
    sections.push(
      '',
      '## Observed Targets',
      wrapPageData(formatObservedTargetList(opts.observedTargets), {
        enabled: opts.guardEnabled,
        label: 'Observed Targets (<role>: <name>)',
      }),
    );
  }

  return sections.join('\n');
}

function countDslUngroundedTargets(steps: readonly DslStep[], observed: { roleNames: Set<string>; names: Set<string> }): number {
  let count = 0;
  for (const step of steps) {
    if (step.op === 'click' || step.op === 'fill' || step.op === 'select') {
      if (!observed.roleNames.has(`${step.role}\0${step.name}`)) {
        count += 1;
      }
    } else if (step.op === 'press' && step.role !== undefined && step.name !== undefined) {
      if (!observed.roleNames.has(`${step.role}\0${step.name}`)) {
        count += 1;
      }
    }
  }
  return count;
}

function countFreeformUngroundedTargets(
  targets: readonly FreeformActionTarget[],
  observed: { roleNames: Set<string>; names: Set<string> },
): number {
  let count = 0;
  for (const t of targets) {
    if (t.kind === 'role' && t.role) {
      if (!observed.roleNames.has(`${t.role}\0${t.name}`)) {
        count += 1;
      }
    } else {
      if (!observed.names.has(t.name)) {
        count += 1;
      }
    }
  }
  return count;
}

async function generatePlanForApp(opts: {
  app: AppConfig;
  specText: string;
  explored: ExploredApp;
  transitions: readonly Transition[];
  agentVersion: 1 | 2;
  promptsDir: string;
  cacheDir: string;
  baseUrl?: string;
  meta: ModelMeta;
  seed: number;
  offline: boolean;
  guardEnabled: boolean;
  llmTotals: LlmTotals;
}): Promise<{ plan: AppPlanFile; failureReason?: string }> {
  const isV2 = opts.agentVersion === 2;
  const systemPrompt = readPrompt(opts.promptsDir, isV2 ? 'plan-v2.md' : 'plan.md');
  const userPrompt = isV2
    ? buildPlanV2UserPrompt({
        specText: opts.specText,
        app: opts.app,
        explored: opts.explored,
        transitions: opts.transitions,
        guardEnabled: opts.guardEnabled,
      })
    : buildPlanUserPrompt({
        specText: opts.specText,
        app: opts.app,
        explored: opts.explored,
        guardEnabled: opts.guardEnabled,
      });
  const stateIds = opts.explored.states.map((s) => s.id);
  const transitionIds = opts.transitions.map((t) => t.id);
  const planSchema = isV2
    ? createPlanV2Schema(opts.app, stateIds, transitionIds)
    : createPlanSchema(opts.app, stateIds);
  const format = isV2
    ? getPlanV2JsonSchema(opts.app, stateIds, transitionIds)
    : getPlanJsonSchema(opts.app, stateIds);

  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];

  const res = await chatCompletion({
    baseUrl: opts.baseUrl,
    model: opts.meta.model,
    modelDigest: opts.meta.modelDigest,
    ollamaVersion: opts.meta.ollamaVersion,
    seed: opts.seed,
    messages,
    format,
    cacheDir: opts.cacheDir,
    offline: opts.offline,
  });
  addLlmTotals(opts.llmTotals, res);

  if (!res.ok) {
    return {
      plan: { app: opts.app.id, planFailures: 1, cases: [] },
      failureReason: `plan_${res.reason}`,
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(res.content);
  } catch {
    return {
      plan: { app: opts.app.id, planFailures: 1, cases: [] },
      failureReason: 'plan_invalid_json',
    };
  }

  const validated = planSchema.safeParse(parsedJson);
  if (!validated.success) {
    return {
      plan: { app: opts.app.id, planFailures: 1, cases: [] },
      failureReason: 'plan_schema_invalid',
    };
  }

  const stateById = new Map(opts.explored.states.map((s) => [s.id, s]));
  const capped = validated.data.cases.slice(0, MAX_PLAN_CASES);
  const cases: PlannedCase[] = capped.map((c, idx) => {
    const rawTransition =
      isV2 && 'transition' in c && typeof c.transition === 'string' ? c.transition : undefined;
    const transState = rawTransition ? stateById.get(rawTransition) : undefined;
    const alignedSetup = transState ? transState.setup : c.setup;
    const mergedStates = transState
      ? [...new Set([transState.id, ...c.states])].slice(0, 2)
      : [...new Set(c.states)].slice(0, 2);
    return {
      id: `T${String(idx + 1).padStart(2, '0')}`,
      title: c.title.trim(),
      requirement: c.requirement,
      setup: alignedSetup,
      states: mergedStates,
      ...(rawTransition ? { transition: rawTransition } : {}),
      goal: c.goal.trim(),
    };
  });

  return {
    plan: { app: opts.app.id, planFailures: 0, cases },
  };
}

export interface GenerateSuiteOptions {
  rootDir: string;
  appsDir?: string;
  exploredDir?: string;
  promptsDir?: string;
  cacheDir?: string;
  outRootDir?: string;
  baseUrl?: string;
  model: string;
  seed: number;
  arm: 'dsl' | 'freeform';
  apps: readonly string[];
  offline: boolean;
  guardEnabled?: boolean;
  suiteIdOverride?: string;
  agentVersion?: 1 | 2;
}

export async function generateSuite(opts: GenerateSuiteOptions): Promise<{
  suiteId: string;
  suiteDir: string;
  manifest: SuiteManifest;
}> {
  const appsDir = opts.appsDir ?? path.join(opts.rootDir, 'apps');
  const exploredDir = opts.exploredDir ?? path.join(opts.rootDir, 'explored');
  const promptsDir = opts.promptsDir ?? path.join(opts.rootDir, 'prompts');
  const cacheDir = opts.cacheDir ?? path.join(opts.rootDir, 'cache', 'llm');
  const outRootDir = opts.outRootDir ?? path.join(opts.rootDir, 'suites', 'generated');
  const guardEnabled = opts.guardEnabled ?? true;
  const agentVersion: 1 | 2 = opts.agentVersion ?? 1;
  const isV2 = agentVersion === 2;

  const suiteId = opts.suiteIdOverride ?? makeSuiteId(opts.model, opts.arm, opts.seed, false, agentVersion);
  const suiteDir = path.join(outRootDir, suiteId);
  fs.mkdirSync(suiteDir, { recursive: true });

  const committedManifestFallback = path.join(opts.rootDir, 'suites', 'generated', suiteId, 'manifest.json');
  const meta = await resolveModelMeta({
    baseUrl: opts.baseUrl,
    model: opts.model,
    cacheDir,
    offline: opts.offline,
    fallbackManifestPaths: [path.join(suiteDir, 'manifest.json'), committedManifestFallback],
  });

  // Always emit the canonical relative import used by suites/generated/<suiteId>/<app>.spec.ts
  // so regenerating into any temp folder produces byte-identical spec files.
  const fixtureImportPath = '../../_shared/fixture.ts';

  const dslSystemPrompt = readPrompt(promptsDir, isV2 ? 'script-dsl-v2.md' : 'script-dsl.md');
  const dslAssertSystemPrompt = isV2 ? readPrompt(promptsDir, 'script-dsl-assert-v2.md') : '';
  const freeformSystemPrompt = readPrompt(promptsDir, isV2 ? 'script-freeform-v2.md' : 'script-freeform.md');
  const freeformAssertSystemPrompt = isV2 ? readPrompt(promptsDir, 'script-freeform-assert-v2.md') : '';
  const dslStepsFormatV1 = getDslStepsJsonSchema();

  const llmTotals: LlmTotals = { calls: 0, promptTokens: 0, outputTokens: 0, wallMs: 0 };
  const plansByApp: Record<string, AppPlanFile> = {};
  const scriptsByApp: Record<string, StoredCaseRecord[]> = {};
  const perAppManifest: Record<string, SuitePerAppManifest> = {};

  for (const appName of opts.apps) {
    const appDir = path.join(appsDir, appName);
    const app = AppConfigSchema.parse(JSON.parse(fs.readFileSync(path.join(appDir, 'app.json'), 'utf8')));
    const specText = fs.readFileSync(path.join(appDir, 'SPEC.md'), 'utf8');
    const statesPath = path.join(exploredDir, appName, 'states.json');
    if (!fs.existsSync(statesPath)) {
      throw new Error(`Missing explored states for "${appName}" at ${statesPath}. Run "explore" first.`);
    }
    const explored = JSON.parse(fs.readFileSync(statesPath, 'utf8')) as ExploredApp;
    const observed = extractObservedTargets(explored);
    const transitions = isV2 ? deriveTransitions(explored) : [];
    const transitionById = new Map(transitions.map((t) => [t.id, t]));
    const stateById = new Map(explored.states.map((s) => [s.id, s]));
    const targets = isV2 ? buildObservedTargetEnum(explored) : [];
    const dslV2FullSchema = isV2 ? createV2DslStepsSchema(targets) : null;
    const dslV2FullFormat = isV2 ? getV2DslStepsJsonSchema(targets) : null;

    const { plan, failureReason } = await generatePlanForApp({
      app,
      specText,
      explored,
      transitions,
      agentVersion,
      promptsDir,
      cacheDir,
      baseUrl: opts.baseUrl,
      meta,
      seed: opts.seed,
      offline: opts.offline,
      guardEnabled,
      llmTotals,
    });
    plansByApp[appName] = plan;

    const rejectedByReason: Record<string, number> = {};
    if (failureReason) {
      rejectedByReason[failureReason] = (rejectedByReason[failureReason] ?? 0) + 1;
    }

    const casesWithTransition = isV2 ? plan.cases.filter((c) => Boolean(c.transition)).length : 0;
    const records: StoredCaseRecord[] = [];
    let ungroundedTargets = 0;

    if (opts.arm === 'dsl') {
      const rawScriptsForCompiler: unknown[] = [];
      const llmFailedIndices = new Set<number>();

      for (let i = 0; i < plan.cases.length; i++) {
        const c = plan.cases[i];
        const transition = isV2 && c.transition ? transitionById.get(c.transition) : undefined;
        const transState = transition ? stateById.get(transition.id) : undefined;
        const prefix = transition && transState ? buildTransitionPrefixDsl(transState, explored) : null;
        const maxAssertions = prefix ? Math.max(1, Math.min(6, 14 - prefix.steps.length)) : 6;

        const systemPrompt = isV2 && prefix ? dslAssertSystemPrompt : dslSystemPrompt;
        const format = isV2
          ? prefix
            ? getV2DslAssertionsJsonSchema(targets, maxAssertions)
            : dslV2FullFormat!
          : dslStepsFormatV1;

        const userPrompt = isV2
          ? buildV2CaseUserPrompt({
              specText,
              app,
              testCase: c,
              explored,
              targets,
              transition,
              fixedPrefixText: prefix ? JSON.stringify({ steps: prefix.steps }, null, 2) : undefined,
              guardEnabled,
            })
          : buildCaseUserPrompt({
              specText,
              app,
              testCase: c,
              explored,
              guardEnabled,
            });

        const res = await chatCompletion({
          baseUrl: opts.baseUrl,
          model: meta.model,
          modelDigest: meta.modelDigest,
          ollamaVersion: meta.ollamaVersion,
          seed: opts.seed,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          format,
          cacheDir,
          offline: opts.offline,
        });
        addLlmTotals(llmTotals, res);

        if (!res.ok) {
          llmFailedIndices.add(i);
          rejectedByReason[res.reason] = (rejectedByReason[res.reason] ?? 0) + 1;
          rawScriptsForCompiler.push(null);
          records.push({
            index: i,
            ...c,
            compiled: false,
            rejectReason: res.reason,
            rejectMessage: res.message,
            rawOutput: res.content,
            steps: null,
            ...(prefix ? { prefixSteps: prefix.steps, modelSteps: null } : {}),
          });
          continue;
        }

        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(res.content);
        } catch (err) {
          llmFailedIndices.add(i);
          rejectedByReason.invalid_json = (rejectedByReason.invalid_json ?? 0) + 1;
          rawScriptsForCompiler.push(null);
          records.push({
            index: i,
            ...c,
            compiled: false,
            rejectReason: 'invalid_json',
            rejectMessage: err instanceof Error ? err.message : String(err),
            rawOutput: res.content,
            steps: null,
            ...(prefix ? { prefixSteps: prefix.steps, modelSteps: null } : {}),
          });
          continue;
        }

        let finalSteps: DslStep[];
        let modelSteps: DslStep[] | undefined;

        if (isV2 && prefix) {
          const assertSchema = createV2DslAssertionsSchema(targets, maxAssertions);
          const parsedAssert = assertSchema.safeParse(parsedJson);
          if (!parsedAssert.success) {
            llmFailedIndices.add(i);
            rejectedByReason.schema_invalid = (rejectedByReason.schema_invalid ?? 0) + 1;
            rawScriptsForCompiler.push(null);
            records.push({
              index: i,
              ...c,
              compiled: false,
              rejectReason: 'schema_invalid',
              rejectMessage: parsedAssert.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`).join('; '),
              rawOutput: res.content,
              steps: null,
              prefixSteps: prefix.steps,
              modelSteps: null,
            });
            continue;
          }
          modelSteps = v2StepsToDsl(parsedAssert.data.steps as V2DslStep[]);
          finalSteps = [...prefix.steps, ...modelSteps];
        } else if (isV2) {
          const parsedV2 = dslV2FullSchema!.safeParse(parsedJson);
          if (!parsedV2.success) {
            llmFailedIndices.add(i);
            rejectedByReason.schema_invalid = (rejectedByReason.schema_invalid ?? 0) + 1;
            rawScriptsForCompiler.push(null);
            records.push({
              index: i,
              ...c,
              compiled: false,
              rejectReason: 'schema_invalid',
              rejectMessage: parsedV2.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`).join('; '),
              rawOutput: res.content,
              steps: null,
            });
            continue;
          }
          finalSteps = v2StepsToDsl(parsedV2.data.steps as V2DslStep[]);
        } else {
          const stepsOnly = DslStepsOnlySchema.safeParse(parsedJson);
          if (!stepsOnly.success) {
            llmFailedIndices.add(i);
            rejectedByReason.schema_invalid = (rejectedByReason.schema_invalid ?? 0) + 1;
            rawScriptsForCompiler.push(null);
            records.push({
              index: i,
              ...c,
              compiled: false,
              rejectReason: 'schema_invalid',
              rejectMessage: stepsOnly.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`).join('; '),
              rawOutput: res.content,
              steps: null,
            });
            continue;
          }
          finalSteps = stepsOnly.data.steps;
        }

        // Merge plan metadata (id, title, requirement, setup) with steps
        const merged = {
          id: c.id,
          title: c.title,
          requirement: c.requirement,
          setup: prefix ? prefix.setup : c.setup,
          steps: finalSteps,
        };
        rawScriptsForCompiler.push(merged);
        records.push({
          index: i,
          ...c,
          setup: merged.setup,
          compiled: true,
          rejectReason: null,
          rejectMessage: null,
          rawOutput: res.content,
          steps: finalSteps,
          ...(prefix ? { prefixSteps: prefix.steps, modelSteps } : {}),
          assertionCount: countDslAssertions(finalSteps),
          assertionSignature: dslAssertionSignature(finalSteps),
        });
      }

      const compiled = compileScriptsToSpec(app, rawScriptsForCompiler, fixtureImportPath);
      for (const rej of compiled.rejected) {
        if (llmFailedIndices.has(rej.index)) continue;
        rejectedByReason[rej.reason] = (rejectedByReason[rej.reason] ?? 0) + 1;
        records[rej.index].compiled = false;
        records[rej.index].rejectReason = rej.reason;
        records[rej.index].rejectMessage = rej.message;
      }

      for (const rec of records) {
        if (rec.compiled && rec.steps) {
          ungroundedTargets += countDslUngroundedTargets(rec.steps, observed);
        }
      }

      fs.writeFileSync(path.join(suiteDir, `${appName}.spec.ts`), compiled.code, 'utf8');
      scriptsByApp[appName] = records;
      perAppManifest[appName] = {
        requested: plan.cases.length > 0 ? plan.cases.length : MAX_PLAN_CASES,
        generated: compiled.compiledCount,
        rejected: sortRecord(rejectedByReason),
        ungroundedTargets,
        planFailures: plan.planFailures,
        ...(isV2 ? { casesWithTransition } : {}),
      };
    } else {
      // Free-form arm
      const freeformInputs: Array<{
        index: number;
        title: string;
        requirement: string;
        setup: string;
        rawOutput: string;
      }> = [];
      const llmFailedIndices = new Set<number>();

      for (let i = 0; i < plan.cases.length; i++) {
        const c = plan.cases[i];
        const transition = isV2 && c.transition ? transitionById.get(c.transition) : undefined;
        const transState = transition ? stateById.get(transition.id) : undefined;
        const prefix = transition && transState ? buildTransitionPrefixDsl(transState, explored) : null;
        const prefixBody = prefix ? compilePrefixStepsToPlaywright(prefix.steps) : undefined;

        const systemPrompt = isV2 && prefix ? freeformAssertSystemPrompt : freeformSystemPrompt;
        const userPrompt = isV2
          ? buildV2CaseUserPrompt({
              specText,
              app,
              testCase: c,
              explored,
              targets,
              transition,
              fixedPrefixText: prefixBody,
              guardEnabled,
            })
          : buildCaseUserPrompt({
              specText,
              app,
              testCase: c,
              explored,
              guardEnabled,
            });

        const res = await chatCompletion({
          baseUrl: opts.baseUrl,
          model: meta.model,
          modelDigest: meta.modelDigest,
          ollamaVersion: meta.ollamaVersion,
          seed: opts.seed,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          cacheDir,
          offline: opts.offline,
        });
        addLlmTotals(llmTotals, res);

        if (!res.ok) {
          llmFailedIndices.add(i);
          rejectedByReason[res.reason] = (rejectedByReason[res.reason] ?? 0) + 1;
          records.push({
            index: i,
            ...c,
            compiled: false,
            rejectReason: res.reason,
            rejectMessage: res.message,
            rawOutput: res.content,
            body: null,
            ...(prefix ? { prefixSteps: prefix.steps, prefixBody, modelBody: null } : {}),
          });
          continue;
        }

        const effectiveSetup = prefix ? prefix.setup : c.setup;
        const modelBody = prefix ? extractCodeBlock(res.content) : undefined;
        const combinedRaw =
          prefix && prefixBody !== undefined
            ? prefixBody.length > 0
              ? `${prefixBody}\n${modelBody}`
              : modelBody!
            : res.content;

        freeformInputs.push({
          index: i,
          title: c.title,
          requirement: c.requirement,
          setup: effectiveSetup,
          rawOutput: combinedRaw,
        });
        records.push({
          index: i,
          ...c,
          setup: effectiveSetup,
          compiled: true,
          rejectReason: null,
          rejectMessage: null,
          rawOutput: res.content,
          body: null,
          ...(prefix ? { prefixSteps: prefix.steps, prefixBody, modelBody } : {}),
        });
      }

      const compiled = compileFreeformCasesToSpec(app, freeformInputs, fixtureImportPath);
      for (const rej of compiled.rejected) {
        if (llmFailedIndices.has(rej.index)) continue;
        rejectedByReason[rej.reason] = (rejectedByReason[rej.reason] ?? 0) + 1;
        records[rej.index].compiled = false;
        records[rej.index].rejectReason = rej.reason;
        records[rej.index].rejectMessage = rej.message;
      }
      for (const [idx, info] of compiled.compiledBodies.entries()) {
        records[idx].body = info.body;
        records[idx].assertionCount = info.assertionCount;
        records[idx].assertionSignature = info.assertionSignature;
        records[idx].startsWithGoto = info.startsWithGoto;
      }
      ungroundedTargets = countFreeformUngroundedTargets(compiled.actionTargets, observed);

      fs.writeFileSync(path.join(suiteDir, `${appName}.spec.ts`), compiled.code, 'utf8');
      scriptsByApp[appName] = records;
      perAppManifest[appName] = {
        requested: plan.cases.length > 0 ? plan.cases.length : MAX_PLAN_CASES,
        generated: compiled.compiledCount,
        rejected: sortRecord(rejectedByReason),
        ungroundedTargets,
        planFailures: plan.planFailures,
        ...(isV2 ? { casesWithTransition } : {}),
      };
    }
  }

  const manifest: SuiteManifest = {
    id: suiteId,
    arm: opts.arm,
    ...(isV2 ? { agentVersion: 2 as const } : {}),
    author: opts.model,
    model: opts.model,
    modelDigest: meta.modelDigest,
    ollamaVersion: meta.ollamaVersion,
    gpu: meta.gpu,
    repair: false,
    seed: opts.seed,
    perApp: perAppManifest,
    repairStats: {
      attempted: 0,
      accepted: 0,
      assertionsChanged: 0,
      unreliable: 0,
    },
    llm: llmTotals,
  };

  fs.writeFileSync(path.join(suiteDir, 'plan.json'), `${JSON.stringify(plansByApp, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(suiteDir, 'scripts.json'), `${JSON.stringify(scriptsByApp, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(suiteDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return { suiteId, suiteDir, manifest };
}

export interface RepairSuiteOptions {
  rootDir: string;
  suiteId: string;
  apps?: readonly string[];
  appsDir?: string;
  exploredDir?: string;
  promptsDir?: string;
  cacheDir?: string;
  suitesRootDir?: string;
  outRootDir?: string;
  workDir?: string;
  baseUrl?: string;
  offline: boolean;
  guardEnabled?: boolean;
}

function buildSingleSpecCode(fixtureImportPath: string, testBlock: string): string {
  return [
    "import { expect } from '@playwright/test';",
    `import { test, runSetup } from '${fixtureImportPath}';`,
    '',
    testBlock,
    '',
  ].join('\n');
}

export async function repairSuite(opts: RepairSuiteOptions): Promise<{
  suiteId: string;
  suiteDir: string;
  manifest: SuiteManifest;
}> {
  const appsDir = opts.appsDir ?? path.join(opts.rootDir, 'apps');
  const exploredDir = opts.exploredDir ?? path.join(opts.rootDir, 'explored');
  const promptsDir = opts.promptsDir ?? path.join(opts.rootDir, 'prompts');
  const cacheDir = opts.cacheDir ?? path.join(opts.rootDir, 'cache', 'llm');
  const suitesRootDir = opts.suitesRootDir ?? path.join(opts.rootDir, 'suites', 'generated');
  const outRootDir = opts.outRootDir ?? suitesRootDir;
  const workDir = opts.workDir ?? path.join(opts.rootDir, '.work', 'repair');
  const guardEnabled = opts.guardEnabled ?? true;

  const sourceDir = path.join(suitesRootDir, opts.suiteId);
  const sourceManifestPath = path.join(sourceDir, 'manifest.json');
  const sourcePlanPath = path.join(sourceDir, 'plan.json');
  const sourceScriptsPath = path.join(sourceDir, 'scripts.json');
  if (!fs.existsSync(sourceManifestPath) || !fs.existsSync(sourcePlanPath) || !fs.existsSync(sourceScriptsPath)) {
    throw new Error(`Source suite "${opts.suiteId}" is missing manifest.json, plan.json, or scripts.json in ${sourceDir}`);
  }

  const sourceManifest = JSON.parse(fs.readFileSync(sourceManifestPath, 'utf8')) as SuiteManifest;
  if (sourceManifest.arm !== 'dsl' && sourceManifest.arm !== 'freeform') {
    throw new Error(`Repair is only supported for dsl or freeform suites, got arm "${sourceManifest.arm}"`);
  }
  if (!sourceManifest.model || sourceManifest.seed === null) {
    throw new Error(`Source suite "${opts.suiteId}" missing model or seed`);
  }

  const sourcePlans = JSON.parse(fs.readFileSync(sourcePlanPath, 'utf8')) as Record<string, AppPlanFile>;
  const sourceScripts = JSON.parse(fs.readFileSync(sourceScriptsPath, 'utf8')) as Record<string, StoredCaseRecord[]>;

  const repairSuiteId = `${opts.suiteId}-repair`;
  const repairDir = path.join(outRootDir, repairSuiteId);
  fs.mkdirSync(repairDir, { recursive: true });
  fs.mkdirSync(workDir, { recursive: true });

  const meta = await resolveModelMeta({
    baseUrl: opts.baseUrl,
    model: sourceManifest.model,
    cacheDir,
    offline: opts.offline,
    fallbackManifestPaths: [
      sourceManifestPath,
      path.join(opts.rootDir, 'suites', 'generated', repairSuiteId, 'manifest.json'),
    ],
  });

  const fixtureAbsPath = path.join(opts.rootDir, 'suites', '_shared', 'fixture.ts');
  const fixtureImportPath = '../../_shared/fixture.ts';
  const workFixtureImport = path.relative(workDir, fixtureAbsPath).replaceAll('\\', '/');

  const agentVersion: 1 | 2 = sourceManifest.agentVersion ?? 1;
  const isV2 = agentVersion === 2;

  const repairSystemPrompt = readPrompt(
    promptsDir,
    sourceManifest.arm === 'dsl'
      ? isV2
        ? 'repair-dsl-v2.md'
        : 'repair-dsl.md'
      : isV2
        ? 'repair-freeform-v2.md'
        : 'repair-freeform.md',
  );
  const repairAssertSystemPrompt = isV2
    ? readPrompt(
        promptsDir,
        sourceManifest.arm === 'dsl' ? 'repair-dsl-assert-v2.md' : 'repair-freeform-assert-v2.md',
      )
    : '';
  const dslStepsFormatV1 = getDslStepsJsonSchema();

  const appsToRepair = opts.apps ? [...opts.apps] : Object.keys(sourceManifest.perApp ?? {});
  const llmTotals: LlmTotals = {
    calls: sourceManifest.llm?.calls ?? 0,
    promptTokens: sourceManifest.llm?.promptTokens ?? 0,
    outputTokens: sourceManifest.llm?.outputTokens ?? 0,
    wallMs: sourceManifest.llm?.wallMs ?? 0,
  };
  const repairStats = {
    attempted: 0,
    accepted: 0,
    assertionsChanged: 0,
    unreliable: 0,
  };

  const outPlans: Record<string, AppPlanFile> = {};
  const outScripts: Record<string, StoredCaseRecord[]> = {};
  const perAppManifest: Record<string, SuitePerAppManifest> = {};

  for (const appName of appsToRepair) {
    const appDir = path.join(appsDir, appName);
    const app = AppConfigSchema.parse(JSON.parse(fs.readFileSync(path.join(appDir, 'app.json'), 'utf8')));
    const specText = fs.readFileSync(path.join(appDir, 'SPEC.md'), 'utf8');
    const explored = JSON.parse(
      fs.readFileSync(path.join(exploredDir, appName, 'states.json'), 'utf8'),
    ) as ExploredApp;
    const observed = extractObservedTargets(explored);
    const transitions = isV2 ? deriveTransitions(explored) : [];
    const transitionById = new Map(transitions.map((t) => [t.id, t]));
    const stateById = new Map(explored.states.map((s) => [s.id, s]));
    const targets = isV2 ? buildObservedTargetEnum(explored) : [];
    const dslV2FullSchema = isV2 ? createV2DslStepsSchema(targets) : null;
    const dslV2FullFormat = isV2 ? getV2DslStepsJsonSchema(targets) : null;

    const plan = sourcePlans[appName] ?? { app: appName, planFailures: 0, cases: [] };
    outPlans[appName] = plan;
    const casesWithTransition = isV2 ? plan.cases.filter((c) => Boolean(c.transition)).length : 0;

    const origRecords = (sourceScripts[appName] ?? []).map((r) => ({ ...r }));
    const sourceSpecPath = path.join(sourceDir, `${appName}.spec.ts`);

    const running = await startApp(appDir);
    try {
      if (!(await running.healthCheck())) {
        throw new Error(`Clean app health check failed before repair for ${appName}`);
      }

      // 1. Run source spec ONCE on clean app with failure ARIA snapshot capture
      const diagByTestTitle = new Map<string, RepairDiagRow>();
      if (fs.existsSync(sourceSpecPath) && /\btest\(/.test(fs.readFileSync(sourceSpecPath, 'utf8'))) {
        // Copy into workDir with resolved fixture import so repair works even when sourceDir is a temp folder
        const runCopyPath = path.join(workDir, `src-${appName}-${crypto.randomBytes(3).toString('hex')}.spec.ts`);
        const srcCode = fs
          .readFileSync(sourceSpecPath, 'utf8')
          .replace(/from\s+['"][^'"]*_shared\/fixture\.ts['"]/g, `from '${workFixtureImport}'`);
        fs.writeFileSync(runCopyPath, srcCode, 'utf8');
        try {
          const { diagnostics } = await runPlaywrightDiagnostic({
            rootDir: opts.rootDir,
            appsDir,
            workDir,
            specPath: runCopyPath,
            baseUrl: running.url,
            suite: opts.suiteId,
            app: appName,
            reps: 1,
            captureFailureAria: true,
          });
          for (const d of diagnostics) {
            diagByTestTitle.set(d.test, d);
          }
        } finally {
          fs.rmSync(runCopyPath, { force: true });
        }
      }

      const finalRecords: StoredCaseRecord[] = [];
      const rejectedByReason: Record<string, number> = {};
      if (plan.planFailures > 0) {
        for (const [k, v] of Object.entries(sourceManifest.perApp?.[appName]?.rejected ?? {})) {
          if (k.startsWith('plan_')) {
            rejectedByReason[k] = v;
          }
        }
      }

      // 2. Process each case: passing tests copied unchanged; failing or rejected get up to MAX_REPAIR_ATTEMPTS LLM repair tries
      for (const rec of origRecords) {
        const testTitle = `T${String(rec.index + 1).padStart(2, '0')} [${rec.requirement}]`;
        const diag = diagByTestTitle.get(testTitle);

        if (rec.compiled && diag && diag.status === 'pass') {
          // Passing test -> copy unchanged!
          finalRecords.push(rec);
          continue;
        }

        // Needs repair (either compiled and failed clean run, or rejected during generation)
        repairStats.attempted += 1;
        const origWasCompiled = rec.compiled;
        const origAssertCount = rec.compiled ? (rec.assertionCount ?? 1) : 0;
        const origAssertSig = rec.compiled ? (rec.assertionSignature ?? '') : '';

        const transition = isV2 && rec.transition ? transitionById.get(rec.transition) : undefined;
        const transState = transition ? stateById.get(transition.id) : undefined;
        const prefixSteps: ActionStep[] | null =
          isV2 && (rec.prefixSteps || (transition && transState))
            ? rec.prefixSteps ?? buildTransitionPrefixDsl(transState!, explored).steps
            : null;
        const prefixBody: string | undefined =
          prefixSteps !== null ? rec.prefixBody ?? compilePrefixStepsToPlaywright(prefixSteps) : undefined;
        const isTransitionRepair = isV2 && prefixSteps !== null;
        const maxAssertions = prefixSteps ? Math.max(1, Math.min(6, 14 - prefixSteps.length)) : 6;
        const fixedPrefixText = isTransitionRepair
          ? sourceManifest.arm === 'dsl'
            ? JSON.stringify({ steps: prefixSteps }, null, 2)
            : prefixBody
          : undefined;

        let prevText =
          sourceManifest.arm === 'dsl'
            ? isTransitionRepair
              ? rec.modelSteps
                ? JSON.stringify({ steps: rec.modelSteps }, null, 2)
                : rec.rawOutput
              : rec.steps
                ? JSON.stringify({ steps: rec.steps }, null, 2)
                : rec.rawOutput
            : isTransitionRepair
              ? rec.modelBody ?? rec.rawOutput
              : rec.body ?? rec.rawOutput;
        let failLabel = rec.compiled
          ? diag?.failingStepTitle || diag?.failingStepCategory || 'test_failed'
          : rec.rejectReason || 'rejected';
        let errMsg = rec.compiled
          ? diag?.errorMessage || 'Test failed on clean app'
          : rec.rejectMessage || 'Rejected during initial generation';
        let failAria: string | null = rec.compiled ? (diag?.ariaSnapshot ?? null) : null;

        let acceptedRecord: StoredCaseRecord | null = null;
        let assertionsChanged = false;

        const activeSystemPrompt = isTransitionRepair ? repairAssertSystemPrompt : repairSystemPrompt;
        const dslFormat =
          sourceManifest.arm === 'dsl'
            ? isV2
              ? isTransitionRepair
                ? getV2DslAssertionsJsonSchema(targets, maxAssertions)
                : dslV2FullFormat!
              : dslStepsFormatV1
            : undefined;

        for (let attempt = 1; attempt <= MAX_REPAIR_ATTEMPTS; attempt++) {
          const userPrompt = buildRepairUserPrompt({
            specText,
            app,
            testCase: {
              id: rec.id,
              title: rec.title,
              requirement: rec.requirement,
              setup: rec.setup,
              states: rec.states,
              ...(rec.transition ? { transition: rec.transition } : {}),
              goal: rec.goal,
            },
            explored,
            previousText: prevText,
            failureLabel: failLabel,
            errorMessage: errMsg,
            failureAriaSnapshot: failAria,
            minAssertions: Math.max(1, origAssertCount),
            guardEnabled,
            ...(isV2 ? { observedTargets: targets } : {}),
            ...(fixedPrefixText !== undefined ? { fixedPrefixText } : {}),
            ...(transition ? { transition } : {}),
          });

          const llmRes = await chatCompletion({
            baseUrl: opts.baseUrl,
            model: meta.model,
            modelDigest: meta.modelDigest,
            ollamaVersion: meta.ollamaVersion,
            seed: sourceManifest.seed + attempt * 1000,
            messages: [
              { role: 'system', content: activeSystemPrompt },
              { role: 'user', content: userPrompt },
            ],
            ...(dslFormat ? { format: dslFormat } : {}),
            cacheDir,
            offline: opts.offline,
          });
          addLlmTotals(llmTotals, llmRes);

          if (!llmRes.ok) {
            prevText = llmRes.content || prevText;
            failLabel = llmRes.reason;
            errMsg = llmRes.message;
            continue;
          }

          if (sourceManifest.arm === 'dsl') {
            let parsedJson: unknown;
            try {
              parsedJson = JSON.parse(llmRes.content);
            } catch (err) {
              prevText = llmRes.content;
              failLabel = 'invalid_json';
              errMsg = err instanceof Error ? err.message : String(err);
              continue;
            }

            let candidateFullSteps: DslStep[];
            let candidateModelSteps: DslStep[] | undefined;

            if (isTransitionRepair && prefixSteps) {
              const assertSchema = createV2DslAssertionsSchema(targets, maxAssertions);
              const parsedAssert = assertSchema.safeParse(parsedJson);
              if (!parsedAssert.success) {
                prevText = llmRes.content;
                failLabel = 'schema_invalid';
                errMsg = parsedAssert.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
                continue;
              }
              candidateModelSteps = v2StepsToDsl(parsedAssert.data.steps as V2DslStep[]);
              candidateFullSteps = [...prefixSteps, ...candidateModelSteps];
              const prefixCheck = validatePreservedDslPrefix(prefixSteps, candidateFullSteps);
              if (!prefixCheck.ok) {
                prevText = llmRes.content;
                failLabel = prefixCheck.reason;
                errMsg = prefixCheck.message;
                continue;
              }
            } else if (isV2) {
              const parsedV2 = dslV2FullSchema!.safeParse(parsedJson);
              if (!parsedV2.success) {
                prevText = llmRes.content;
                failLabel = 'schema_invalid';
                errMsg = parsedV2.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
                continue;
              }
              candidateFullSteps = v2StepsToDsl(parsedV2.data.steps as V2DslStep[]);
            } else {
              const stepsOnly = DslStepsOnlySchema.safeParse(parsedJson);
              if (!stepsOnly.success) {
                prevText = llmRes.content;
                failLabel = 'schema_invalid';
                errMsg = stepsOnly.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
                continue;
              }
              candidateFullSteps = stepsOnly.data.steps;
            }

            const merged = {
              id: rec.id,
              title: rec.title,
              requirement: rec.requirement,
              setup: rec.setup,
              steps: candidateFullSteps,
            };
            const compiled = validateAndCompileScript(app, merged, rec.index);
            if (!compiled.ok) {
              prevText = JSON.stringify({ steps: candidateModelSteps ?? candidateFullSteps }, null, 2);
              failLabel = compiled.reason;
              errMsg = compiled.message;
              continue;
            }

            const newAssertCount = countDslAssertions(candidateFullSteps);
            const newAssertSig = dslAssertionSignature(candidateFullSteps);
            if (newAssertCount < Math.max(1, origAssertCount)) {
              prevText = JSON.stringify({ steps: candidateModelSteps ?? candidateFullSteps }, null, 2);
              failLabel = 'lost_assertions';
              errMsg = `Repaired test has ${newAssertCount} assertions, must keep at least ${Math.max(1, origAssertCount)}`;
              continue;
            }

            // Run candidate 2 times on clean app
            const tmpSpec = path.join(workDir, `cand-${appName}-${rec.id}-a${attempt}-${crypto.randomBytes(3).toString('hex')}.spec.ts`);
            fs.writeFileSync(tmpSpec, buildSingleSpecCode(workFixtureImport, compiled.body), 'utf8');
            try {
              const check = await runPlaywrightDiagnostic({
                rootDir: opts.rootDir,
                appsDir,
                workDir,
                specPath: tmpSpec,
                baseUrl: running.url,
                suite: repairSuiteId,
                app: appName,
                reps: 2,
                captureFailureAria: true,
              });
              if (check.rows.length === 2 && check.rows.every((r) => r.status === 'pass')) {
                acceptedRecord = {
                  ...rec,
                  compiled: true,
                  rejectReason: null,
                  rejectMessage: null,
                  rawOutput: llmRes.content,
                  steps: candidateFullSteps,
                  ...(isTransitionRepair && prefixSteps
                    ? { prefixSteps, modelSteps: candidateModelSteps }
                    : {}),
                  assertionCount: newAssertCount,
                  assertionSignature: newAssertSig,
                };
                assertionsChanged = origWasCompiled && newAssertSig !== origAssertSig;
                break;
              }
              const failedDiag = check.diagnostics.find((d) => d.status === 'fail');
              prevText = JSON.stringify({ steps: candidateModelSteps ?? candidateFullSteps }, null, 2);
              failLabel = failedDiag?.failingStepTitle || failedDiag?.failingStepCategory || 'clean_check_failed';
              errMsg = failedDiag?.errorMessage || 'Candidate failed 2-run clean verification';
              if (failedDiag?.ariaSnapshot) failAria = failedDiag.ariaSnapshot;
            } finally {
              fs.rmSync(tmpSpec, { force: true });
            }
          } else {
            // Free-form repair candidate
            const extracted = extractCodeBlock(llmRes.content);
            const fullCandidateBody =
              isTransitionRepair && prefixBody !== undefined
                ? prefixBody.length > 0
                  ? `${prefixBody}\n${extracted}`
                  : extracted
                : extracted;

            if (isTransitionRepair && prefixBody !== undefined) {
              const prefixCheck = validatePreservedFreeformPrefix(prefixBody, fullCandidateBody);
              if (!prefixCheck.ok) {
                prevText = extracted;
                failLabel = prefixCheck.reason;
                errMsg = prefixCheck.message;
                continue;
              }
            }

            const gated = gateFreeformBody(app, fullCandidateBody);
            if (!gated.ok) {
              prevText = isTransitionRepair ? extracted : extracted;
              failLabel = gated.reason;
              errMsg = gated.message;
              continue;
            }
            if (gated.assertionCount < Math.max(1, origAssertCount)) {
              prevText = isTransitionRepair ? extracted : gated.body;
              failLabel = 'lost_assertions';
              errMsg = `Repaired test has ${gated.assertionCount} assertions, must keep at least ${Math.max(1, origAssertCount)}`;
              continue;
            }

            const block = wrapFreeformTestBlock(app, {
              index: rec.index,
              title: rec.title,
              requirement: rec.requirement,
              setup: rec.setup,
              body: gated.body,
              startsWithGoto: gated.startsWithGoto,
            });
            const tmpSpec = path.join(workDir, `cand-${appName}-${rec.id}-a${attempt}-${crypto.randomBytes(3).toString('hex')}.spec.ts`);
            fs.writeFileSync(tmpSpec, buildSingleSpecCode(workFixtureImport, block), 'utf8');
            try {
              const check = await runPlaywrightDiagnostic({
                rootDir: opts.rootDir,
                appsDir,
                workDir,
                specPath: tmpSpec,
                baseUrl: running.url,
                suite: repairSuiteId,
                app: appName,
                reps: 2,
                captureFailureAria: true,
              });
              if (check.rows.length === 2 && check.rows.every((r) => r.status === 'pass')) {
                acceptedRecord = {
                  ...rec,
                  compiled: true,
                  rejectReason: null,
                  rejectMessage: null,
                  rawOutput: llmRes.content,
                  body: gated.body,
                  ...(isTransitionRepair && prefixSteps && prefixBody !== undefined
                    ? { prefixSteps, prefixBody, modelBody: extracted }
                    : {}),
                  startsWithGoto: gated.startsWithGoto,
                  assertionCount: gated.assertionCount,
                  assertionSignature: gated.assertionSignature,
                };
                assertionsChanged = origWasCompiled && gated.assertionSignature !== origAssertSig;
                break;
              }
              const failedDiag = check.diagnostics.find((d) => d.status === 'fail');
              prevText = isTransitionRepair ? extracted : gated.body;
              failLabel = failedDiag?.failingStepTitle || failedDiag?.failingStepCategory || 'clean_check_failed';
              errMsg = failedDiag?.errorMessage || 'Candidate failed 2-run clean verification';
              if (failedDiag?.ariaSnapshot) failAria = failedDiag.ariaSnapshot;
            } finally {
              fs.rmSync(tmpSpec, { force: true });
            }
          }
        }

        if (acceptedRecord) {
          repairStats.accepted += 1;
          if (assertionsChanged) repairStats.assertionsChanged += 1;
          finalRecords.push(acceptedRecord);
        } else {
          // Keep original and count unreliable
          repairStats.unreliable += 1;
          finalRecords.push(rec);
        }
      }

      if (!(await running.healthCheck())) {
        throw new Error(`Clean app health check failed after repair for ${appName}`);
      }

      // 3. Emit final repaired <app>.spec.ts and recompute per-app counts
      let generatedCount = 0;
      let ungroundedTargets = 0;

      if (sourceManifest.arm === 'dsl') {
        const rawScripts: unknown[] = [];
        for (const rec of finalRecords) {
          if (rec.compiled && rec.steps) {
            rawScripts.push({
              id: rec.id,
              title: rec.title,
              requirement: rec.requirement,
              setup: rec.setup,
              steps: rec.steps,
            });
            ungroundedTargets += countDslUngroundedTargets(rec.steps, observed);
          } else {
            rawScripts.push(null);
            const r = rec.rejectReason || 'schema_invalid';
            rejectedByReason[r] = (rejectedByReason[r] ?? 0) + 1;
          }
        }
        const compiled = compileScriptsToSpec(app, rawScripts, fixtureImportPath);
        generatedCount = compiled.compiledCount;
        fs.writeFileSync(path.join(repairDir, `${appName}.spec.ts`), compiled.code, 'utf8');
      } else {
        const inputs: Array<{
          index: number;
          title: string;
          requirement: string;
          setup: string;
          rawOutput: string;
        }> = [];
        for (const rec of finalRecords) {
          if (rec.compiled && rec.body) {
            inputs.push({
              index: rec.index,
              title: rec.title,
              requirement: rec.requirement,
              setup: rec.setup,
              rawOutput: rec.body,
            });
          } else {
            const r = rec.rejectReason || 'syntax_error';
            rejectedByReason[r] = (rejectedByReason[r] ?? 0) + 1;
          }
        }
        const compiled = compileFreeformCasesToSpec(app, inputs, fixtureImportPath);
        generatedCount = compiled.compiledCount;
        ungroundedTargets = countFreeformUngroundedTargets(compiled.actionTargets, observed);
        fs.writeFileSync(path.join(repairDir, `${appName}.spec.ts`), compiled.code, 'utf8');
      }

      outScripts[appName] = finalRecords;
      perAppManifest[appName] = {
        requested: plan.cases.length > 0 ? plan.cases.length : MAX_PLAN_CASES,
        generated: generatedCount,
        rejected: sortRecord(rejectedByReason),
        ungroundedTargets,
        planFailures: plan.planFailures,
        ...(isV2 ? { casesWithTransition } : {}),
      };
    } finally {
      await running.stop();
    }
  }

  const manifest: SuiteManifest = {
    id: repairSuiteId,
    arm: sourceManifest.arm,
    ...(isV2 ? { agentVersion: 2 as const } : {}),
    author: sourceManifest.author,
    model: sourceManifest.model,
    modelDigest: meta.modelDigest,
    ollamaVersion: meta.ollamaVersion,
    gpu: meta.gpu,
    repair: true,
    seed: sourceManifest.seed,
    perApp: perAppManifest,
    repairStats,
    llm: llmTotals,
  };

  fs.writeFileSync(path.join(repairDir, 'plan.json'), `${JSON.stringify(outPlans, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(repairDir, 'scripts.json'), `${JSON.stringify(outScripts, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(repairDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return { suiteId: repairSuiteId, suiteDir: repairDir, manifest };
}
