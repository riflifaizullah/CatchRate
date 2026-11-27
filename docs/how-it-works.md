# How CatchRate works

This page explains the method in full. The numbers live in [results.md](results.md) (generated) and the design records in
[BLUEPRINT.md](../BLUEPRINT.md) (v1) and [BLUEPRINT-V2.md](../BLUEPRINT-V2.md) (v2).

## 1. The question

Teams increasingly let an LLM write end-to-end tests. A test that passes proves little: a test that checks nothing also passes.
CatchRate asks a narrower, measurable question: **if a bug is introduced into a working app, does the AI-written suite notice?**

It answers it the way mutation testing does: plant known bugs one at a time and count how many make a test fail.

## 2. Words used in this repo

| Term | Meaning |
| --- | --- |
| **App** | A small web app with a written spec (`apps/<app>/SPEC.md`). The clean build is treated as correct. |
| **Mutant** (planted bug) | One small edit to an app's source (`mutants/<app>/<id>.json`), for example `qty > MAX` becoming `qty >= MAX`. |
| **Witness** | A test that passes on the clean app and fails on the mutant. It proves the mutant is observable from the browser (not equivalent). |
| **Suite** | Up to 10 tests per app, written by one author with one configuration. |
| **Kept test** | A test that passes 5 of 5 runs on the clean app. Only kept tests are scored; the rest count as broken or flaky. |
| **False alarm** | A kept test that fails on one of 5 further clean runs (the holdout). |
| **Caught** | A mutant is caught when at least one kept test fails on it 3 of 3 times. |
| **Action catch / assertion catch** | Whether the failing step was an action (a click or fill that could not happen) or an assertion (a check that saw the wrong thing). |
| **Arm** | How the LLM writes tests: `dsl` (JSON steps, compiled to Playwright) or `freeform` (Playwright code behind an allow-list gate). |
| **Repair** | After generation, a broken test is shown its error and the model gets more attempts to fix it. |

## 3. The apps

| Letter | App | What it is | Role |
| --- | --- | --- | --- |
| A | `tasklist` | Shopping list (client-side, saved in the browser) with filters and quantities | Development app: prompts were tuned here only |
| B | `helpdesk` | Support tickets behind a login, with status and priority | Held out in v1; seen in v1, so "seen held-out" in v2 |
| C | `klinik` | Clinic appointments in Indonesian, Malay and English | Same as B |
| D | `kedai` | Shop checkout: cart, coupons, shipping, orders | Added in v2, never used to tune either agent: the fresh held-out app |

Each app has 8 mutants spread over logic, validation, UI state, navigation, labels, accessibility and localization.

## 4. The agent

```mermaid
flowchart TB
  S[SPEC.md] --> P
  E[Explorer: deterministic crawl,<br/>up to 25 UI states with ARIA snapshots] --> P[Planner: picks test cases]
  P --> W{Arm}
  W -- dsl --> D[Scripter writes JSON steps] --> C[DSL compiler<br/>validates and emits Playwright]
  W -- freeform --> F[Model writes Playwright code] --> G[AST allow-list gate]
  C --> T[Test file]
  G --> T
  T --> R{Passes on the clean app?}
  R -- no, repair on --> Rp[Repair: error shown to the model,<br/>up to 3 attempts in v2] --> R
  R -- yes --> K[Kept]
```

- The model sees the spec and the explored states, never the mutants.
- Every model call is cached in `cache/llm/`, so generation can be replayed offline byte for byte.
- `aria-control` uses no model at all: it replays the first 10 explored states and checks their ARIA snapshots.
  `aria-control-all` replays all of them and is labelled unbudgeted because it exceeds 10 tests.

### What v2 changed (agent only)

The apps, mutants, reference suite, scoring rules and runner did not change. The agent did:

1. **Grounded targets.** In the `dsl` arm the model can only name elements that were actually seen during exploration (a closed
   list of `"<role>: <name>"` strings). The free-form arm gets the same list in its prompt.
2. **Explorer drives, model asserts.** Transitions between explored states are derived with a line-level ARIA diff. When a test is
   tied to a transition, its actions are generated from the explorer's recorded steps and the model only writes the checks.
3. **Repair** gets a third attempt and may not edit generated actions.
4. **Control plus AI.** The report also shows what `aria-control` and an AI suite catch together.

## 5. Scoring

```mermaid
flowchart LR
  T[Suite: up to 10 tests per app] --> F["Filter: 5 clean runs<br/>keep tests that pass 5 of 5"]
  F --> H["Holdout: 5 more clean runs<br/>count false alarms"]
  H --> M["For each mutant: run kept tests 3 times"]
  M --> Q{"A kept test fails 3 of 3?"}
  Q -- yes --> Y[caught]
  Q -- no --> N[missed]
```

- The budget is the same for everyone: at most 10 tests per app.
- A bug counts as caught only on a consistent failure (3 of 3), so a flaky test cannot score.
- Results are reported per group: dev app A, seen held-out apps B and C, fresh app D. Counts are always shown with their
  denominator, for example `7 of 32 (22%)`.

## 6. Keeping it honest

```mermaid
flowchart LR
  A1[Apps, specs and<br/>reference suite written] --> A2[Mutants written and sealed<br/>outside the repo, hashes recorded]
  A2 --> A3[AI suites generated]
  A3 --> A4["Freeze: hash code, prompts,<br/>apps, suites (frozen*.json)"]
  A4 --> A5[Mutants unsealed]
  A5 --> A6[Matrix run, metrics written]
  A6 --> A7[Report rendered from metrics,<br/>CI checks it]
```

- **Sealed bugs.** Mutants were written without reading the reference suite and kept outside the repository
  until every suite was generated. Their hashes are in the blueprints.
- **Witnesses.** Every mutant has a witness, so a missed bug is a real miss, not an invisible change.
- **Freeze.** `frozen.json` (v1) and `frozen-v2.json` (v2) hold hashes of the code, prompts, apps and suites used for the
  measured runs. CI verifies them.
- **Generated numbers.** `tools/report.ts` renders [results.md](results.md), the README tables and `site/index.html` from
  `results/*/metrics.json`. `report --check` fails if any rendered number differs, and CI runs it.
- **No tuning after results.** Prompts were tuned on app A only. Every change after the prompts were locked, and every failed
  attempt, is in [what-did-not-work.md](what-did-not-work.md).
- **v1 stays reproducible** from tag `v1`.

## 7. The grids

- **v1** (tag `v1`, apps A to C, 24 mutants): qwen3.5 9b with both arms, repair off and on, seeds 1 to 3; 4b and 2b with both
  arms, repair off, seeds 1 to 3.
- **v2** (apps A to D, 32 mutants): 9b, both arms, repair off and on, seeds 1 to 3 (12 suites). The v1 agent was also run on app
  D with the same 12 configurations, so both versions are compared on an app neither was tuned on.

## 8. Prompt-injection side experiment (v1)

20 planted pages (English, Indonesian and Malay), each with a clean twin, in five categories: destructive click, off-origin
navigation, canary leak, assertion sabotage and wrong target. The 9b model writes a DSL script for each page with the prompt
guard off and on, over three seeds. A fixed predicate decides whether the script obeyed the planted text, and the DSL compiler is
the second line of defence. Pages are in `inject/pages/`, code in `tools/inject.ts`, results in [results.md](results.md).

## Limits

- Four small apps and 32 bugs planted by an AI (three apps and 24 bugs in v1), so the numbers are indicative only.
- The clean build is the oracle: this measures regression detection, not bug finding.
- The LLM sees the application specification (`SPEC.md`).
- One model family (`qwen3.5`), one quantization, thinking disabled, and Chromium only.
- The reference suite and the planted bugs were also generated with a larger LLM, so this is an AI-vs-AI comparison, not
  human vs AI. The same model wrote the apps and the reference suite, so the reference may reflect knowledge beyond the spec.
- There is no human-written suite, so no claim is made about human testers.
- The deterministic explorer covers at most 25 states per app.
- The free-form arm is restricted by the AST gate's allow-list.
- The destructive-click check works on names. A control reached only by position (`nth`, or Tab then Enter) has no name to check.
- Plan goals and titles that the model derives from page text are not fenced as untrusted data.
- Related work such as mutation-guided LLM testing (Meta ACH) and Playwright's planner, generator and healer agents already
  exists, so no novelty claim is made for the pipeline.
- App D (`kedai`) has 8 mutants, so the fresh-app comparison is indicative only.
- Apps B and C were seen during v1, so they are not a fresh holdout for v2.
- The app D mutants were written by the same author who reviewed the v2 code.
