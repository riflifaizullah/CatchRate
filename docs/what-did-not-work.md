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
