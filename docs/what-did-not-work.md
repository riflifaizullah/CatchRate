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
