# CatchRate

**Do AI-written tests catch bugs?** CatchRate plants bugs in small web apps, lets a local LLM (qwen3.5 via Ollama) write
Playwright tests for them, and counts how many of the planted bugs those tests catch. Everything runs on one laptop, every
number below is generated from the stored metrics, and CI reruns the measurement.

**Short answer:** the local model's tests mostly run, but they check the easy middle of each rule, not its edges. They catch
far fewer planted bugs than a reference suite, and fewer than a simple script that uses no AI at all. A second agent version
(v2) cut the number of broken tests on the apps it was developed on, but did not make the tests catch more.

## Results

<!-- headline:start -->
**All 32 planted bugs** (run `v2-grid`, 10 tests per app):

| Suite | Bugs caught | Tests kept (pass 5 of 5 on the clean app) | False alarms on clean reruns |
| --- | --- | --- | --- |
| Reference tests (`baseline`) | 29 of 32 (91%) | 40 of 40 (100%) | 0 of 200 (0%) |
| Script, no AI (`aria-control`) | 7 of 32 (22%) | 40 of 40 (100%) | 0 of 200 (0%) |
| AI suites, v2 (12 configurations, each) | 0 of 32 (0%) to 3 of 32 (9%) | 12 of 40 (30%) to 31 of 40 (78%) | 0 of 1290 (0%) |

**v1 vs v2**, the same 12 AI configurations, summed:

|  | v1 | v2 |
| --- | --- | --- |
| Tests kept, apps A to C | 152 of 360 (42%) | 193 of 360 (54%) |
| Bugs caught, apps A to C | 15 of 288 (5%) | 12 of 288 (4%) |
| Tests kept, fresh app D | 65 of 120 (54%) | 65 of 120 (54%) |
| Bugs caught, fresh app D | 17 of 96 (18%) | 7 of 96 (7%) |

Every table, per suite and per app, is in [docs/results.md](docs/results.md).
<!-- headline:end -->

### One bug, two tests

App D is a shop whose rule is "quantity 1 to 20". Planted bug D-03 rejects exactly 20. Two kept tests, both unchanged from the
repo, ran against it:

```ts
// Reference test (suites/baseline/kedai.spec.ts): tries the edge, fails on the bug -> caught
await row.getByRole('spinbutton', { name: 'Quantity for Kopi O Tin', exact: true }).fill('20');
await expect(page.getByText('Cart items: 20')).toBeVisible();

// AI test, T04 (suites/generated/v2-9b-freeform-s2-repair/kedai.spec.ts): tries the middle, passes on the bug -> missed
await page.getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true }).fill("2");
await expect(page.getByText("Cart items: 2")).toBeVisible();
```

None of the 24 AI suites run on app D (12 from v1, 12 from v2) caught D-03. That is the pattern behind the numbers: tests that
pass, about things a bug does not change.

## How it works

```mermaid
flowchart LR
  A[4 small web apps<br/>+ written spec] --> E[Explorer<br/>records real UI states]
  E --> G[Local LLM writes<br/>10 tests per app]
  G --> K{Passes 5 of 5<br/>on the clean app?}
  K -- no --> X[dropped: broken or flaky]
  K -- yes --> H[5 more clean runs<br/>count false alarms]
  H --> M[Run against each<br/>planted bug]
  M --> C{Fails 3 of 3?}
  C -- yes --> Y[bug caught]
  C -- no --> N[bug missed]
```

- **Planted bugs (mutants):** 32 one-line changes, 8 per app, each with a witness test that proves the bug is observable.
  They were written and sealed before any AI suite ran on them.
- **Three kinds of test writer** get the same budget of 10 tests per app: a reference suite written from the spec, a
  deterministic script with no AI (`aria-control`), and the local LLM in two modes (`dsl`: JSON steps compiled to Playwright;
  `freeform`: Playwright code checked by an allow-list).
- **Frozen inputs:** code, prompts, apps and suites are hashed before measuring (`frozen.json`, `frozen-v2.json`); CI checks
  the hashes, re-runs the witnesses and the matrix, and fails if a rendered number differs from the metrics.

Full method, diagrams, definitions and the v2 changes: [docs/how-it-works.md](docs/how-it-works.md).

## Run it

Node 24. No GPU or Ollama needed to verify, because every LLM response is cached in `cache/llm/`.

```bash
npm ci && npx playwright install chromium-headless-shell
npm test && npm run typecheck
node tools/report.ts --check        # every rendered number matches results/*/metrics.json
```

Offline replay, the full measurement with Ollama, and the CI steps: [docs/reproduce.md](docs/reproduce.md).

## Repository map

| Path | What |
| --- | --- |
| `apps/` | The four apps (`tasklist`, `helpdesk`, `klinik`, `kedai`), each with `SPEC.md` and `app.json` |
| `mutants/` | The 32 planted bugs and their witnesses |
| `src/` | Explorer, agent, DSL compiler, free-form gate, mutant runner, metrics |
| `suites/` | `baseline/` (reference) and `generated/` (AI and control suites, with manifests) |
| `results/` | Raw rows and `metrics.json` per run; the source of every number |
| `docs/` | [How it works](docs/how-it-works.md), [all results](docs/results.md), [what did not work](docs/what-did-not-work.md), [reproduce](docs/reproduce.md) |
| `BLUEPRINT.md`, `BLUEPRINT-V2.md` | The design records written before each version was built |

## Who wrote what

Every author here is an AI, and that is part of the experiment's honesty:

- **Gemini 4 Neon** wrote the apps, their specs, the runner and compiler (`src/`), the unit tests and the reference `baseline`
  suite (from the spec, before any bug existed).
- **Claude Opus** designed both versions, wrote the 32 planted bugs and their witnesses without reading the baseline, reviewed
  every phase, and made the review fixes listed in [docs/what-did-not-work.md](docs/what-did-not-work.md).
- **qwen3.5** (9b, 4b and 2b, run locally with Ollama) wrote the AI test suites.

## Limits

- Four small apps and 32 AI-planted bugs: the numbers are indicative, not general.
- The clean build is the oracle, so this measures regression detection, not bug finding.
- One model family, one quantization, Chromium only. The reference suite was written by the same AI that wrote the apps.

The full list is in [docs/how-it-works.md#limits](docs/how-it-works.md#limits).

<details>
<summary><b>All result tables</b> (generated from the metrics files)</summary>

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

</details>
