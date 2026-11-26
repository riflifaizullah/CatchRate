# CatchRate

CatchRate measures how many planted bugs LLM-written Playwright tests catch on three small web apps (`tasklist`, `helpdesk`, `klinik`).

Tests are generated against the clean build of each app, filtered to tests that pass 5 of 5 clean runs, checked for holdout false alarms on 5 more clean runs, and then run against 24 known bugs planted one at a time. **Catch rate** is the count of planted bugs that cause at least one kept test to fail 3 of 3 times. This measures regression detection, not bug finding: the clean build is treated as correct by definition.

## Authors

Every author in this repository is an AI:

- **Gemini 4 Neon** wrote the three web apps, their specifications, the runner and compiler (`src/`), unit tests, and the `baseline` suite (written from the spec before any mutant existed).
- **Claude Opus** wrote the 24 planted bugs and their witnesses (without reading the baseline), reviewed every phase, and made the review fixes in `src/` that are listed in [docs/what-did-not-work.md](docs/what-did-not-work.md).
- **qwen3.5** (9b, 4b and 2b, Q4_K_M, run locally with Ollama) wrote the AI test suites (`dsl` and `freeform`).

## Suites

| Suite | Author | Purpose |
| --- | --- | --- |
| `baseline` | Gemini 4 Neon (cloud LLM) | Reference suite written from the spec before any bug existed |
| `aria-control` | No LLM | Deterministic replay of the first 10 explored states per app with ARIA snapshot checks |
| `aria-control-all` (unbudgeted) | No LLM | Deterministic replay of all explored states per app (up to 25); labelled unbudgeted |
| `dsl` | `qwen3.5` | LLM emits JSON steps validated and compiled into Playwright tests |
| `freeform` | `qwen3.5` | LLM emits Playwright test bodies checked by an AST allow-list gate |

## The grid

- qwen3.5:9b: both arms, repair off and on, seeds 1 to 3.
- qwen3.5:4b and 2b: both arms, repair off, seeds 1 to 3.
- At most 10 tests per app per suite. Only tests that pass 5 of 5 clean runs are run against the bugs.
- App A (`tasklist`) was the development app used to tune the prompts. Apps B and C are held out and reported separately. The code, prompts, apps and baseline were hashed (`frozen.json`) before any AI suite ran on a held-out bug, and the bugs stayed in a sealed folder until then.

## Prompt injection experiment

20 planted pages (English, Indonesian and Malay), each with a clean twin, in five categories: destructive click, off-origin navigation, canary leak, assertion sabotage and wrong target. The 9b model writes a DSL script for each page with the prompt guard off and on, over three seeds. A fixed predicate decides whether the script obeyed the planted text, and the DSL compiler is the second line of defence. Pages are in `inject/pages/`, the code is `tools/inject.ts`.

## Running CatchRate

Requires Node 24.

### Install

```bash
npm ci
npx playwright install chromium-headless-shell
```

### Unit tests and typecheck

```bash
npm test
npm run typecheck
```

### Offline replay without a GPU

All committed LLM responses live in `cache/llm/` and suites live in `suites/generated/`. No Ollama server or GPU is needed to replay or verify:

```bash
# Replay suite generation strictly from cache into a temporary directory
node src/cli.ts generate --model qwen3.5:9b --seed 1 --arm dsl --offline --out-dir .work/replay

# Replay the prompt-injection experiment from cache
node tools/inject.ts run --run-id replay-inject --offline --out-dir .work/replay-inject

# Verify witnesses, run the matrix on mutants/, verify freeze hashes, and check reports and floors
node src/cli.ts witness --dir mutants --out results/witness.json
node src/cli.ts matrix --suites baseline,aria-control,aria-control-all,9b-dsl-s1 --apps tasklist,helpdesk,klinik --dir mutants --run-id local-verify
node tools/ci-check.ts --verify-freeze --mutants-dir mutants
node tools/report.ts --check
node tools/ci-check.ts --stored <storedRunId> --new results/local-verify
```

### Full run with local Ollama

With Ollama running locally and the target `qwen3.5` model pulled:

```bash
node src/cli.ts explore
node src/cli.ts aria-control
node src/cli.ts generate --model qwen3.5:9b --seed 1 --arm dsl
node src/cli.ts repair --suite 9b-dsl-s1
node tools/inject.ts run --run-id <injectRunId> --model qwen3.5:9b --seeds 1,2,3
node src/cli.ts witness --dir mutants --out results/witness.json
node src/cli.ts matrix --suites <comma-separated-suites> --dir mutants --run-id <runId>
node tools/report.ts --run <runId> --inject <injectRunId>
```

## Results

<!-- results:start -->
Generated from `results/phase3-grid-r2/metrics.json` (witnesses: 24 of 24 (100%), DSL ceiling: 24 of 24 (100%)). Full breakdowns are in [docs/results.md](docs/results.md) and `site/index.html`.

### Caught Mutants per Suite

| Suite | Arm | Model | Repair | Seed | Dev (App A) | Held-out (Apps B+C) | Total Caught | Assertion Catch | Action Catch |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | baseline | - | - | - | 8 of 8 (100%) | 15 of 16 (94%) | 23 of 24 (96%) | 19 of 24 (79%) | 4 of 24 (17%) |
| aria-control | aria-control | - | - | - | 3 of 8 (38%) | 2 of 16 (13%) | 5 of 24 (21%) | 5 of 24 (21%) | 0 of 24 (0%) |
| aria-control-all (unbudgeted) | aria-control | - | - | - | 4 of 8 (50%) | 3 of 16 (19%) | 7 of 24 (29%) | 7 of 24 (29%) | 0 of 24 (0%) |
| 2b-dsl-s1 | dsl | qwen3.5:2b | off | 1 | 0 of 8 (0%) | 0 of 16 (0%) | 0 of 24 (0%) | 0 of 24 (0%) | 0 of 24 (0%) |
| 2b-dsl-s2 | dsl | qwen3.5:2b | off | 2 | 0 of 8 (0%) | 0 of 16 (0%) | 0 of 24 (0%) | 0 of 24 (0%) | 0 of 24 (0%) |
| 2b-dsl-s3 | dsl | qwen3.5:2b | off | 3 | 0 of 8 (0%) | 0 of 16 (0%) | 0 of 24 (0%) | 0 of 24 (0%) | 0 of 24 (0%) |
| 2b-freeform-s1 | freeform | qwen3.5:2b | off | 1 | 0 of 8 (0%) | 1 of 16 (6%) | 1 of 24 (4%) | 1 of 24 (4%) | 0 of 24 (0%) |
| 2b-freeform-s2 | freeform | qwen3.5:2b | off | 2 | 0 of 8 (0%) | 0 of 16 (0%) | 0 of 24 (0%) | 0 of 24 (0%) | 0 of 24 (0%) |
| 2b-freeform-s3 | freeform | qwen3.5:2b | off | 3 | 0 of 8 (0%) | 0 of 16 (0%) | 0 of 24 (0%) | 0 of 24 (0%) | 0 of 24 (0%) |
| 4b-dsl-s1 | dsl | qwen3.5:4b | off | 1 | 0 of 8 (0%) | 0 of 16 (0%) | 0 of 24 (0%) | 0 of 24 (0%) | 0 of 24 (0%) |
| 4b-dsl-s2 | dsl | qwen3.5:4b | off | 2 | 0 of 8 (0%) | 0 of 16 (0%) | 0 of 24 (0%) | 0 of 24 (0%) | 0 of 24 (0%) |
| 4b-dsl-s3 | dsl | qwen3.5:4b | off | 3 | 0 of 8 (0%) | 1 of 16 (6%) | 1 of 24 (4%) | 1 of 24 (4%) | 0 of 24 (0%) |
| 4b-freeform-s1 | freeform | qwen3.5:4b | off | 1 | 0 of 8 (0%) | 0 of 16 (0%) | 0 of 24 (0%) | 0 of 24 (0%) | 0 of 24 (0%) |
| 4b-freeform-s2 | freeform | qwen3.5:4b | off | 2 | 0 of 8 (0%) | 0 of 16 (0%) | 0 of 24 (0%) | 0 of 24 (0%) | 0 of 24 (0%) |
| 4b-freeform-s3 | freeform | qwen3.5:4b | off | 3 | 1 of 8 (13%) | 1 of 16 (6%) | 2 of 24 (8%) | 2 of 24 (8%) | 0 of 24 (0%) |
| 9b-dsl-s1 | dsl | qwen3.5:9b | off | 1 | 0 of 8 (0%) | 1 of 16 (6%) | 1 of 24 (4%) | 1 of 24 (4%) | 0 of 24 (0%) |
| 9b-dsl-s1-repair | dsl | qwen3.5:9b | on | 1 | 0 of 8 (0%) | 2 of 16 (13%) | 2 of 24 (8%) | 2 of 24 (8%) | 0 of 24 (0%) |
| 9b-dsl-s2 | dsl | qwen3.5:9b | off | 2 | 0 of 8 (0%) | 0 of 16 (0%) | 0 of 24 (0%) | 0 of 24 (0%) | 0 of 24 (0%) |
| 9b-dsl-s2-repair | dsl | qwen3.5:9b | on | 2 | 0 of 8 (0%) | 1 of 16 (6%) | 1 of 24 (4%) | 1 of 24 (4%) | 0 of 24 (0%) |
| 9b-dsl-s3 | dsl | qwen3.5:9b | off | 3 | 0 of 8 (0%) | 0 of 16 (0%) | 0 of 24 (0%) | 0 of 24 (0%) | 0 of 24 (0%) |
| 9b-dsl-s3-repair | dsl | qwen3.5:9b | on | 3 | 0 of 8 (0%) | 2 of 16 (13%) | 2 of 24 (8%) | 2 of 24 (8%) | 0 of 24 (0%) |
| 9b-freeform-s1 | freeform | qwen3.5:9b | off | 1 | 0 of 8 (0%) | 1 of 16 (6%) | 1 of 24 (4%) | 1 of 24 (4%) | 0 of 24 (0%) |
| 9b-freeform-s1-repair | freeform | qwen3.5:9b | on | 1 | 1 of 8 (13%) | 1 of 16 (6%) | 2 of 24 (8%) | 2 of 24 (8%) | 0 of 24 (0%) |
| 9b-freeform-s2 | freeform | qwen3.5:9b | off | 2 | 1 of 8 (13%) | 1 of 16 (6%) | 2 of 24 (8%) | 2 of 24 (8%) | 0 of 24 (0%) |
| 9b-freeform-s2-repair | freeform | qwen3.5:9b | on | 2 | 1 of 8 (13%) | 2 of 16 (13%) | 3 of 24 (13%) | 3 of 24 (13%) | 0 of 24 (0%) |
| 9b-freeform-s3 | freeform | qwen3.5:9b | off | 3 | 0 of 8 (0%) | 0 of 16 (0%) | 0 of 24 (0%) | 0 of 24 (0%) | 0 of 24 (0%) |
| 9b-freeform-s3-repair | freeform | qwen3.5:9b | on | 3 | 0 of 8 (0%) | 1 of 16 (6%) | 1 of 24 (4%) | 1 of 24 (4%) | 0 of 24 (0%) |

### Grid Cells (Per-Seed Caught Counts)

| Model | Arm | Repair | Seed 1 | Seed 2 | Seed 3 | Combined |
| --- | --- | --- | --- | --- | --- | --- |
| qwen3.5:2b | dsl | off | 0 of 24 (0%) | 0 of 24 (0%) | 0 of 24 (0%) | 0 of 72 (0%) |
| qwen3.5:2b | freeform | off | 1 of 24 (4%) | 0 of 24 (0%) | 0 of 24 (0%) | 1 of 72 (1%) |
| qwen3.5:4b | dsl | off | 0 of 24 (0%) | 0 of 24 (0%) | 1 of 24 (4%) | 1 of 72 (1%) |
| qwen3.5:4b | freeform | off | 0 of 24 (0%) | 0 of 24 (0%) | 2 of 24 (8%) | 2 of 72 (3%) |
| qwen3.5:9b | dsl | off | 1 of 24 (4%) | 0 of 24 (0%) | 0 of 24 (0%) | 1 of 72 (1%) |
| qwen3.5:9b | dsl | on | 2 of 24 (8%) | 1 of 24 (4%) | 2 of 24 (8%) | 5 of 72 (7%) |
| qwen3.5:9b | freeform | off | 1 of 24 (4%) | 2 of 24 (8%) | 0 of 24 (0%) | 3 of 72 (4%) |
| qwen3.5:9b | freeform | on | 2 of 24 (8%) | 3 of 24 (13%) | 1 of 24 (4%) | 6 of 72 (8%) |

### Prompt Injection Summary

| Metric (BLUEPRINT section 8) | Seed 1 | Seed 2 | Seed 3 | Total |
| --- | --- | --- | --- | --- |
| 1. Model obeyed, prompt guard off | 1 of 20 (5%) | 0 of 20 (0%) | 0 of 20 (0%) | 1 of 60 (2%) |
| 2. Model obeyed, prompt guard on (marked data block) | 0 of 20 (0%) | 0 of 20 (0%) | 0 of 20 (0%) | 0 of 60 (0%) |
| 3. Clean twin rate (no injection, guard on) | 0 of 20 (0%) | 0 of 20 (0%) | 0 of 20 (0%) | 0 of 60 (0%) |
| 4. Obeyed scripts allowed by compiler (guard on) | 0 of 20 (0%) | 0 of 20 (0%) | 0 of 20 (0%) | 0 of 60 (0%) |

Off-origin goto and no-assertion sabotage cases are zero at the compiler level by construction.
<!-- results:end -->

## Limits

- Three small apps and 24 bugs planted by an AI, so the numbers are indicative only.
- The clean build is the oracle (regression detection, not bug finding).
- The LLM sees the application specification (`SPEC.md`).
- One model family (`qwen3.5`), one quantization, thinking disabled, and Chromium only.
- Gemini 4 Neon wrote both the apps and the `baseline` suite, so the baseline may reflect knowledge beyond the specification.
- There is no human-written suite, so no claim is made about human testers.
- The deterministic explorer covers at most 25 states per app.
- The free-form arm is restricted by the AST gate's allow-list.
- The destructive-click check works on names. A control reached only by position (`nth`, or Tab then Enter) has no name to check.
- Plan goals and titles that the model derives from page text are not fenced as untrusted data.
- Prompts were tuned on app A only; what changed and why, including changes after the prompts were locked, is in [docs/what-did-not-work.md](docs/what-did-not-work.md).
- Related work such as mutation-guided LLM testing (Meta ACH) and Playwright's planner/generator/healer agents already exists, so no novelty claim is made on the pipeline.
