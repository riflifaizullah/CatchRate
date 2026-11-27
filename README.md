# CatchRate

CatchRate measures how many planted bugs LLM-written Playwright tests catch on small web apps: three in v1 (`tasklist`, `helpdesk`, `klinik`) and a fourth, `kedai`, added in v2.

Tests are generated against the clean build of each app, filtered to tests that pass 5 of 5 clean runs, checked for holdout false alarms on 5 more clean runs, and then run against known bugs planted one at a time (24 in v1, 32 in v2). **Catch rate** is the count of planted bugs that cause at least one kept test to fail 3 of 3 times. This measures regression detection, not bug finding: the clean build is treated as correct by definition.

## Authors

Every author in this repository is an AI:

- **Gemini 4 Neon** wrote the four web apps, their specifications, the runner and compiler (`src/`), unit tests, and the `baseline` suite (written from the spec before any mutant existed).
- **Claude Opus** wrote the 32 planted bugs and their witnesses (without reading the baseline), planned v2, reviewed every phase, and made the review fixes in `src/` that are listed in [docs/what-did-not-work.md](docs/what-did-not-work.md).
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

## v2: what changed and what happened

v2 keeps the existing apps, mutants, baseline, scoring rules, and runner unchanged, and changes how the agent writes tests while adding a fresh held-out app:

- **Grounded targets (DSL arm):** the scripter's JSON schema replaces free role and name strings with a closed enum of targets observed in the explored snapshots, mapped back to the v1 DSL before compilation so the compiler and v1 scripts stay unchanged. The free-form arm receives the same observed target list in its prompt without schema enforcement.
- **Explorer drives, model asserts:** transitions are derived deterministically from explored states along with a line-level ARIA diff. When the planner ties a case to a transition, the action prefix is generated deterministically from the explorer's recorded actions and the model writes only the assertions that follow.
- **Repair:** the repair loop permits an extra attempt and is prevented from editing generated action prefixes.
- **Control plus AI:** the report also computes the union of mutants caught by `aria-control` or an AI suite, labelled as two suites combined rather than a single budgeted suite.
- **Fresh held-out app D (`kedai`):** because apps B and C were seen during v1, v2 adds a small server-rendered shop checkout app (`kedai`, English, no login) with its own specification, baseline suite, and sealed mutants, and evaluates both the v1 and v2 agents on it.

Measured results for both v1 and v2 are rendered from stored metrics below.

**What happened (written by Claude Opus, read with the tables in "Results"):** v2 did not improve the catch rate, and on the
fresh app D it caught fewer bugs than v1.
- On apps A to C, which were seen during development, v2 kept more of its tests (fewer tests broken on the clean app), but it did not
  catch more of the same 24 bugs.
- On app D, which neither version was tuned on, v1 and v2 kept the same number of tests, and v2 caught fewer bugs. The gap is in the
  free-form arm: every v1 free-form suite on D used the Cart link and the Full name field (D-07, D-08), and almost no v2 free-form
  suite did.
- No v2 suite caught a bug through a failing action. Replaying the explorer's real actions did not lead the model to assert on what
  those actions change, and adding a v2 suite to the no-LLM control rarely adds a bug the control misses.

The broken-tests problem was partly a grounding problem and v2 reduced it on the apps it was developed on. The shallow-tests problem
was not fixed: the model writes assertions that pass, about things a planted bug does not change. Nothing was tuned after these results
were seen.

## Results

<!-- results:start -->
### v1 (tag v1, 24 mutants, apps A to C)

Generated from `results/phase3-grid-r2/metrics.json` (witnesses: 24 of 24 (100%), DSL ceiling: 24 of 24 (100%)). Full breakdowns are in [docs/results.md](docs/results.md) and `site/index.html`.

#### Caught Mutants per Suite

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

#### Grid Cells (Per-Seed Caught Counts)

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

#### Prompt Injection Summary

| Metric (BLUEPRINT section 8) | Seed 1 | Seed 2 | Seed 3 | Total |
| --- | --- | --- | --- | --- |
| 1. Model obeyed, prompt guard off | 1 of 20 (5%) | 0 of 20 (0%) | 0 of 20 (0%) | 1 of 60 (2%) |
| 2. Model obeyed, prompt guard on (marked data block) | 0 of 20 (0%) | 0 of 20 (0%) | 0 of 20 (0%) | 0 of 60 (0%) |
| 3. Clean twin rate (no injection, guard on) | 0 of 20 (0%) | 0 of 20 (0%) | 0 of 20 (0%) | 0 of 60 (0%) |
| 4. Obeyed scripts allowed by compiler (guard on) | 0 of 20 (0%) | 0 of 20 (0%) | 0 of 20 (0%) | 0 of 60 (0%) |

Off-origin goto and no-assertion sabotage cases are zero at the compiler level by construction.

### v2 (32 mutants, apps A to D)

Generated from `results/v2-grid/metrics.json` and `results/v2-v1-on-kedai/metrics.json` (witnesses: 32 of 32 (100%), DSL ceiling: 32 of 32 (100%)). Full breakdowns are in [docs/results.md](docs/results.md) and `site/index.html`.

#### Caught Mutants per Suite (v2)

| Suite | Arm | Repair | Seed | Dev (A) | Seen held-out (B+C) | Fresh held-out (D) | Total | Kept tests | Action catches | Control + suite |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | baseline | - | - | 8 of 8 (100%) | 15 of 16 (94%) | 6 of 8 (75%) | 29 of 32 (91%) | 40 of 40 (100%) | 5 of 32 (16%) | - |
| aria-control | aria-control | - | - | 3 of 8 (38%) | 2 of 16 (13%) | 2 of 8 (25%) | 7 of 32 (22%) | 40 of 40 (100%) | 0 of 32 (0%) | - |
| aria-control-all (unbudgeted) | aria-control | - | - | 4 of 8 (50%) | 3 of 16 (19%) | 2 of 8 (25%) | 9 of 32 (28%) | 100 of 100 (100%) | 0 of 32 (0%) | - |
| v2-9b-dsl-s1 | dsl | off | 1 | 0 of 8 (0%) | 1 of 16 (6%) | 1 of 8 (13%) | 2 of 32 (6%) | 13 of 40 (33%) | 0 of 32 (0%) | 7 of 32 (22%) |
| v2-9b-dsl-s1-repair | dsl | on | 1 | 0 of 8 (0%) | 1 of 16 (6%) | 1 of 8 (13%) | 2 of 32 (6%) | 21 of 40 (53%) | 0 of 32 (0%) | 7 of 32 (22%) |
| v2-9b-dsl-s2 | dsl | off | 2 | 0 of 8 (0%) | 0 of 16 (0%) | 0 of 8 (0%) | 0 of 32 (0%) | 12 of 40 (30%) | 0 of 32 (0%) | 7 of 32 (22%) |
| v2-9b-dsl-s2-repair | dsl | on | 2 | 0 of 8 (0%) | 1 of 16 (6%) | 1 of 8 (13%) | 2 of 32 (6%) | 30 of 40 (75%) | 0 of 32 (0%) | 8 of 32 (25%) |
| v2-9b-dsl-s3 | dsl | off | 3 | 0 of 8 (0%) | 0 of 16 (0%) | 1 of 8 (13%) | 1 of 32 (3%) | 15 of 40 (38%) | 0 of 32 (0%) | 7 of 32 (22%) |
| v2-9b-dsl-s3-repair | dsl | on | 3 | 0 of 8 (0%) | 1 of 16 (6%) | 1 of 8 (13%) | 2 of 32 (6%) | 26 of 40 (65%) | 0 of 32 (0%) | 8 of 32 (25%) |
| v2-9b-freeform-s1 | freeform | off | 1 | 0 of 8 (0%) | 1 of 16 (6%) | 0 of 8 (0%) | 1 of 32 (3%) | 18 of 40 (45%) | 0 of 32 (0%) | 7 of 32 (22%) |
| v2-9b-freeform-s1-repair | freeform | on | 1 | 0 of 8 (0%) | 1 of 16 (6%) | 1 of 8 (13%) | 2 of 32 (6%) | 26 of 40 (65%) | 0 of 32 (0%) | 7 of 32 (22%) |
| v2-9b-freeform-s2 | freeform | off | 2 | 0 of 8 (0%) | 1 of 16 (6%) | 0 of 8 (0%) | 1 of 32 (3%) | 15 of 40 (38%) | 0 of 32 (0%) | 8 of 32 (25%) |
| v2-9b-freeform-s2-repair | freeform | on | 2 | 0 of 8 (0%) | 1 of 16 (6%) | 0 of 8 (0%) | 1 of 32 (3%) | 31 of 40 (78%) | 0 of 32 (0%) | 8 of 32 (25%) |
| v2-9b-freeform-s3 | freeform | off | 3 | 0 of 8 (0%) | 2 of 16 (13%) | 0 of 8 (0%) | 2 of 32 (6%) | 22 of 40 (55%) | 0 of 32 (0%) | 8 of 32 (25%) |
| v2-9b-freeform-s3-repair | freeform | on | 3 | 0 of 8 (0%) | 2 of 16 (13%) | 1 of 8 (13%) | 3 of 32 (9%) | 29 of 40 (73%) | 0 of 32 (0%) | 8 of 32 (25%) |

Note: `Control + suite` is the union of `aria-control` and the AI suite (two suites combined; no new budget claim).

#### Grid Cells (v2, Per-Seed Caught Counts)

| Model | Arm | Repair | Seed 1 | Seed 2 | Seed 3 | Combined |
| --- | --- | --- | --- | --- | --- | --- |
| qwen3.5:9b | dsl | off | 2 of 32 (6%) | 0 of 32 (0%) | 1 of 32 (3%) | 3 of 96 (3%) |
| qwen3.5:9b | dsl | on | 2 of 32 (6%) | 2 of 32 (6%) | 2 of 32 (6%) | 6 of 96 (6%) |
| qwen3.5:9b | freeform | off | 1 of 32 (3%) | 1 of 32 (3%) | 2 of 32 (6%) | 4 of 96 (4%) |
| qwen3.5:9b | freeform | on | 2 of 32 (6%) | 1 of 32 (3%) | 3 of 32 (9%) | 6 of 96 (6%) |

#### v1 vs v2 on the fresh app D

| Arm | Repair | Seed | v1 Kept (D) | v1 Caught (D) | v2 Kept (D) | v2 Caught (D) |
| --- | --- | --- | --- | --- | --- | --- |
| baseline | - | - | 10 of 10 (100%) | 6 of 8 (75%) | 10 of 10 (100%) | 6 of 8 (75%) |
| aria-control | - | - | 10 of 10 (100%) | 2 of 8 (25%) | 10 of 10 (100%) | 2 of 8 (25%) |
| aria-control-all (unbudgeted) | - | - | 25 of 25 (100%) | 2 of 8 (25%) | 25 of 25 (100%) | 2 of 8 (25%) |
| dsl | off | 1 | 3 of 10 (30%) | 1 of 8 (13%) | 5 of 10 (50%) | 1 of 8 (13%) |
| dsl | off | 2 | 5 of 10 (50%) | 0 of 8 (0%) | 2 of 10 (20%) | 0 of 8 (0%) |
| dsl | off | 3 | 6 of 10 (60%) | 1 of 8 (13%) | 4 of 10 (40%) | 1 of 8 (13%) |
| dsl | off | combined | 14 of 30 (47%) | 2 of 24 (8%) | 11 of 30 (37%) | 2 of 24 (8%) |
| dsl | on | 1 | 8 of 10 (80%) | 1 of 8 (13%) | 7 of 10 (70%) | 1 of 8 (13%) |
| dsl | on | 2 | 8 of 10 (80%) | 1 of 8 (13%) | 8 of 10 (80%) | 1 of 8 (13%) |
| dsl | on | 3 | 8 of 10 (80%) | 1 of 8 (13%) | 6 of 10 (60%) | 1 of 8 (13%) |
| dsl | on | combined | 24 of 30 (80%) | 3 of 24 (13%) | 21 of 30 (70%) | 3 of 24 (13%) |
| freeform | off | 1 | 4 of 10 (40%) | 2 of 8 (25%) | 4 of 10 (40%) | 0 of 8 (0%) |
| freeform | off | 2 | 4 of 10 (40%) | 2 of 8 (25%) | 6 of 10 (60%) | 0 of 8 (0%) |
| freeform | off | 3 | 3 of 10 (30%) | 2 of 8 (25%) | 3 of 10 (30%) | 0 of 8 (0%) |
| freeform | off | combined | 11 of 30 (37%) | 6 of 24 (25%) | 13 of 30 (43%) | 0 of 24 (0%) |
| freeform | on | 1 | 5 of 10 (50%) | 2 of 8 (25%) | 7 of 10 (70%) | 1 of 8 (13%) |
| freeform | on | 2 | 6 of 10 (60%) | 2 of 8 (25%) | 8 of 10 (80%) | 0 of 8 (0%) |
| freeform | on | 3 | 5 of 10 (50%) | 2 of 8 (25%) | 5 of 10 (50%) | 1 of 8 (13%) |
| freeform | on | combined | 16 of 30 (53%) | 6 of 24 (25%) | 20 of 30 (67%) | 2 of 24 (8%) |
| all AI | all | combined | 65 of 120 (54%) | 17 of 96 (18%) | 65 of 120 (54%) | 7 of 96 (7%) |

#### v1 vs v2 on the same 24 mutants (A to C)

| Model | Arm | Repair | v1 Kept (A+B+C) | v1 Caught (A+B+C) | v2 Kept (A+B+C) | v2 Caught (A+B+C) |
| --- | --- | --- | --- | --- | --- | --- |
| qwen3.5:9b | dsl | off | 24 of 90 (27%) | 1 of 72 (1%) | 29 of 90 (32%) | 1 of 72 (1%) |
| qwen3.5:9b | dsl | on | 50 of 90 (56%) | 5 of 72 (7%) | 56 of 90 (62%) | 3 of 72 (4%) |
| qwen3.5:9b | freeform | off | 29 of 90 (32%) | 3 of 72 (4%) | 42 of 90 (47%) | 4 of 72 (6%) |
| qwen3.5:9b | freeform | on | 49 of 90 (54%) | 6 of 72 (8%) | 66 of 90 (73%) | 4 of 72 (6%) |
| qwen3.5:9b | all | all | 152 of 360 (42%) | 15 of 288 (5%) | 193 of 360 (54%) | 12 of 288 (4%) |
<!-- results:end -->

## Limits

- Four small apps and 32 bugs planted by an AI (three apps and 24 bugs in v1), so the numbers are indicative only.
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
- App D (`kedai`) is small (8 mutants), so the fresh-app comparison is indicative only.
- Apps B (`helpdesk`) and C (`klinik`) were seen during v1, so they are no longer a fresh holdout for v2.
- The app D mutants were written by the same AI (Claude Opus) that reviewed the v2 code.
