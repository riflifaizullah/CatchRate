import fs from 'node:fs';
import path from 'node:path';
import type { Reporter, TestCase, TestError, TestResult, TestStep } from '@playwright/test/reporter';

export type FailKind = 'assert' | 'action' | 'other' | null;
export type RawPhase = 'filter' | 'holdout' | 'mutant';

export interface RawRow {
  suite: string;
  app: string;
  test: string;
  variant: string;
  phase: RawPhase;
  rep: number;
  status: 'pass' | 'fail';
  failKind: FailKind;
  ms: number;
}

function findDeepestFailingStep(steps: TestStep[]): TestStep | null {
  let found: TestStep | null = null;
  for (const step of steps) {
    const childFail = step.steps.length > 0 ? findDeepestFailingStep(step.steps) : null;
    if (childFail) {
      found = childFail;
    } else if (step.error) {
      found = step;
    }
  }
  return found;
}

export function classifyFailKind(result: Pick<TestResult, 'status' | 'steps'>): FailKind {
  if (result.status === 'passed') return null;

  // Exclude fixture/hook teardown steps when a test body step failed
  const bodySteps = result.steps.filter((s) => s.category !== 'hook');
  const failingStep = findDeepestFailingStep(bodySteps) ?? findDeepestFailingStep(result.steps);
  if (!failingStep) return 'other';

  if (failingStep.category === 'expect') return 'assert';
  if (failingStep.category === 'pw:api') return 'action';
  return 'other';
}

export interface RepairDiagRow {
  test: string;
  status: 'pass' | 'fail';
  failingStepTitle: string | null;
  failingStepCategory: string | null;
  errorMessage: string | null;
  ariaSnapshot: string | null;
}

export default class CatchRateReporter implements Reporter {
  private readonly rawLogPath: string;
  private readonly errorLogPath: string;
  private readonly repairDiagLogPath: string;
  private readonly suite: string;
  private readonly app: string;
  private readonly variant: string;
  private readonly phase: RawPhase;
  private readonly rep: number;

  constructor() {
    this.rawLogPath = process.env.CATCHRATE_RAW_LOG || '';
    this.errorLogPath = process.env.CATCHRATE_ERROR_LOG || '';
    this.repairDiagLogPath = process.env.CATCHRATE_REPAIR_DIAG_LOG || '';
    this.suite = process.env.CATCHRATE_SUITE || 'unknown';
    this.app = process.env.CATCHRATE_APP || 'unknown';
    this.variant = process.env.CATCHRATE_VARIANT || 'clean';
    const rawPhase = process.env.CATCHRATE_PHASE || 'filter';
    this.phase = rawPhase === 'holdout' || rawPhase === 'mutant' ? rawPhase : 'filter';
    this.rep = Number.parseInt(process.env.CATCHRATE_REP || '1', 10) || 1;
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    if (this.rawLogPath) {
      fs.mkdirSync(path.dirname(this.rawLogPath), { recursive: true });
      const row: RawRow = {
        suite: this.suite,
        app: this.app,
        test: test.title,
        variant: this.variant,
        phase: this.phase,
        rep: this.rep + test.repeatEachIndex,
        status: result.status === 'passed' ? 'pass' : 'fail',
        failKind: classifyFailKind(result),
        ms: Math.round(result.duration),
      };
      fs.appendFileSync(this.rawLogPath, `${JSON.stringify(row)}\n`, 'utf8');
    }

    if (this.repairDiagLogPath) {
      fs.mkdirSync(path.dirname(this.repairDiagLogPath), { recursive: true });
      const bodySteps = result.steps.filter((s) => s.category !== 'hook');
      const failingStep = findDeepestFailingStep(bodySteps) ?? findDeepestFailingStep(result.steps);
      const snapAttachment = result.attachments.find((a) => a.name === 'failure-aria-snapshot');
      const ariaSnapshot = snapAttachment?.body ? snapAttachment.body.toString('utf8') : null;
      const errMsg = failingStep?.error?.message ?? result.error?.message ?? null;
      const diag: RepairDiagRow = {
        test: test.title,
        status: result.status === 'passed' ? 'pass' : 'fail',
        failingStepTitle: failingStep?.title ?? null,
        failingStepCategory: failingStep?.category ?? null,
        errorMessage: errMsg,
        ariaSnapshot,
      };
      fs.appendFileSync(this.repairDiagLogPath, `${JSON.stringify(diag)}\n`, 'utf8');
    }
  }

  onError(error: TestError): void {
    if (!this.errorLogPath) return;
    fs.mkdirSync(path.dirname(this.errorLogPath), { recursive: true });
    fs.appendFileSync(
      this.errorLogPath,
      `${JSON.stringify({ message: error.message || String(error), stack: error.stack || '' })}\n`,
      'utf8',
    );
  }
}
