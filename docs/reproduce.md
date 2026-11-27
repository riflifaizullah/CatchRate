# Reproduce CatchRate

Requires Node 24. Windows, macOS and Linux work; CI runs on Ubuntu.

## Install and check

```bash
npm ci
npx playwright install chromium-headless-shell
npm test              # unit tests: DSL compiler, gate, mutant runner, metrics, report
npm run typecheck
```

## Verify the stored results (no GPU, no Ollama)

Every model response is committed in `cache/llm/`, and every generated suite in `suites/generated/`.

```bash
# Every number in README.md, docs/results.md and site/index.html matches results/*/metrics.json
node tools/report.ts --check

# Every mutant is observable: its witness passes on the clean app and fails on the mutant
node src/cli.ts witness --dir mutants --out results/witness.json

# The frozen hashes match the code, prompts, apps and suites
node tools/ci-check.ts --verify-freeze --freeze frozen-v2.json --mutants-dir mutants

# Re-run part of the measurement and compare it with the stored run
node src/cli.ts matrix --suites baseline,aria-control,v2-9b-dsl-s1 --apps tasklist,helpdesk,klinik,kedai \
  --dir mutants --freeze frozen-v2.json --run-id local-verify
node tools/ci-check.ts --stored v2-grid --new results/local-verify
```

Replay suite generation from the cache into a scratch folder (fails if any call is missing from the cache):

```bash
node src/cli.ts generate --model qwen3.5:9b --seed 1 --arm dsl --offline --out-dir .work/replay
node tools/inject.ts run --run-id replay-inject --offline --out-dir .work/replay-inject
```

## Full run with a local model

With Ollama running and `qwen3.5:9b` pulled:

```bash
node src/cli.ts explore                      # crawl each app, write explored/<app>/states.json
node src/cli.ts aria-control                 # the no-AI control suites
node src/cli.ts generate --model qwen3.5:9b --seed 1 --arm dsl   # v2 agent by default; --agent-version 1 for v1
node src/cli.ts repair --suite v2-9b-dsl-s1
node src/cli.ts witness --dir mutants --out results/witness.json
node src/cli.ts matrix --suites <comma-separated suites> --dir mutants --freeze frozen-v2.json --run-id <runId>   # writes results/<runId>/metrics.json
node tools/report.ts --run <runId>
```

A full grid takes hours on a laptop GPU. Run it detached and write its output to a file: piping a long run into another
command inside a time-limited shell can leave it hanging (see [what-did-not-work.md](what-did-not-work.md)).

## What CI runs

`.github/workflows/ci.yml` on every push to `main` and on manual dispatch (no Ollama, no GPU):

1. Unit tests and typecheck.
2. Witnesses for all mutants.
3. The matrix for the reference suite, both controls and every committed `v2-9b-dsl-*` suite on all four apps, with `frozen-v2.json`.
4. Freeze verification.
5. `report --check`.
6. `ci-check` of the new run against the stored v2 run (floors in `results/floors.json`).

v1 stays reproducible from tag `v1`.
