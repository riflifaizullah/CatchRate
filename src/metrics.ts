import fs from 'node:fs';
import type { Mutant } from './mutate.ts';
import type { RawRow } from './reporter.ts';

export interface Ratio {
  n: number;
  of: number;
}

export interface AppGroupsConfig {
  dev: string[];
  heldOut: string[];
  fresh?: string[];
}

export function loadAppGroups(groupsPath: string): AppGroupsConfig | undefined {
  if (!fs.existsSync(groupsPath)) return undefined;
  const parsed = JSON.parse(fs.readFileSync(groupsPath, 'utf8')) as Partial<AppGroupsConfig>;
  if (!Array.isArray(parsed.dev) || !Array.isArray(parsed.heldOut)) {
    throw new Error(`Invalid groups config at ${groupsPath}: expected { dev: string[], heldOut: string[], fresh?: string[] }`);
  }
  return {
    dev: parsed.dev.map(String),
    heldOut: parsed.heldOut.map(String),
    ...(Array.isArray(parsed.fresh) ? { fresh: parsed.fresh.map(String) } : {}),
  };
}

export interface SuitePerAppManifest {
  requested?: number;
  generated?: number;
  rejected?: Record<string, number>;
  ungroundedTargets?: number;
  planFailures?: number;
  casesWithTransition?: number;
}

export interface SuiteManifest {
  id: string;
  arm: 'baseline' | 'aria-control' | 'dsl' | 'freeform';
  agentVersion?: 1 | 2;
  author: string;
  model: string | null;
  modelDigest: string | null;
  ollamaVersion?: string | null;
  gpu?: string;
  repair: boolean;
  seed: number | null;
  perApp?: Record<string, SuitePerAppManifest>;
  repairStats?: {
    attempted: number;
    accepted: number;
    assertionsChanged: number;
    unreliable: number;
  };
  llm?: {
    calls: number;
    promptTokens: number;
    outputTokens: number;
    wallMs: number;
  };
}

export interface WitnessSummaryItem {
  id: string;
  kind: 'dsl' | 'playwright';
  valid: boolean;
}

export interface MetricsEnv {
  node: string;
  playwright: string;
  ollama: string;
  gpu: string;
}

export interface FrozenHashes {
  baselineSha: string;
  mutantsSha: string;
  promptsSha: string;
  srcSha: string;
  appsSha: string;
}

export interface PerAppMetrics {
  requested: number;
  generated: number;
  rejected: Record<string, number>;
  ungroundedTargets: number;
  broken: number;
  flaky: number;
  kept: Ratio;
  holdoutFalseAlarms: Ratio;
  caught: Ratio;
  caughtIds: string[];
  caughtByAssertion: Ratio;
}

export interface SuiteMetrics {
  id: string;
  arm: SuiteManifest['arm'];
  author: string;
  model: string | null;
  modelDigest: string | null;
  repair: boolean;
  seed: number | null;
  perApp: Record<string, PerAppMetrics>;
  dev: { caught: Ratio };
  heldOut: { caught: Ratio };
  fresh?: { caught: Ratio };
  total: { caught: Ratio };
  repairStats: {
    attempted: number;
    accepted: number;
    assertionsChanged: number;
    unreliable: number;
  };
  llm: {
    calls: number;
    promptTokens: number;
    outputTokens: number;
    wallMs: number;
  };
}

export interface UnionWithControlEntry {
  suite: string;
  perApp: Record<string, { caught: Ratio }>;
  total: { caught: Ratio };
}

export interface MetricsReport {
  schemaVersion: 1;
  runId: string;
  commit: string;
  env: MetricsEnv;
  frozen: FrozenHashes;
  mutants: {
    total: number;
    byClass: Record<string, number>;
    witnessed: Ratio;
    dslCeiling: Ratio;
  };
  suites: SuiteMetrics[];
  cells: Array<{
    arm: string;
    model: string;
    repair: boolean;
    caughtPerSeed: number[];
    of: number;
  }>;
  versusBaseline: Array<{
    suite: string;
    both: number;
    suiteOnly: string[];
    baselineOnly: string[];
  }>;
  unionWithControl?: UnionWithControlEntry[];
  byClass: Array<{
    suite: string;
    class: string;
    caught: Ratio;
  }>;
  injection: Record<string, unknown>;
}

export interface MetricsInput {
  runId: string;
  commit: string;
  env?: Partial<MetricsEnv>;
  frozen?: Partial<FrozenHashes>;
  rows: RawRow[];
  manifests: SuiteManifest[];
  mutants: Mutant[];
  groups?: AppGroupsConfig;
  witnessResults?: WitnessSummaryItem[];
  injection?: Record<string, unknown>;
}

const FILTER_REPS = 5;
const MUTANT_REPS = 3;

// A crashed or partial run must not read as "bug missed".
export function assertCompleteRows(rows: RawRow[], manifests: SuiteManifest[], mutants: Mutant[]): void {
  const repsOf = new Map<string, RawRow[]>();
  for (const r of rows) {
    const key = JSON.stringify([r.suite, r.app, r.phase, r.variant, r.test]);
    repsOf.set(key, [...(repsOf.get(key) ?? []), r]);
  }
  const get = (...key: string[]) => repsOf.get(JSON.stringify(key)) ?? [];
  const check = (got: RawRow[], want: number, label: string) => {
    const reps = got.map((r) => r.rep).sort((a, b) => a - b);
    if (reps.length !== want || reps.some((rep, i) => rep !== i + 1)) {
      throw new Error(`Incomplete run: ${label} has repetitions [${reps.join(',')}], expected 1..${want}`);
    }
  };
  for (const { id } of manifests) {
    const tests = new Set(
      rows.filter((r) => r.suite === id && r.phase === 'filter').map((r) => JSON.stringify([r.app, r.test])),
    );
    for (const key of tests) {
      const [app, name] = JSON.parse(key) as [string, string];
      const filter = get(id, app, 'filter', 'clean', name);
      check(filter, FILTER_REPS, `${id}/${app}/${name} filter`);
      if (filter.some((r) => r.status === 'fail')) continue;
      check(get(id, app, 'holdout', 'clean', name), FILTER_REPS, `${id}/${app}/${name} holdout`);
      for (const m of mutants.filter((x) => x.app === app)) {
        const got = get(id, app, 'mutant', m.id, name);
        const first = got.find((r) => r.rep === 1);
        check(got, first?.status === 'fail' ? MUTANT_REPS : 1, `${id}/${app}/${name} on ${m.id}`);
      }
    }
  }
}

function sortObjectKeys<T>(record: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const key of Object.keys(record).sort()) {
    out[key] = record[key];
  }
  return out;
}

export function computeMetrics(input: MetricsInput): MetricsReport {
  const sortedMutants = [...input.mutants].sort((a, b) => a.id.localeCompare(b.id));
  const mutantsByApp = new Map<string, Mutant[]>();
  const byClassCounts: Record<string, number> = {};

  for (const m of sortedMutants) {
    const list = mutantsByApp.get(m.app) ?? [];
    list.push(m);
    mutantsByApp.set(m.app, list);
    byClassCounts[m.class] = (byClassCounts[m.class] ?? 0) + 1;
  }

  const mutantIds = new Set(sortedMutants.map((m) => m.id));
  const witnessList = (input.witnessResults ?? []).filter((w) => mutantIds.has(w.id));
  const witnessedCount = witnessList.filter((w) => w.valid).length;
  const dslCeilingCount = witnessList.filter((w) => w.valid && w.kind === 'dsl').length;

  const devMutants = input.groups
    ? sortedMutants.filter((m) => input.groups!.dev.includes(m.app))
    : sortedMutants.filter((m) => m.app === 'tasklist');
  const heldOutMutants = input.groups
    ? sortedMutants.filter((m) => input.groups!.heldOut.includes(m.app))
    : sortedMutants.filter((m) => m.app !== 'tasklist');
  const freshMutants = input.groups?.fresh
    ? sortedMutants.filter((m) => input.groups!.fresh!.includes(m.app))
    : null;

  // Index rows by suite -> app -> phase -> variant -> test -> rows
  const rowIndex = new Map<string, RawRow[]>();
  const appsFromRows = new Map<string, Set<string>>();
  for (const row of input.rows) {
    const key = `${row.suite}\0${row.app}\0${row.phase}\0${row.variant}\0${row.test}`;
    const list = rowIndex.get(key) ?? [];
    list.push(row);
    rowIndex.set(key, list);

    const set = appsFromRows.get(row.suite) ?? new Set<string>();
    set.add(row.app);
    appsFromRows.set(row.suite, set);
  }

  // Also collect all distinct filter test names per (suite, app)
  const filterTestsBySuiteApp = new Map<string, Set<string>>();
  for (const row of input.rows) {
    if (row.phase === 'filter' && row.variant === 'clean') {
      const key = `${row.suite}\0${row.app}`;
      const set = filterTestsBySuiteApp.get(key) ?? new Set<string>();
      set.add(row.test);
      filterTestsBySuiteApp.set(key, set);
    }
  }

  const sortedManifests = [...input.manifests].sort((a, b) => a.id.localeCompare(b.id));
  const suiteCaughtSets = new Map<string, Set<string>>();
  const suites: SuiteMetrics[] = [];

  for (const manifest of sortedManifests) {
    const appSet = new Set<string>();
    for (const app of Object.keys(manifest.perApp ?? {})) appSet.add(app);
    for (const app of appsFromRows.get(manifest.id) ?? []) appSet.add(app);
    for (const app of mutantsByApp.keys()) {
      if (manifest.perApp && app in manifest.perApp) appSet.add(app);
    }
    const apps = [...appSet].sort();

    const perApp: Record<string, PerAppMetrics> = {};
    const allCaught = new Set<string>();

    for (const app of apps) {
      const appManifest = manifest.perApp?.[app];
      const testNames = [...(filterTestsBySuiteApp.get(`${manifest.id}\0${app}`) ?? new Set<string>())].sort();

      const keptTests: string[] = [];
      let broken = 0;
      let flaky = 0;

      for (const testName of testNames) {
        const filterRows = rowIndex.get(`${manifest.id}\0${app}\0filter\0clean\0${testName}`) ?? [];
        const passes = filterRows.filter((r) => r.status === 'pass').length;
        const fails = filterRows.filter((r) => r.status === 'fail').length;
        if (passes === FILTER_REPS && fails === 0) {
          keptTests.push(testName);
        } else if (fails === FILTER_REPS && passes === 0) {
          broken += 1;
        } else {
          flaky += 1;
        }
      }

      let holdoutFails = 0;
      let holdoutTotal = 0;
      for (const testName of keptTests) {
        const holdoutRows = rowIndex.get(`${manifest.id}\0${app}\0holdout\0clean\0${testName}`) ?? [];
        holdoutTotal += holdoutRows.length;
        holdoutFails += holdoutRows.filter((r) => r.status === 'fail').length;
      }

      const appMutants = mutantsByApp.get(app) ?? [];
      const caughtIds: string[] = [];
      let caughtByAssertionCount = 0;

      for (const m of appMutants) {
        let mutantCaught = false;
        let mutantCaughtByAssert = false;

        // Only kept tests are eligible to catch a mutant
        for (const testName of keptTests) {
          const mRows = rowIndex.get(`${manifest.id}\0${app}\0mutant\0${m.id}\0${testName}`) ?? [];
          const byRep = new Map<number, RawRow>();
          for (const r of mRows) {
            byRep.set(r.rep, r);
          }
          const repRows = [byRep.get(1), byRep.get(2), byRep.get(3)].filter(
            (r): r is RawRow => r !== undefined,
          );
          if (repRows.length === MUTANT_REPS && repRows.every((r) => r.status === 'fail')) {
            mutantCaught = true;
            if (repRows.every((r) => r.failKind === 'assert')) {
              mutantCaughtByAssert = true;
            }
          }
        }

        if (mutantCaught) {
          caughtIds.push(m.id);
          allCaught.add(m.id);
        }
        if (mutantCaughtByAssert) {
          caughtByAssertionCount += 1;
        }
      }

      caughtIds.sort();
      const requested = appManifest?.requested ?? 10;
      perApp[app] = {
        requested,
        generated: appManifest?.generated ?? testNames.length,
        rejected: sortObjectKeys(appManifest?.rejected ?? {}),
        ungroundedTargets: appManifest?.ungroundedTargets ?? 0,
        broken,
        flaky,
        kept: { n: keptTests.length, of: requested },
        holdoutFalseAlarms: { n: holdoutFails, of: holdoutTotal },
        caught: { n: caughtIds.length, of: appMutants.length },
        caughtIds,
        caughtByAssertion: { n: caughtByAssertionCount, of: appMutants.length },
      };
    }

    suiteCaughtSets.set(manifest.id, allCaught);

    const devCaught = devMutants.filter((m) => allCaught.has(m.id)).length;
    const heldOutCaught = heldOutMutants.filter((m) => allCaught.has(m.id)).length;
    const freshCaught = freshMutants ? freshMutants.filter((m) => allCaught.has(m.id)).length : 0;

    suites.push({
      id: manifest.id,
      arm: manifest.arm,
      author: manifest.author,
      model: manifest.model,
      modelDigest: manifest.modelDigest,
      repair: manifest.repair,
      seed: manifest.seed,
      perApp,
      dev: { caught: { n: devCaught, of: devMutants.length } },
      heldOut: { caught: { n: heldOutCaught, of: heldOutMutants.length } },
      ...(freshMutants ? { fresh: { caught: { n: freshCaught, of: freshMutants.length } } } : {}),
      total: { caught: { n: allCaught.size, of: sortedMutants.length } },
      repairStats: manifest.repairStats ?? {
        attempted: 0,
        accepted: 0,
        assertionsChanged: 0,
        unreliable: 0,
      },
      llm: manifest.llm ?? {
        calls: 0,
        promptTokens: 0,
        outputTokens: 0,
        wallMs: 0,
      },
    });
  }

  // Cells: group dsl/freeform suites by (arm, model, repair)
  const cellGroups = new Map<string, { arm: string; model: string; repair: boolean; entries: Array<{ seed: number; caught: number }> }>();
  for (const s of suites) {
    if ((s.arm === 'dsl' || s.arm === 'freeform') && s.model !== null && s.seed !== null) {
      const key = `${s.arm}\0${s.model}\0${s.repair}`;
      const grp = cellGroups.get(key) ?? { arm: s.arm, model: s.model, repair: s.repair, entries: [] };
      grp.entries.push({ seed: s.seed, caught: s.total.caught.n });
      cellGroups.set(key, grp);
    }
  }
  const cells = [...cellGroups.keys()]
    .sort()
    .map((k) => {
      const g = cellGroups.get(k)!;
      g.entries.sort((a, b) => a.seed - b.seed);
      return {
        arm: g.arm,
        model: g.model,
        repair: g.repair,
        caughtPerSeed: g.entries.map((e) => e.caught),
        of: sortedMutants.length,
      };
    });

  // Versus baseline
  const baselineSuite = suites.find((s) => s.arm === 'baseline' || s.id === 'baseline');
  const baselineCaught = baselineSuite ? (suiteCaughtSets.get(baselineSuite.id) ?? new Set<string>()) : new Set<string>();
  const versusBaseline = baselineSuite
    ? suites
        .filter((s) => s.id !== baselineSuite.id)
        .map((s) => {
          const cur = suiteCaughtSets.get(s.id) ?? new Set<string>();
          const both = [...cur].filter((id) => baselineCaught.has(id)).length;
          const suiteOnly = [...cur].filter((id) => !baselineCaught.has(id)).sort();
          const baselineOnly = [...baselineCaught].filter((id) => !cur.has(id)).sort();
          return { suite: s.id, both, suiteOnly, baselineOnly };
        })
    : [];

  // Union with aria-control (budgeted) for every AI suite
  const controlSuite = suites.find((s) => s.id === 'aria-control');
  const controlCaught = controlSuite ? (suiteCaughtSets.get(controlSuite.id) ?? new Set<string>()) : null;
  const unionWithControl: UnionWithControlEntry[] = controlSuite && controlCaught
    ? suites
        .filter((s) => s.arm === 'dsl' || s.arm === 'freeform')
        .map((s) => {
          const suiteCaught = suiteCaughtSets.get(s.id) ?? new Set<string>();
          const unionPerApp: Record<string, { caught: Ratio }> = {};
          const apps = [...new Set([...Object.keys(s.perApp), ...Object.keys(controlSuite.perApp)])].sort();
          for (const app of apps) {
            const appMutants = mutantsByApp.get(app) ?? [];
            const appUnionCount = appMutants.filter((m) => controlCaught.has(m.id) || suiteCaught.has(m.id)).length;
            unionPerApp[app] = { caught: { n: appUnionCount, of: appMutants.length } };
          }
          const totalUnionCount = sortedMutants.filter((m) => controlCaught.has(m.id) || suiteCaught.has(m.id)).length;
          return {
            suite: s.id,
            perApp: unionPerApp,
            total: { caught: { n: totalUnionCount, of: sortedMutants.length } },
          };
        })
    : [];

  // By class
  const classes = Object.keys(byClassCounts).sort();
  const byClass: Array<{ suite: string; class: string; caught: Ratio }> = [];
  for (const s of suites) {
    const caughtSet = suiteCaughtSets.get(s.id) ?? new Set<string>();
    for (const cls of classes) {
      const clsMutants = sortedMutants.filter((m) => m.class === cls);
      const caughtInClass = clsMutants.filter((m) => caughtSet.has(m.id)).length;
      byClass.push({
        suite: s.id,
        class: cls,
        caught: { n: caughtInClass, of: clsMutants.length },
      });
    }
  }

  return {
    schemaVersion: 1,
    runId: input.runId,
    commit: input.commit,
    env: {
      node: input.env?.node ?? process.version,
      playwright: input.env?.playwright ?? '',
      ollama: input.env?.ollama ?? '',
      gpu: input.env?.gpu ?? '',
    },
    frozen: {
      baselineSha: input.frozen?.baselineSha ?? '',
      mutantsSha: input.frozen?.mutantsSha ?? '',
      promptsSha: input.frozen?.promptsSha ?? '',
      srcSha: input.frozen?.srcSha ?? '',
      appsSha: input.frozen?.appsSha ?? '',
    },
    mutants: {
      total: sortedMutants.length,
      byClass: sortObjectKeys(byClassCounts),
      witnessed: { n: witnessedCount, of: sortedMutants.length },
      dslCeiling: { n: dslCeilingCount, of: sortedMutants.length },
    },
    suites,
    cells,
    versusBaseline,
    ...(unionWithControl.length > 0 ? { unionWithControl } : {}),
    byClass,
    injection: input.injection ?? {},
  };
}
