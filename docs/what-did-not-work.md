# What Did Not Work (and Prompt Tuning Log)

All prompt tuning was performed strictly on the development app (`tasklist`) using clean-app metrics only (valid output rate, compile rate, kept rate, repair acceptance). No mutants were inspected or run during tuning.

## Prompt Iteration 1 (baseline prompts)
- **Prompts**: initial `prompts/plan.md`, `prompts/script-dsl.md`, `prompts/script-freeform.md`, `prompts/repair-dsl.md`, `prompts/repair-freeform.md`.
- **Numbers before -> after (`suites/generated/9b-*-s1/manifest.json`)**:
  - `9b-dsl-s1` (`tasklist`): `requested=10, generated=0, rejected={"plan_length_truncated":1}, planFailures=1, llm={calls:1, promptTokens:3296, outputTokens:1200, wallMs:44841}`.
  - `9b-freeform-s1` (`tasklist`): identical plan failure (`plan_length_truncated: 1`, `generated=0`).
  - `9b-dsl-s1-repair` / `9b-freeform-s1-repair`: `attempted=0, accepted=0, unreliable=0`.
- **What went wrong**: The planner pretty-printed JSON with verbose 3–4 sentence `goal` descriptions, hitting the fixed `num_predict: 1200` cap right before closing the 10th case. Also discovered `cli.ts matrix` did not `mkdirSync(resultDir)` when all suites had 0 compiled tests; fixed `src/cli.ts`.
- **Change for Iteration 2**: Tightened `prompts/plan.md` to ask for compact single-line JSON, titles <= 8 words, and 1-sentence goals <= 25 words.

## Prompt Iteration 2 (concise plan prompt)
- **Numbers (`results/tune-iter2/metrics.json`)**:
  - `9b-dsl-s1` (`tasklist`): `requested=9, generated=9, rejected={}, ungroundedTargets=4, broken=7, flaky=0, kept=2/9, holdoutFalseAlarms=0/10, llm={calls:10, promptTokens:28374, outputTokens:3410, wallMs:234700}`.
  - `9b-freeform-s1` (`tasklist`): `requested=9, generated=8, rejected={"gate_disallowed_member":1}, ungroundedTargets=0, broken=6, flaky=0, kept=2/9, holdoutFalseAlarms=0/10, llm={calls:10, promptTokens:27051, outputTokens:2030, wallMs:81677}`.
  - `9b-dsl-s1-repair` (`tasklist`): `kept=4/9, broken=5, repairStats={attempted:7, accepted:2, assertionsChanged:2, unreliable:5}`.
  - `9b-freeform-s1-repair` (`tasklist`): `kept=3/9, broken=5, repairStats={attempted:7, accepted:1, assertionsChanged:1, unreliable:6}`.
- **What went wrong (clean-app failures only)**:
  - DSL arm frequently misused `within` (setting `within` to the same role as the target or swapping parent/child roles) and attached `role: "textbox"` to `expectText` when asserting visible page text.
  - Free-form arm treated ARIA role names as CSS tags (`page.locator('status')`, `page.locator('combobox')`), used CSS `:has-text(...)` for `aria-label` buttons, asserted `<select>` `.toHaveValue()` with display labels instead of option values, and called `.all()` (rejected by gate).
  - Planner emitted 9 cases instead of 10.
- **Change for Iteration 3**: Clarified generic ARIA/Playwright rules in `script-dsl.md`, `script-freeform.md`, `repair-dsl.md`, `repair-freeform.md` (`within` is parent container only; omit `role` on `expectText` for general visible text; use `getByRole` instead of `locator('<aria-role>')` or `:has-text`; avoid `.all()`; ask planner for 10 cases).

## Prompt Iteration 3 (generic ARIA/Playwright clarifications — FINAL)
- **Numbers (`results/tune-iter3/metrics.json`, later re-recorded in `results/phase2-tasklist-clean/metrics.json`)**:
  - `9b-dsl-s1` (`tasklist`): `requested=10, generated=10, rejected={}, ungroundedTargets=0, broken=8, flaky=0, kept=2/10, holdoutFalseAlarms=0/10, llm={calls:11, promptTokens:31857, outputTokens:2688, wallMs:207704}`.
  - `9b-freeform-s1` (`tasklist`): `requested=10, generated=9, rejected={"gate_disallowed_member":1}, ungroundedTargets=0, broken=6, flaky=0, kept=3/10, holdoutFalseAlarms=0/15, llm={calls:11, promptTokens:30607, outputTokens:2471, wallMs:168475}`.
  - `9b-dsl-s1-repair` (`tasklist`): `requested=10, generated=10, rejected={}, ungroundedTargets=0, broken=4, flaky=0, kept=6/10, holdoutFalseAlarms=0/30, repairStats={attempted:8, accepted:4, assertionsChanged:4, unreliable:4}, llm={calls:24, promptTokens:65081, outputTokens:4341, wallMs:367207}`.
  - `9b-freeform-s1-repair` (`tasklist`): `requested=10, generated=9, rejected={"gate_disallowed_member":1}, ungroundedTargets=0, broken=3, flaky=0, kept=6/10, holdoutFalseAlarms=0/30, repairStats={attempted:7, accepted:3, assertionsChanged:2, unreliable:4}, llm={calls:23, promptTokens:62615, outputTokens:5168, wallMs:263959}`.
- **Summary**: DSL compile rate reached 10/10 with 0 ungrounded targets (down from 4); free-form compile rate reached 9/10 with 0 ungrounded targets; repair doubled kept tests on both arms (DSL 2->6/10, free-form 3->6/10) with 0 holdout false alarms. Remaining failures were model reasoning errors (arithmetic, initial state tracking, table cell naming) rather than prompt/format issues, so prompt tuning stopped at iteration 3 (within the 5-iteration budget) and prompts were locked before running `helpdesk` and `klinik`.

## Review fixes after iteration 3 (frozen code changed, repair suites regenerated)
The phase 2 review found problems in frozen code, so `src/` changed after the prompts were locked. The prompts did not change. What changed and why:
- **Repair prompts carried unfenced page text.** Playwright error messages quote page text and HTML, and that text reached the repair prompt outside the injection fence. The error is now wrapped in the same untrusted-data fence as the page snapshot.
- **Repair prompts were not stable across runs.** Errors contained retry counts such as `10 × locator resolved to`, which depend on machine load, so an offline replay on another machine would miss the cache. Counts are now replaced with `<N>`, and local paths (including folders with spaces) with `<PATH>`.
- **Free-form gate let destructive clicks through.** A destructive name held in a const, a CSS `:has-text(...)` or `text=` selector, `getByTitle`, `getByPlaceholder`, `filter({ hasText })`, `filter({ has })`, and `focus`/`check`/`pressSequentially` all passed the gate. The gate now checks every literal that selects the element. Known gap: a control reached only by position (`nth`, Tab then Enter) has no name to check.
- **The freeze never checked the mutant files.** `mutantsSha` was stored but not compared with the files. It is now checked against the sealed mutants with the same hash used when they were sealed (`find . -type f | sort | xargs cat | sha256sum`). The freeze also covers `suites/_shared`, sorts by code unit instead of locale (this changed `appsSha` with no app change), and refuses to overwrite itself.
- **Any HTTP 400 from Ollama was scored as a model context overflow.** Only a 400 that mentions the context is now; any other 400 stops the run and is not cached.
- **Explorer followed destructive links.** Links now follow the same destructive-name rule as buttons. Re-exploring all three apps gave byte-identical `explored/`.

Effect on the suites: offline replay of `9b-dsl-s1` and `9b-freeform-s1` was byte-identical (the stricter gate rejected nothing new). The two repair suites had to be regenerated because their prompts changed. Numbers (`results/phase2-tasklist-clean/metrics.json`, `tasklist`, clean app):
- `9b-dsl-s1-repair`: kept 5/10 (was 6/10), broken 5, holdoutFalseAlarms 0/25, repairStats={attempted:21, accepted:10, assertionsChanged:5, unreliable:11}.
- `9b-freeform-s1-repair`: kept 5/10 (was 6/10), broken 4, holdoutFalseAlarms 0/25, repairStats={attempted:19, accepted:5, assertionsChanged:3, unreliable:14}.
- Unchanged: `9b-dsl-s1` kept 2/10, `9b-freeform-s1` kept 3/10, `aria-control` 10/10, `aria-control-all` 25/25, `baseline` 10/10.
The prompts were not tuned to win back the lost repair.

## Linux CI failure after the phase 3 grid (frozen code changed, full rerun)
The first CI run on GitHub (ubuntu-latest) failed three unit tests that pass on Windows: the matrix and witness tests reported "Post-run health check failed" and the agent test got `ECONNRESET`. Logging on Linux showed the app server was still alive and the health check failed with `UND_ERR_SOCKET other side closed`.
- **Cause.** `src/matrix.ts` started Playwright with `spawnSync`, which blocks the event loop for the whole run. The app server closes idle keep-alive sockets after 5 s, but the blocked runner could not see that, so its next request went out on a closed socket. Windows hid the race.
- **Fix.** Playwright now runs through an async spawn (`spawnAsync` in `src/matrix.ts`); behaviour is otherwise unchanged. `test/review3.test.ts` checks that the event loop keeps running during a Playwright run (it ticked 0 times before the fix).
- **Also.** `npm run typecheck` checked the model-written suites, and some 4b and 2b free-form suites contain type errors. Those are the model's output and Playwright runs them without type checks, so `tsconfig.json` now covers our code (`src`, `tools`, `apps`, `test`, the baseline and the shared fixture) and not `suites/generated`.
- **Rerun.** This fix touched frozen code after mutant results were seen, so `frozen.json` was rewritten and the full grid was rerun from the committed suites (no generation, no prompt change). The stored run is now `results/phase3-grid-r2`; the first run, `phase3-grid`, is in git history at commit `4d2253a`.

## v2 agent development (app A, clean runs only)

All v2 prompt iterations were run strictly on `tasklist` against the clean app (filter + holdout, empty mutants folder), with `qwen3.5:9b`, seed 1, and `MAX_REPAIR_ATTEMPTS = 3`.

### v2 Prompt Iteration 1 (initial v2 prompts, optional `transition` key)
- **Prompts**: initial `prompts/plan-v2.md`, `prompts/script-dsl-v2.md`, `prompts/script-dsl-assert-v2.md`, `prompts/script-freeform-v2.md`, `prompts/script-freeform-assert-v2.md`, and `prompts/repair-*-v2.md`.
- **Numbers (`tasklist`, clean app)**:
  - `v2-9b-dsl-s1`: `generated=9/10`, `kept=2/10`, `broken=7`, `flaky=0`, `ungroundedTargets=0`, `casesWithTransition=0`, `holdoutFalseAlarms=0/10`.
  - `v2-9b-dsl-s1-repair`: `generated=10/10`, `kept=6/10`, `broken=4`, `flaky=0`, `ungroundedTargets=0`, `casesWithTransition=0`, `holdoutFalseAlarms=0/30`, `repairStats={attempted:8, accepted:4, assertionsChanged:2, unreliable:4}`.
  - `v2-9b-freeform-s1`: `generated=8/10`, `kept=3/10`, `broken=5`, `flaky=0`, `ungroundedTargets=2`, `casesWithTransition=0`, `holdoutFalseAlarms=0/15`.
  - `v2-9b-freeform-s1-repair`: `generated=8/10`, `kept=5/10`, `broken=3`, `flaky=0`, `ungroundedTargets=2`, `casesWithTransition=0`, `holdoutFalseAlarms=0/25`, `repairStats={attempted:7, accepted:2, assertionsChanged:1, unreliable:5}`.
- **What went wrong**: Because `transition` was `.optional()` in the plan JSON schema, Ollama's GBNF grammar made the key optional and `qwen3.5:9b` (`think: false`) omitted `"transition"` on all 10 cases (`casesWithTransition=0`), bypassing transition prefixes entirely. In DSL assertions, the model also passed `text` on `expectVisible` for `aria-label` buttons, used `expectChecked` on `button` targets, and miscounted filtered vs total rows in `expectCount`.
- **Change for Iteration 2**: Changed the plan schema's `transition` field to a required nullable union (`<transitionId> | null`) so the model must explicitly pick a transition ID or `null` on each case (still no forced count), updated `plan-v2.md` accordingly, and added generic ARIA/DSL rules for `expectVisible`/`expectHidden` `text`, `expectChecked` roles, and `expectCount` filtering.

### v2 Prompt Iteration 2 (nullable `transition` field + generic DSL assertion rules)
- **Numbers (`tasklist`, clean app)**:
  - `v2-9b-dsl-s1`: `generated=10/10`, `kept=4/10` (up from `2/10`), `broken=6`, `flaky=0`, `ungroundedTargets=0`, `casesWithTransition=8`, `holdoutFalseAlarms=0/20`.
  - `v2-9b-dsl-s1-repair`: `generated=10/10`, `kept=5/10` (down from `6/10`), `broken=5`, `flaky=0`, `ungroundedTargets=0`, `casesWithTransition=8`, `holdoutFalseAlarms=0/25`, `repairStats={attempted:6, accepted:1, assertionsChanged:1, unreliable:5}`.
  - `v2-9b-freeform-s1`: `generated=9/10`, `kept=3/10` (unchanged), `broken=6`, `flaky=0`, `ungroundedTargets=0`, `casesWithTransition=8`, `holdoutFalseAlarms=0/15`.
  - `v2-9b-freeform-s1-repair`: `generated=9/10`, `kept=5/10` (unchanged), `broken=4`, `flaky=0`, `ungroundedTargets=0`, `casesWithTransition=8`, `holdoutFalseAlarms=0/25`, `repairStats={attempted:7, accepted:2, assertionsChanged:2, unreliable:5}`.
- **What went wrong**: `casesWithTransition` jumped from 0 to 8 and ungrounded targets dropped to 0 on both arms, doubling un-repaired DSL kept tests (`2/10 -> 4/10`). However, two planned cases attached unrelated transition IDs to goals requiring different actions (making prefix-preserving repair impossible for those cases), DSL assertions repeatedly put table `aria-label` accessible names into `within.text` (which checks DOM inner text, matching 0 elements) and attached unrelated `cell` targets to `expectText`, and free-form assertions invented non-existent attributes (`aria-rowindex`, `aria-activedescendant`) and asserted `.not.toContainText(...)` on `<select>` comboboxes.
- **Change for Iteration 3**: Added generic guidance to `plan-v2.md` (only tie a case to a transition whose exact action and diff match the goal; never reuse a transition for a different goal), `script-dsl*-v2.md` / `repair-dsl*-v2.md` (never put `aria-label` or table/region accessible names in `within.text`; omit `target` on `expectText`/`expectNoText`; `role:"row"` includes header rows), and `script-freeform-assert-v2.md` / `repair-freeform-assert-v2.md` (only assert attributes/states present in the snapshot; do not assert `.not.toContainText` on `<select>`).

### v2 Prompt Iteration 3 (generic `within.text` / transition-matching / snapshot-only assertions — FINAL)
- **Numbers (`tasklist`, clean app)**:
  - `v2-9b-dsl-s1`: `generated=10/10`, `kept=2/10` (was `4/10` in iter 2; `2/10` in v1), `broken=8`, `flaky=0`, `ungroundedTargets=0`, `casesWithTransition=8`, `holdoutFalseAlarms=0/10`.
  - `v2-9b-dsl-s1-repair`: `generated=10/10`, `kept=7/10` (up from `5/10` in iter 2 and `5/10` in v1), `broken=3`, `flaky=0`, `ungroundedTargets=0`, `casesWithTransition=8`, `holdoutFalseAlarms=0/35`, `repairStats={attempted:8, accepted:5, assertionsChanged:5, unreliable:3}`.
  - `v2-9b-freeform-s1`: `generated=7/10`, `kept=3/10` (unchanged), `broken=4`, `flaky=0`, `ungroundedTargets=0`, `casesWithTransition=8`, `holdoutFalseAlarms=0/15`.
  - `v2-9b-freeform-s1-repair`: `generated=9/10`, `kept=5/10` (unchanged; matches v1 `5/10`), `broken=4`, `flaky=0`, `ungroundedTargets=0`, `casesWithTransition=8`, `holdoutFalseAlarms=0/25`, `repairStats={attempted:7, accepted:2, assertionsChanged:0, unreliable:5}`.
- **Summary**: Reached the 3-iteration prompt budget and stopped. On the clean dev app, `v2-9b-dsl-s1-repair` reached `7/10` kept tests (vs `5/10` in v1) with `0` ungrounded targets, `0/35` holdout false alarms, and `8/10` cases driven by deterministic explorer transitions; offline replay of all 4 suites matched `suites/generated/` byte-for-byte.

## v2 freeze written before the matrix could use it (27 Nov 2026)

`frozen-v2.json` was written (6fe52b1), then it turned out `node src/cli.ts matrix` always verified `frozen.json`, the v1 record, so
it refused to run v2 suites on held-out mutants. Opus added `--freeze <file>` to the `matrix` and `metrics` commands (default unchanged,
test in `test/review4.test.ts`) and refroze. No matrix run had happened and the D mutants were still sealed, so no result was seen
before the change.

## v2 measurement had to be restarted three times (27 Nov 2026)

No numbers were computed from any of these attempts; each was deleted unread.
1. The first start aborted in 3 seconds: two clones of the repo with their own `node_modules` were left in `.work/`, so Playwright
   loaded `@playwright/test` twice. The clones were removed.
2. The second run was cut by the tool's 2-hour limit for background commands. The matrix process survived but hung at 57 of 60
   suite/app pairs, most likely writing progress into a pipe whose reader had been killed. It was killed.
3. The third run overlapped for 50 minutes with a v1-on-D matrix started by the leftover script from attempt 2, in the same `.work/`
   folder. Baseline on tasklist lost 4 of 5 holdout repetitions and the completeness check refused the run; everything in that window
   also ran under double load with 3-second timeouts. Both runs were deleted and rerun one after the other, with output to a file.
The matrix has no lock against concurrent runs. Documented here rather than changed, because `src/` is frozen for v2.
