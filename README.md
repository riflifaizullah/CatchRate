# CatchRate

CatchRate measures how many planted bugs LLM-written Playwright tests catch on three small web apps (`tasklist`, `helpdesk`, `klinik`).

Tests are generated against the clean build of each app, filtered to tests that pass 5 of 5 clean runs, checked for holdout false alarms on 5 more clean runs, and then run against 24 known bugs planted one at a time. **Catch rate** is the count of planted bugs that cause at least one kept test to fail 3 of 3 times. This measures regression detection, not bug finding: the clean build is treated as correct by definition.

## Authors

Every author in this repository is an AI:

- **Gemini 4 Neon** wrote the three web apps, their specifications, the runner and compiler (`src/`), unit tests, and the `baseline` suite (written from the spec before any mutant existed).
- **Claude Opus** wrote the 24 planted bugs and their witnesses (without reading the baseline).
- **qwen3.5** wrote the AI test suites (`dsl` and `freeform`) via local Ollama.

## Suites

| Suite | Author | Purpose |
| --- | --- | --- |
| `baseline` | Gemini 4 Neon (cloud LLM) | Reference suite written from the spec before any bug existed |
| `aria-control` | No LLM | Deterministic replay of the first 10 explored states per app with ARIA snapshot checks |
| `aria-control-all` (unbudgeted) | No LLM | Deterministic replay of all explored states per app (up to 25); labelled unbudgeted |
| `dsl` | `qwen3.5` | LLM emits JSON steps validated and compiled into Playwright tests |
| `freeform` | `qwen3.5` | LLM emits Playwright test bodies checked by an AST allow-list gate |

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
- Related work such as mutation-guided LLM testing (Meta ACH) and Playwright's planner/generator/healer agents already exists, so no novelty claim is made on the pipeline.
