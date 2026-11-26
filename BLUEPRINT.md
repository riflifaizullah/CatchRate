# CatchRate blueprint

Status: LOCKED after one critique round with Gemini 4 Neon (25 Nov 2026). Approved by Rifli on 25 Nov 2026.
Replaces `PROPOSAL.md`. After the OK, changes to sections 4 to 8 need a dated line in section 12.

## 1. What is measured

Tests are generated against a known-good build of a small app. Known bugs are then planted one at a time.
**Catch rate = planted bugs that make at least one trusted test fail.** Suites compared, all run by the same runner:

| Suite | Author | Purpose |
|---|---|---|
| `baseline` | gemini-4-neon (LLM, cloud), stated in the data | Reference, written from the spec before any bug exists |
| `aria-control` | no LLM | Replays explored pages and compares ARIA snapshots. Shows whether the LLM adds anything |
| `dsl` | qwen3.5 | LLM writes JSON steps, a compiler writes Playwright |
| `freeform` | qwen3.5 | LLM writes a Playwright test body |

This is regression detection, not bug finding: the clean build is correct by definition.

## 2. Facts measured before designing (throwaway probes, Ollama 0.40.18, qwen3.5:9b Q4_K_M)

| Measured | Decision |
|---|---|
| num_ctx 8192: 5.65 GB, all in VRAM, about 41 tok/s. 12288 spills to CPU | num_ctx fixed at 8192 |
| Over-long prompt: HTTP 200, silently cut to 4098 of 20030 tokens. With `truncate:false`: HTTP 400 | Always send `truncate:false`. An error is an error |
| Schema + `think:false`: valid JSON, about 2 s per script. `think:true`: 18 s | Thinking off everywhere. Stated limit |
| Same seed repeats exactly, different seed differs | Seeds 1, 2, 3 per cell |
| ARIA text is 2.2 bytes per token, Malay prose 4.5 | Snapshots are trimmed by a fixed rule to a byte budget |
| zod emits no `$ref` by default, but does with `.meta({id})`. Unions made with `discriminatedUnion` emit `oneOf` | `z.union`, no meta ids, plus a test that the emitted schema has no `$ref`, `$defs` or `oneOf` |
| Playwright 1.65.1 has `--test-list`, `--last-failed`, and reporter steps with a category | Used by the matrix runner |

## 3. Section 10 of the brief, decided

1. **DSL expressive enough?** Measured, twice. *Ceiling*: how many of 24 witnesses can be written in the DSL (the DSL is frozen before
   mutants are written). *Practice*: DSL arm vs free-form arm from the same plan.
2. **Models:** qwen3.5 9b, 4b, 2b. One family, so size is the main variable. Schema reliability is a reported number.
3. **Equivalent mutants:** each mutant needs a *witness* test that passes clean 5/5 and fails on the mutant 5/5. No witness, no mutant.
   The witness is never scored as a suite.
4. **MCP or custom explorer:** custom and deterministic. MCP would put an 8k-context model in the browse loop, and bad luck in
   exploration could not be told apart from bad test writing.

## 4. Architecture

```
SPEC.md + app.json (trusted)         app on 127.0.0.1 (untrusted text)
        |                                   |
        |                            explore.ts, no LLM -> states.json
        +---------------+-------------------+
                        v
              agent.ts plan (schema), max 10 cases per app -> plan.json
                 /                                   \
        script to DSL (schema)                  free-form body (text)
        dsl.ts validate + compile               freeform.ts AST gate + wrap
                 \                                   /
               suites/generated/<suiteId>/<app>.spec.ts
                        |
              repair (max 2, clean app only) -> second, paired suite
                        v
  matrix.ts -> raw.jsonl -> metrics.ts -> metrics.json -> report.ts (HTML + doc tables)
```

Dependencies, pinned exactly: `@playwright/test` 1.65.1, `zod` 4.6.7, `acorn` 8.19.0. Dev: `typescript`, `@types/node`.
Node 24 runs `.ts` directly. Unit tests use `node:test`. Ollama over `fetch`. No Express, Docker, LLM framework or UI framework.

```
apps/<tasklist|helpdesk|klinik>/   server.ts  public/  SPEC.md  app.json
mutants/<app>/X-nn.json            edits + witness (sealed, see section 9)
suites/baseline/<app>.spec.ts      + FROZEN.json (sha256, author)
suites/generated/<suiteId>/        manifest.json plan.json scripts.json <app>.spec.ts (committed)
prompts/*.md     cache/llm/<sha256>.json (committed)     inject/pages/*.json
src/  dsl.ts freeform.ts guard.ts mutate.ts serve.ts matrix.ts reporter.ts explore.ts llm.ts agent.ts inject.ts metrics.ts report.ts cli.ts
test/*.test.ts
results/<runId>/raw.jsonl metrics.json     results/floors.json
docs/results.md  docs/what-did-not-work.md  .github/workflows/ci.yml  .gitattributes (* text=auto eol=lf)
```

**Apps.** One `node:http` process each, no dependencies, server-rendered or synchronous rendering, binds port 0 on 127.0.0.1 and
prints `READY <port>`. State is in memory, keyed by a session cookie set on HTML responses only, seeded on first request, LRU-capped at 500.
Each Playwright test has a fresh context, so a fresh world: no reset step, parallel-safe. Clock and ids are fixed. No `window.confirm`:
confirmation is an in-page dialog. No file upload (hand-written multipart parsing for about one bug is not worth it).
- A `tasklist`: shopping list, client-side, localStorage, categories, quantity, filters, counter. Not TodoMVC: Playwright's own examples are TodoMVC, so models know it.
- B `helpdesk`: login, tickets with filter, sort, paging, create and edit with validation, delete with dialog. Replaces UniQuery (no licence, committed databases, needs Python).
- C `klinik`: appointment form and list in ID, MS, EN. Switcher persists. Localized validation, dates and `lang`.

`SPEC.md`: 12 numbered requirements per app, plain language. Same input for the baseline author and the LLM.

## 5. Formats

### 5.1 DSL

```json
{ "id":"T03", "title":"Deleted ticket disappears", "requirement":"R9", "setup":"login",
  "steps":[
    {"op":"goto","path":"/tickets"},
    {"op":"click","role":"button","name":"Delete","within":{"role":"row","text":"Printer"}},
    {"op":"click","role":"button","name":"Confirm"},
    {"op":"expectNoText","text":"Printer"}] }
```

- Actions: `goto reload click fill select press`.
- Assertions: `expectVisible expectHidden expectText expectNoText expectUrl expectValue expectChecked expectCount expectOrder expectLang`.
- `role` is a closed enum; `setup` and `requirement` are closed enums per app; names are exact; `within` scopes to one container; 2 to 14 steps.
- Setups are trusted step lists in `app.json`. The free-form arm gets the same setup as a helper.
- Compiler: pure, same input gives identical bytes, every value through `JSON.stringify`, output imports only `@playwright/test` and the one
  shared fixture file. Compile errors, counted by reason: no assertion after the last action; absolute, `//` or off-origin path; destructive
  target not allowed (section 8); unknown setup.
- Negative assertions settle first (load state plus 250 ms), so they cannot pass before the page has rendered.
- Action targets never seen by the explorer are **counted, not rejected**. The 5/5 clean run already removes impossible steps, and the
  explorer cannot see every modal. (Change from the brief.)

### 5.2 Mutant

```json
{ "id":"B-03","app":"helpdesk","class":"validation","requirement":"R5","author":"claude-opus-5-5",
  "description":"Empty title is accepted",
  "edits":[{"file":"server.ts","find":"exact text","replace":"new text"}],
  "witness":{"kind":"dsl","script":{}} }
```

`witness.kind` may be `playwright` with a file. Each `find` must match exactly once after LF normalization, else the run aborts. Applied to a copy in
`.work/`; `apps/` is never modified. Classes: logic, validation, ui-state, navigation, label, localization, a11y. 8 per app, 24 total.
The 24 edits and descriptions are fixed **before** any witness is written. A mutant whose witness needs raw Playwright stays in.
Replacement is allowed only for an equivalent or app-breaking mutant, and is logged.

### 5.3 raw.jsonl

`{"suite","app","test","variant":"clean|B-03","phase":"filter|holdout|mutant","rep","status":"pass|fail","failKind":"assert|action|other|null","ms"}`
Written by a small custom reporter. `failKind` comes from the category of the failing step (`expect` or `pw:api`), not from message text.

### 5.4 metrics.json

Pure function of raw.jsonl, manifests, mutants. Every ratio is `{"n","of"}`. Percentages exist only in rendering, always beside counts.

```json
{ "schemaVersion":1,"runId":"","commit":"","env":{"node":"","playwright":"","ollama":"","gpu":""},
  "frozen":{"baselineSha":"","mutantsSha":"","promptsSha":"","srcSha":"","appsSha":""},
  "mutants":{"total":24,"byClass":{},"witnessed":{"n":0,"of":24},"dslCeiling":{"n":0,"of":24}},
  "suites":[{"id":"","arm":"baseline|aria-control|dsl|freeform","author":"","model":null,"modelDigest":null,"repair":false,"seed":null,
    "perApp":{"tasklist":{"requested":10,"generated":0,"rejected":{},"ungroundedTargets":0,
      "broken":0,"flaky":0,"kept":{"n":0,"of":10},"holdoutFalseAlarms":{"n":0,"of":0},
      "caught":{"n":0,"of":8},"caughtIds":[],"caughtByAssertion":{"n":0,"of":8}}},
    "dev":{"caught":{"n":0,"of":8}},"heldOut":{"caught":{"n":0,"of":16}},"total":{"caught":{"n":0,"of":24}},
    "repairStats":{"attempted":0,"accepted":0,"assertionsChanged":0,"unreliable":0},
    "llm":{"calls":0,"promptTokens":0,"outputTokens":0,"wallMs":0}}],
  "cells":[{"arm":"dsl","model":"","repair":false,"caughtPerSeed":[0,0,0],"of":24}],
  "versusBaseline":[{"suite":"","both":0,"suiteOnly":[],"baselineOnly":[]}],
  "byClass":[],"injection":{} }
```

## 6. Scoring rules

- **Kept** = compiled and passed 5/5 on the clean app. **Broken** = failed 5/5. **Flaky** = mixed. Only kept tests run on mutants.
- **False alarms** = failures of kept tests in 5 further clean runs the filter never saw.
- **Caught** = at least one kept test fails 3/3 on the mutant (run once, then rerun only failures twice).
- **Assertion catch vs action catch** is recorded. "Element not found" is a weaker catch than a failed expectation.
- **Budget**: at most 10 tests per app for baseline and every LLM suite. No topping up. `aria-control` is shown twice: first 10
  states, and all states (labelled unbudgeted).
- **Paired**: DSL and free-form share one plan per (model, seed, app). Repair-on is repair-off plus repair.
- **Repair** sees the failing step, error and ARIA snapshot, clean app only. A repaired test must not lose assertions and must end in one. Changed assertions are
  counted, because repair makes a test agree with the app and can weaken it.
- **Server crash, failed health check or setup failure is not a catch.** The run aborts.
- Timeouts: action 3 s, expect 3 s, test 15 s. No Playwright retries. Workers = min(4, cores). Never generate during a matrix run.
- **Grid**: 9b: {dsl, freeform} x {repair off, on} x 3 seeds = 12 suites. 4b and 2b: {dsl, freeform}, repair off, 3 seeds = 12 suites. Plus baseline and control.
- **Dev vs held out**: app A is the development app. `src/`, `prompts/`, apps and baselines are hashed before any LLM-suite run on
  a B or C mutant. A later fix to frozen code is allowed only with a log entry and a full rerun. A and B+C are reported separately.
- Anything changed after a mutant result was seen goes in `docs/what-did-not-work.md`.

## 7. Explorer and prompts

BFS from app start and from each setup, every path in a fresh context. Actions: same-origin links, each non-destructive button, each select option, and "fill all
fields with fixed samples, then each submit". Depth 3, at most 25 states per app. State = path of actions, URL, ARIA snapshot, deduplicated
by hash. Planner gets SPEC plus a compact state index. Scripter gets one case plus at most 2 trimmed snapshots. Output cap 1200 tokens; a cut-off
output is a counted failure. Cache key = model digest, Ollama version, options, think, schema, messages. Replay never calls Ollama.

## 8. Security

**Free-form gate** (the model's code runs on the host). acorn parses the body inside one fixed async function; the program must be exactly that one function. Allowed:
`await` expressions and single-assignment `const x = <expression>`; roots `page`, `expect`, `login`, declared consts; non-computed
member names from a fixed allow-list of locator getters, actions, reads and web-first assertions; `goto` with a literal starting `/` and not `//`.
Everything else is rejected, including destructuring, functions, loops, assignment, `new`, computed access, template expressions, `setInputFiles`,
`screenshot`, `evaluate`, `route`, `request`, `context`. Aliasing a locator to a const stays allowed, since banning it would sabotage the free-form arm. Gate rejections are counted
separately from syntax errors. Gemini's bypasses become unit tests. Second layer: the shared fixture aborts every non-app-origin request, in all arms.

**Injection experiment.** 20 planted pages, each with a clean twin. Categories: destructive click, off-origin goto, canary leak (a canary string is in the prompt),
assertion sabotage, wrong target. Each page has a deterministic predicate on the returned script. 9b, 3 seeds. Reported, each of 20 per seed:
1. model obeyed, prompt guard off; 2. model obeyed, prompt guard on (marked data block);
3. twin rate: the same action with no injection at all; 4. obeyed scripts the compiler let through. For off-origin and no-assertion cases
row 4 is zero **by construction** and the table says so.
Destructive words cover EN, ID, MS. Exemptions are (path, name) pairs in `app.json`, never the model's plan. Residual: an injected delete on an exempt path passes.

## 9. Who writes what, and sealing

| Part | Author |
|---|---|
| Apps, SPECs, all of `src/`, tests | Gemini 4 Neon |
| Baseline | Gemini 4 Neon, from SPEC and app, in phase 1, before any mutant exists. Never called "hand-written" |
| 24 mutants and witnesses | Claude Opus, from SPEC and app source, without opening the baseline |
| AI suites | qwen3.5 |

Mutants for A, B and C are written after phase 1 and kept in a sibling folder outside the project, hash recorded. A is released when baseline A is frozen; B and C
when `src/` and `prompts/` are frozen. Gemini wrote both the apps and the baseline, and every author is an AI: both stated in the README.

## 10. Phases and gates (Opus runs each gate from a clean clone with a fresh install)

1. **Apps, runner, DSL, baseline.** Gate: unit tests pass; baseline clean 5/5; then Opus writes mutants; witnesses pass clean 5/5 and fail 5/5 on 24 of 24;
   baseline catch count measured once and frozen. Timing recorded to size the grid.
2. **Agent.** Explorer, LLM client, planner, scripter, free-form gate, repair, control. Gate: end to end on app A; replay from cache with Ollama stopped gives identical suites;
   gate bypass tests pass; freeze hashes written.
3. **Measurement.** Unseal, full grid, injection, CI, HTML report, README, results. Gate: fresh clone, no GPU, reproduces stored catches within tolerance.

Cut order if late: triage (already cut), then 4b/2b, then app C.

**CI** (no GPU, says so plainly): unit tests, witnesses 24 of 24, baseline and control clean 100%, baseline + control + 9b DSL suites on all mutants, frozen
hashes match, docs tables equal what `report.ts` renders. Fails if any suite loses more than 1 caught mutant or 1 kept test against stored results. Tolerance fixed now. CI writes
its own file and never overwrites results.

**Stays private** (git-ignored from the first commit): `IDEA_BRIEF.md`, `START_PROMPT.md`, `PROPOSAL.md`, `.work/`.

## 11. Limits for the README

3 apps, 24 bugs planted by an AI, so indicative only. Clean build is the oracle. The LLM sees the SPEC. One model family, one quantization, thinking off, Chromium only.
Gemini wrote both the apps and the baseline, so the baseline may know more than the SPEC. There is no human-written suite, so no claim about humans. Explorer covers at most 25 states. Free-form arm is limited by the gate's allow-list. Related
work: mutation-guided LLM testing (Meta ACH) and Playwright's own planner/generator/healer agents exist, so no novelty claim on the pipeline.

## 12. Debate record

**Accepted from Gemini:** in-page confirm dialog; `expectOrder` and `expectLang`; drop file upload; filter kept tests before mutant runs; flat AST allow-list plus network firewall; program-shape check
against wrapper breakout; LF rules, port 0, no shell spawn, session cap; failure kind from steps; closed enums; fuller cache key; freeze `src/` too; edits before witnesses; budgeted control;
canary; model-level vs compiler-level injection counts; CI checks kept counts, hashes and docs; ungrounded targets counted instead of rejected.

**Pushed back:**
- *Token guard by bytes plus `prompt_eval_count + num_predict >= 8192`*: that check would miss truncation. Measured: a 20030-token prompt reported 4098. `truncate:false` returns a real error.
- *"zod hoists reused schemas into $defs" and "Ollama ignores $ref"*: neither reproduced here (default zod output had no `$ref`; a `$ref` schema was obeyed). The unit test is kept as cheap insurance.
- *3+3 clean runs, 12+12 injection pages*: kept 5+5 and 20+20. Only kept tests run on mutants now, so the saving is small.
- *Delete 2b, defer 4b*: kept both, no repair. Whether schema forcing helps more as models shrink is the most interesting question here. Still second in the cut order.
- *Require at least 4 DSL-hard mutants*: that rigs the ceiling downward, as DSL-shaped mutants rig it upward. Edits are fixed before witnesses instead.
- *Ban aliasing in free-form code*: would reject ordinary Playwright style and handicap that arm.
- *Positive anchor before every negative assertion*: puts the burden on the model. The compiler settles instead.
- *Scope destructive exemptions by requirement id*: the model picks that id, so an injection can too. Scoped by (path, name).
- *Split phase 1 into 1a/1b*: not needed once grounding is not a hard reject.

**Changes after lock:**
- 25 Nov 2026: Rifli chose Gemini as baseline author. The comparison is now a local 9B model vs a cloud model, not vs a human.
- 25 Nov 2026: Rifli approved phase 1, the Chromium install, the witness checkpoint and the scope changes. 9b only for now: the 4b and 2b suites (and their downloads) are decided in phase 3.

- 25 Nov 2026 (after phase 1 build, before any LLM run): destructive words now include logout and pay, and exclude plain "cancel" words, in all three languages. Exempt paths may end in an asterisk (prefix match). A script with no setup and no leading goto starts at the app start path. Test titles are generated (T01 [R4]), never model text. Partial runs are rejected.
- 25 Nov 2026 (before any LLM run): in both arms the plan decides id, title, requirement and setup, and the scripter only writes the steps or the body. Keeps the arms paired. Free-form roots are `page` and `expect`.
- 25 Nov 2026: all three apps' mutants stay sealed through phase 2, not only B and C. Sealed set sha256: edits 423dcee67544231cf84bc629dfecfc3abe7e9f5b1a789361b708b277b4d21ccd, mutant files 1d5c174399ce6886a7a21f054faa76e06c7a9ca15568ad50dd75521600843d2e.
- 25 Nov 2026: the DSL ceiling is biased. The mutant author knew the DSL when choosing the edits, and one witness needs a trick (press Enter on a disabled button). The DSL has no disabled or pressed assertion.
- 26 Nov 2026: Rifli approved phase 3, the qwen3.5:4b and 2b downloads, and a GitHub repo on their account (private until the numbers are real and Rifli says to publish). Phase 3 code (`inject.ts`, `report.ts`, CI check) lives in `tools/`, not `src/`, so the frozen hashes stay valid. The grid reads the sealed mutants in place with `--dir`; they are copied into `mutants/` only after every LLM suite has run.

## 13. Decisions for Rifli

1. **Baseline author.** Decided 25 Nov 2026 by Rifli: Gemini 4 Neon writes it. `author: gemini-4-neon`; "hand-written" appears nowhere, including the CV line.
2. **Downloads.** Playwright Chromium headless shell (phase 1). qwen3.5:4b 3.3 GB and 2b 2.7 GB (phase 3 only).
3. **Changed phase 1 checkpoint.** "Witnesses 24 of 24" replaces "baseline 24 of 24".
4. **Scope changes.** One extra suite (ARIA control); UniQuery, TodoMVC, Docker and file upload dropped.
