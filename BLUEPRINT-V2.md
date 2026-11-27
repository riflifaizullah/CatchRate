# CatchRate v2 blueprint

Status: approved by Rifli on 26 Nov 2026 ("keep the v1 result, start v2 with its improvements, publish after v2's result").
v1 is tag `v1` (commit 3d6252d, run `results/phase3-grid-r2`). Its code, suites and numbers are never edited. Everything in
`BLUEPRINT.md` still holds unless this file says otherwise.

## 1. Why v2

From `results/phase3-grid-r2/metrics.json`:
1. **Broken tests.** 9b kept 7 to 11 of 30 tests without repair, 14 to 19 of 30 with it. The rest fail on the clean app, mostly because
   the model guesses element names it never saw.
2. **Shallow tests.** 9b-dsl-s1-repair kept 19 tests and caught 2 of 24. No AI suite caught a single mutant by an action failure, and
   assertions mostly check static page content.

## 2. What changes (agent only)

The benchmark does not change: apps A to C, the 24 mutants, the baseline, scoring rules, matrix runner, budgets and timeouts stay as in
v1. v2 changes how the agent writes tests.

1. **Grounded targets (DSL arm).** The scripter's JSON schema replaces free `role` + `name` with `target`, a closed enum of
   `"<role>: <name>"` strings taken from the explored snapshots (`extractObservedTargets`). A pure function maps the v2 script back to
   the v1 DSL before `dsl.ts` compiles it, so the compiler and every v1 script stay byte-identical. `within` gets the same treatment.
   Free-form arm: the same target list goes into the prompt; nothing is enforced.
2. **Explorer drives, model asserts.** A pure function derives *transitions* from `states.json`: a state whose actions extend another
   state's actions by one step, with a line-level ARIA diff (lines added, lines removed, capped by bytes, deterministic order). The
   planner sees a compact transition index and may tie a case to a transition id. For such a case the action steps are generated
   deterministically from the explorer's recorded actions (setup, goto, click, fill, select, submit), and the model writes only the
   assertions that come after, given the diff. Cases without a transition work as in v1. Counted per suite: cases tied to a transition.
3. **Repair:** `MAX_REPAIR_ATTEMPTS` 2 to 3. Repair may not touch generated action prefixes.
4. **Control plus AI.** Reported, not a new run: for each AI suite, mutants caught by `aria-control` OR the suite, per app. This answers
   "does the AI add anything on top of the script". No new budget claim: it is labelled as two suites combined (20 tests).

Nothing in prompts or `src/` may name an app, a page, a label or a mutant. Generic wording only. The reviewer checks every diff for this.

## 3. Fresh held-out app D

Apps B and C were seen during v1, so they are no longer a clean holdout. v2 adds app D, `kedai`, a small shop checkout
(no login, English, server-rendered, same conventions as `apps/helpdesk`: `node:http`, port 0, `READY <port>`, session cookie,
in-memory state, fixed clock and ids, in-page confirm dialog). Suggested features: product list with search and category filter,
cart with quantity and remove, coupon code with validation, shipping choice, totals with rounding, place order, order confirmation
and history. `SPEC.md` has 12 numbered requirements. `app.json` lists setups and destructive exemptions as for the other apps.

Order, as in v1 section 9:
1. The implementer writes app D, SPEC and app.json, the cloud LLM writes baseline D (10 tests), and baseline D is frozen.
2. The reviewer writes 8 mutants for D with witnesses, without opening baseline D, sealed in `../CatchRate-sealed/v2/`, hash recorded here.
3. D mutants stay sealed until every v2 suite and the v1-on-D suites are generated and `frozen-v2.json` is written.

Reported groups: dev A (8), seen held-out B+C (16), fresh held-out D (8). The headline v2 claim uses D, and D is small, so it is
indicative only.

## 4. Grid

- **v2:** 9b, {dsl, freeform} x {repair off, on} x seeds 1 to 3 = 12 suites, ids `v2-9b-<arm>-s<seed>[-repair]`, on apps A to D.
- **v1 on D:** the v1 agent (tag `v1`, run from `.work/v1` with app D copied in) generates the same 12 configurations for D only,
  so v1 and v2 can be compared on an app neither was tuned on. Ids `9b-<arm>-s<seed>[-repair]` extended with D.
- Baseline D, aria-control and aria-control-all on D.
- Cut order if late: v1-on-D repair-off suites, then v2 4b (not planned unless time remains).

## 5. Freeze and CI

- `frozen-v2.json`, same fields as `frozen.json` plus D. `frozen.json` stays as the v1 record. The freeze CLI takes an output path.
- Metrics: mutant count and app groups come from data, not the constant 24. ci-check's witness rule becomes "all mutants witnessed".
- CI on main after v2: unit tests, typecheck, witnesses 32 of 32, matrix of baseline + control + v2 9b DSL suites on A to D, verify
  `frozen-v2.json`, report check, ci-check against the stored v2 run. v1 stays reproducible from tag `v1`.
- README and site show v1 and v2 side by side, both rendered from metrics files.

## 6. Phases (the reviewer runs each gate from a clean state)

1. **App D + baseline D** (implementer). Gate: unit tests pass, baseline D clean 5/5, explorer runs on D, no file outside `apps/kedai`,
   `suites/baseline/kedai.spec.ts`, its FROZEN entry and tests changes.
2. **Mutants D** (reviewer), sealed. Gate: witnesses 8 of 8 (clean 5/5, mutant 5/5) via `witness --dir`.
3. **Agent v2** (implementer), developed on app A only, tests first for every pure part (target mapping, transition derivation and diff,
   action-prefix generation, union metric, data-driven groups). Gate: unit tests, end to end on A, replay from cache with Ollama
   blocked gives identical suites, no app-specific text in the diff.
4. **Measure** (reviewer + implementer). Generate v2 grid and v1-on-D, write `frozen-v2.json`, unseal D, run matrix, render report, CI green.
   Then Rifli decides about going public.

## 7. Change log

- 26 Nov 2026: written after the v1 results; approved by Rifli the same day.
- 26 Nov 2026: phase 1 gate passed (35a27b4). Phase 2: 8 D mutants written from SPEC.md and server.ts, baseline D not opened,
  sealed in `../CatchRate-sealed/v2/`. edits.mjs sha256 e9f4f62268ea024af506f70d4db1e0662f65c091c194b8ebc4034e14b4089ac5, mutant files
  (hashMutantFiles) 51f1a8a32944060cd6ca905f215bd6c35c696915587a9d5e072b0d6fe68d7711. Witnesses 8 of 8. D-08's first witness had one
  step (DSL minimum is 2); a leading `expectText` was added to the witness, the edit was not changed.
- 27 Nov 2026: phase 3 gate passed (523a4e2): 90 of 90 tests, offline replay identical for the 4 tasklist v2 suites, clean-run numbers
  reproduced. All failing v2 tests on tasklist fail on a model-written assertion, none on a generated action prefix.
