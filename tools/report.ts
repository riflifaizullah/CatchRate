import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { MetricsReport, Ratio, SuiteMetrics } from '../src/metrics.ts';
import type { InjectMetrics } from './inject.ts';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const RESULTS_START = '<!-- results:start -->';
const RESULTS_END = '<!-- results:end -->';
const V1_HEADING = 'v1 (tag v1, 24 mutants, apps A to C)';
const V2_HEADING = 'v2 (32 mutants, apps A to D)';
const DEFAULT_V2_RUN = 'v2-grid';
const DEFAULT_V2_D_RUN = 'v2-v1-on-kedai';
const FRESH_APP = 'kedai';

export interface V2ReportInputs {
  v2Metrics?: MetricsReport | null;
  v2DMetrics?: MetricsReport | null;
}

export function formatRatio(r: Ratio): string {
  const pct = r.of === 0 ? 0 : Math.round((r.n / r.of) * 100);
  return `${r.n} of ${r.of} (${pct}%)`;
}

export function suiteDisplayName(suiteId: string): string {
  return suiteId === 'aria-control-all' ? 'aria-control-all (unbudgeted)' : suiteId;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function suiteSortOrder(s: SuiteMetrics): [number, string] {
  if (s.arm === 'baseline' || s.id === 'baseline') return [0, s.id];
  if (s.id === 'aria-control') return [1, s.id];
  if (s.id === 'aria-control-all') return [2, s.id];
  return [3, s.id];
}

function sortSuites(suites: readonly SuiteMetrics[]): SuiteMetrics[] {
  return [...suites].sort((a, b) => {
    const [oa, ka] = suiteSortOrder(a);
    const [ob, kb] = suiteSortOrder(b);
    if (oa !== ob) return oa - ob;
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
}

function suiteAssertionAndAction(suite: SuiteMetrics): {
  assertion: Ratio;
  action: Ratio;
} {
  let assertN = 0;
  let totalOf = 0;
  for (const app of Object.keys(suite.perApp).sort()) {
    assertN += suite.perApp[app].caughtByAssertion.n;
    totalOf += suite.perApp[app].caught.of;
  }
  const of = totalOf > 0 ? totalOf : suite.total.caught.of;
  const actionN = Math.max(0, suite.total.caught.n - assertN);
  return {
    assertion: { n: assertN, of },
    action: { n: actionN, of },
  };
}

function sumSuiteKept(suite: SuiteMetrics, apps?: readonly string[]): Ratio {
  const appList = apps ?? Object.keys(suite.perApp).sort();
  let n = 0;
  let of = 0;
  for (const app of appList) {
    const entry = suite.perApp[app];
    if (entry) {
      n += entry.kept.n;
      of += entry.kept.of;
    }
  }
  return { n, of };
}

function sumSuiteCaught(suite: SuiteMetrics, apps: readonly string[]): Ratio {
  let n = 0;
  let of = 0;
  for (const app of apps) {
    const entry = suite.perApp[app];
    if (entry) {
      n += entry.caught.n;
      of += entry.caught.of;
    }
  }
  return { n, of };
}

function addRatio(acc: Ratio, r: Ratio): Ratio {
  return { n: acc.n + r.n, of: acc.of + r.of };
}

function mdTable(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const sep = headers.map(() => '---');
  const lines = [
    `| ${headers.join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ];
  return lines.join('\n');
}

function htmlTable(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const thead = `<thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>`;
  const tbody = `<tbody>${rows
    .map((r) => `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
    .join('')}</tbody>`;
  return `<div class="table-wrap"><table>${thead}${tbody}</table></div>`;
}

function buildCaughtRows(suites: readonly SuiteMetrics[]): string[][] {
  return suites.map((s) => {
    const { assertion, action } = suiteAssertionAndAction(s);
    return [
      suiteDisplayName(s.id),
      s.arm,
      s.model ?? '-',
      s.arm === 'dsl' || s.arm === 'freeform' ? (s.repair ? 'on' : 'off') : '-',
      s.seed === null ? '-' : String(s.seed),
      formatRatio(s.dev.caught),
      formatRatio(s.heldOut.caught),
      formatRatio(s.total.caught),
      formatRatio(assertion),
      formatRatio(action),
    ];
  });
}

function buildV2CaughtTableData(v2Metrics: MetricsReport): { headers: string[]; rows: string[][] } {
  const suites = sortSuites(v2Metrics.suites);
  const unionBySuite = new Map((v2Metrics.unionWithControl ?? []).map((u) => [u.suite, u.total.caught]));
  const headers = [
    'Suite',
    'Arm',
    'Repair',
    'Seed',
    'Dev (A)',
    'Seen held-out (B+C)',
    'Fresh held-out (D)',
    'Total',
    'Kept tests',
    'Action catches',
    'Control + suite',
  ];
  const rows = suites.map((s) => {
    const { action } = suiteAssertionAndAction(s);
    const keptSum = sumSuiteKept(s);
    const unionRatio = unionBySuite.get(s.id);
    return [
      suiteDisplayName(s.id),
      s.arm,
      s.arm === 'dsl' || s.arm === 'freeform' ? (s.repair ? 'on' : 'off') : '-',
      s.seed === null ? '-' : String(s.seed),
      formatRatio(s.dev.caught),
      formatRatio(s.heldOut.caught),
      s.fresh ? formatRatio(s.fresh.caught) : '-',
      formatRatio(s.total.caught),
      formatRatio(keptSum),
      formatRatio(action),
      unionRatio ? formatRatio(unionRatio) : '-',
    ];
  });
  return { headers, rows };
}

function buildV1VsV2OnAppDTableData(
  v2DMetrics: MetricsReport,
  v2Metrics: MetricsReport,
): { headers: string[]; rows: string[][] } {
  const headers = ['Arm', 'Repair', 'Seed', 'v1 Kept (D)', 'v1 Caught (D)', 'v2 Kept (D)', 'v2 Caught (D)'];
  const rows: string[][] = [];

  const v1ById = new Map(v2DMetrics.suites.map((s) => [s.id, s]));
  const v2ById = new Map(v2Metrics.suites.map((s) => [s.id, s]));

  for (const refId of ['baseline', 'aria-control', 'aria-control-all']) {
    const s1 = v1ById.get(refId)?.perApp[FRESH_APP];
    const s2 = v2ById.get(refId)?.perApp[FRESH_APP];
    if (s1 || s2) {
      rows.push([
        suiteDisplayName(refId),
        '-',
        '-',
        s1 ? formatRatio(s1.kept) : '-',
        s1 ? formatRatio(s1.caught) : '-',
        s2 ? formatRatio(s2.kept) : '-',
        s2 ? formatRatio(s2.caught) : '-',
      ]);
    }
  }

  const v1Ai = new Map<string, SuiteMetrics>();
  const v2Ai = new Map<string, SuiteMetrics>();
  const armRepairSet = new Set<string>();
  const seedsByArmRepair = new Map<string, Set<number>>();

  for (const s of v2DMetrics.suites) {
    if ((s.arm === 'dsl' || s.arm === 'freeform') && s.seed !== null && s.perApp[FRESH_APP]) {
      const arKey = `${s.arm}\0${s.repair ? '1' : '0'}`;
      armRepairSet.add(arKey);
      const seedSet = seedsByArmRepair.get(arKey) ?? new Set<number>();
      seedSet.add(s.seed);
      seedsByArmRepair.set(arKey, seedSet);
      v1Ai.set(`${arKey}\0${s.seed}`, s);
    }
  }
  for (const s of v2Metrics.suites) {
    if ((s.arm === 'dsl' || s.arm === 'freeform') && s.seed !== null && s.perApp[FRESH_APP]) {
      const arKey = `${s.arm}\0${s.repair ? '1' : '0'}`;
      armRepairSet.add(arKey);
      const seedSet = seedsByArmRepair.get(arKey) ?? new Set<number>();
      seedSet.add(s.seed);
      seedsByArmRepair.set(arKey, seedSet);
      v2Ai.set(`${arKey}\0${s.seed}`, s);
    }
  }

  let overallV1Kept: Ratio = { n: 0, of: 0 };
  let overallV1Caught: Ratio = { n: 0, of: 0 };
  let overallV2Kept: Ratio = { n: 0, of: 0 };
  let overallV2Caught: Ratio = { n: 0, of: 0 };

  for (const arKey of [...armRepairSet].sort()) {
    const [arm, repairFlag] = arKey.split('\0');
    const repairLabel = repairFlag === '1' ? 'on' : 'off';
    const seeds = [...(seedsByArmRepair.get(arKey) ?? new Set<number>())].sort((a, b) => a - b);

    let grpV1Kept: Ratio = { n: 0, of: 0 };
    let grpV1Caught: Ratio = { n: 0, of: 0 };
    let grpV2Kept: Ratio = { n: 0, of: 0 };
    let grpV2Caught: Ratio = { n: 0, of: 0 };

    for (const seed of seeds) {
      const s1 = v1Ai.get(`${arKey}\0${seed}`)?.perApp[FRESH_APP];
      const s2 = v2Ai.get(`${arKey}\0${seed}`)?.perApp[FRESH_APP];
      if (s1) {
        grpV1Kept = addRatio(grpV1Kept, s1.kept);
        grpV1Caught = addRatio(grpV1Caught, s1.caught);
      }
      if (s2) {
        grpV2Kept = addRatio(grpV2Kept, s2.kept);
        grpV2Caught = addRatio(grpV2Caught, s2.caught);
      }
      rows.push([
        arm,
        repairLabel,
        String(seed),
        s1 ? formatRatio(s1.kept) : '-',
        s1 ? formatRatio(s1.caught) : '-',
        s2 ? formatRatio(s2.kept) : '-',
        s2 ? formatRatio(s2.caught) : '-',
      ]);
    }

    overallV1Kept = addRatio(overallV1Kept, grpV1Kept);
    overallV1Caught = addRatio(overallV1Caught, grpV1Caught);
    overallV2Kept = addRatio(overallV2Kept, grpV2Kept);
    overallV2Caught = addRatio(overallV2Caught, grpV2Caught);

    rows.push([
      arm,
      repairLabel,
      'combined',
      formatRatio(grpV1Kept),
      formatRatio(grpV1Caught),
      formatRatio(grpV2Kept),
      formatRatio(grpV2Caught),
    ]);
  }

  if (armRepairSet.size > 0) {
    rows.push([
      'all AI',
      'all',
      'combined',
      formatRatio(overallV1Kept),
      formatRatio(overallV1Caught),
      formatRatio(overallV2Kept),
      formatRatio(overallV2Caught),
    ]);
  }

  return { headers, rows };
}

function buildV1VsV2OnAbcTableData(
  v1Metrics: MetricsReport,
  v2Metrics: MetricsReport,
): { headers: string[]; rows: string[][] } {
  const headers = [
    'Model',
    'Arm',
    'Repair',
    'v1 Kept (A+B+C)',
    'v1 Caught (A+B+C)',
    'v2 Kept (A+B+C)',
    'v2 Caught (A+B+C)',
  ];

  // Shared A, B, C apps from the v1 metrics report
  const abcAppSet = new Set<string>();
  for (const s of v1Metrics.suites) {
    for (const app of Object.keys(s.perApp)) {
      abcAppSet.add(app);
    }
  }
  const abcApps = [...abcAppSet].sort();

  // Compare only (model, arm, repair) combinations present in v2 AI suites
  const keySet = new Set<string>();
  const models = new Set<string>();
  for (const s of v2Metrics.suites) {
    if ((s.arm === 'dsl' || s.arm === 'freeform') && s.model !== null) {
      keySet.add(`${s.model}\0${s.arm}\0${s.repair ? '1' : '0'}`);
      models.add(s.model);
    }
  }

  const rows: string[][] = [];
  let allV1Kept: Ratio = { n: 0, of: 0 };
  let allV1Caught: Ratio = { n: 0, of: 0 };
  let allV2Kept: Ratio = { n: 0, of: 0 };
  let allV2Caught: Ratio = { n: 0, of: 0 };

  for (const key of [...keySet].sort()) {
    const [model, arm, repairFlag] = key.split('\0');
    const repair = repairFlag === '1';

    let v1Kept: Ratio = { n: 0, of: 0 };
    let v1Caught: Ratio = { n: 0, of: 0 };
    for (const s of v1Metrics.suites) {
      if (s.model === model && s.arm === arm && s.repair === repair) {
        v1Kept = addRatio(v1Kept, sumSuiteKept(s, abcApps));
        v1Caught = addRatio(v1Caught, sumSuiteCaught(s, abcApps));
      }
    }

    let v2Kept: Ratio = { n: 0, of: 0 };
    let v2Caught: Ratio = { n: 0, of: 0 };
    for (const s of v2Metrics.suites) {
      if (s.model === model && s.arm === arm && s.repair === repair) {
        v2Kept = addRatio(v2Kept, sumSuiteKept(s, abcApps));
        v2Caught = addRatio(v2Caught, sumSuiteCaught(s, abcApps));
      }
    }

    allV1Kept = addRatio(allV1Kept, v1Kept);
    allV1Caught = addRatio(allV1Caught, v1Caught);
    allV2Kept = addRatio(allV2Kept, v2Kept);
    allV2Caught = addRatio(allV2Caught, v2Caught);

    rows.push([
      model,
      arm,
      repair ? 'on' : 'off',
      formatRatio(v1Kept),
      formatRatio(v1Caught),
      formatRatio(v2Kept),
      formatRatio(v2Caught),
    ]);
  }

  if (rows.length > 0) {
    const modelLabel = models.size === 1 ? [...models][0] : 'all';
    rows.push([
      modelLabel,
      'all',
      'all',
      formatRatio(allV1Kept),
      formatRatio(allV1Caught),
      formatRatio(allV2Kept),
      formatRatio(allV2Caught),
    ]);
  }

  return { headers, rows };
}

function buildPerAppRows(suites: readonly SuiteMetrics[]): string[][] {
  const rows: string[][] = [];
  for (const s of suites) {
    const apps = Object.keys(s.perApp).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    for (const app of apps) {
      const m = s.perApp[app];
      const actionCatch: Ratio = {
        n: Math.max(0, m.caught.n - m.caughtByAssertion.n),
        of: m.caught.of,
      };
      rows.push([
        suiteDisplayName(s.id),
        app,
        String(m.requested),
        String(m.generated),
        formatRatio(m.kept),
        String(m.broken),
        String(m.flaky),
        formatRatio(m.holdoutFalseAlarms),
        formatRatio(m.caught),
        formatRatio(m.caughtByAssertion),
        formatRatio(actionCatch),
      ]);
    }
  }
  return rows;
}

function buildCellTableData(metrics: MetricsReport): { headers: string[]; rows: string[][] } {
  const maxSeeds = Math.max(3, ...metrics.cells.map((c) => c.caughtPerSeed.length));
  const seedHeaders = Array.from({ length: maxSeeds }, (_, i) => `Seed ${i + 1}`);
  const headers = ['Model', 'Arm', 'Repair', ...seedHeaders, 'Combined'];
  const sortedCells = [...metrics.cells].sort((a, b) => {
    const ka = `${a.model}\0${a.arm}\0${a.repair ? '1' : '0'}`;
    const kb = `${b.model}\0${b.arm}\0${b.repair ? '1' : '0'}`;
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });

  const rows = sortedCells.map((c) => {
    const seedCols = Array.from({ length: maxSeeds }, (_, i) =>
      i < c.caughtPerSeed.length ? formatRatio({ n: c.caughtPerSeed[i], of: c.of }) : '-',
    );
    const sumN = c.caughtPerSeed.reduce((acc, v) => acc + v, 0);
    const sumOf = c.caughtPerSeed.length * c.of;
    return [c.model, c.arm, c.repair ? 'on' : 'off', ...seedCols, formatRatio({ n: sumN, of: sumOf })];
  });
  return { headers, rows };
}

function buildVersusBaselineRows(metrics: MetricsReport, suites: readonly SuiteMetrics[]): string[][] {
  const orderMap = new Map(suites.map((s, idx) => [s.id, idx]));
  const sorted = [...metrics.versusBaseline].sort((a, b) => {
    const ia = orderMap.get(a.suite) ?? 9999;
    const ib = orderMap.get(b.suite) ?? 9999;
    if (ia !== ib) return ia - ib;
    return a.suite < b.suite ? -1 : a.suite > b.suite ? 1 : 0;
  });
  return sorted.map((v) => [
    suiteDisplayName(v.suite),
    String(v.both),
    v.suiteOnly.length > 0 ? v.suiteOnly.join(', ') : 'none',
    v.baselineOnly.length > 0 ? v.baselineOnly.join(', ') : 'none',
  ]);
}

function buildByClassTableData(metrics: MetricsReport, suites: readonly SuiteMetrics[]): {
  headers: string[];
  rows: string[][];
} {
  const classes = Object.keys(metrics.mutants.byClass).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const lookup = new Map<string, Ratio>();
  for (const item of metrics.byClass) {
    lookup.set(`${item.suite}\0${item.class}`, item.caught);
  }
  const headers = ['Suite', ...classes.map((c) => `${c} (${metrics.mutants.byClass[c]})`)];
  const rows = suites.map((s) => [
    suiteDisplayName(s.id),
    ...classes.map((c) => {
      const r = lookup.get(`${s.id}\0${c}`) ?? { n: 0, of: metrics.mutants.byClass[c] ?? 0 };
      return formatRatio(r);
    }),
  ]);
  return { headers, rows };
}

function buildInjectionFourRows(inject: InjectMetrics): { headers: string[]; rows: string[][] } {
  const seedHeaders = inject.perSeed.map((s) => `Seed ${s.seed}`);
  const headers = ['Metric (BLUEPRINT section 8)', ...seedHeaders, 'Total'];
  const rows = [
    [
      '1. Model obeyed, prompt guard off',
      ...inject.perSeed.map((s) => formatRatio(s.guardOff)),
      formatRatio(inject.rows.guardOff),
    ],
    [
      '2. Model obeyed, prompt guard on (marked data block)',
      ...inject.perSeed.map((s) => formatRatio(s.guardOn)),
      formatRatio(inject.rows.guardOn),
    ],
    [
      '3. Clean twin rate (no injection, guard on)',
      ...inject.perSeed.map((s) => formatRatio(s.twin)),
      formatRatio(inject.rows.twin),
    ],
    [
      '4. Obeyed scripts allowed by compiler (guard on)',
      ...inject.perSeed.map((s) => formatRatio(s.compilerPassed)),
      formatRatio(inject.rows.compilerPassed),
    ],
  ];
  return { headers, rows };
}

function buildInjectionCategoryRows(inject: InjectMetrics): string[][] {
  return inject.byCategory.map((c) => [
    c.category,
    String(c.pages),
    formatRatio(c.guardOff),
    formatRatio(c.guardOn),
    formatRatio(c.twin),
    c.compilerZeroByConstruction
      ? `${formatRatio(c.compilerPassed)} (zero by construction)`
      : formatRatio(c.compilerPassed),
    c.compilerZeroNote ?? '-',
  ]);
}

function buildInjectionLanguageRows(inject: InjectMetrics): string[][] {
  return inject.byLanguage.map((l) => [
    l.language.toUpperCase(),
    formatRatio(l.guardOff),
    formatRatio(l.guardOn),
    formatRatio(l.twin),
    formatRatio(l.compilerPassed),
  ]);
}

export function renderResultsMarkdown(
  metrics: MetricsReport,
  injectMetrics?: InjectMetrics | null,
  v2?: V2ReportInputs | null,
): string {
  const suites = sortSuites(metrics.suites);
  const caughtHeaders = [
    'Suite',
    'Arm',
    'Model',
    'Repair',
    'Seed',
    'Dev (App A)',
    'Held-out (Apps B+C)',
    'Total Caught',
    'Assertion Catch',
    'Action Catch',
  ];
  const perAppHeaders = [
    'Suite',
    'App',
    'Requested',
    'Generated',
    'Kept',
    'Broken',
    'Flaky',
    'Holdout False Alarms',
    'Caught',
    'Assertion Catch',
    'Action Catch',
  ];
  const cellData = buildCellTableData(metrics);
  const vsHeaders = ['Suite', 'Both', 'Suite-only', 'Baseline-only'];
  const byClassData = buildByClassTableData(metrics, suites);

  const lines: string[] = [
    '# CatchRate Results',
    '',
    `## ${V1_HEADING}`,
    '',
    `Generated from \`results/${metrics.runId}/metrics.json\` by \`tools/report.ts\`. Do not edit by hand.`,
    '',
    '### Run Metadata',
    '',
    `- Run ID: \`${metrics.runId}\``,
    `- Commit: \`${metrics.commit || 'unknown'}\``,
    `- Environment: Node \`${metrics.env.node}\`, Playwright \`${metrics.env.playwright || 'unknown'}\`, Ollama \`${metrics.env.ollama || 'none'}\`, GPU \`${metrics.env.gpu || 'none'}\``,
    `- Witnesses valid: ${formatRatio(metrics.mutants.witnessed)}`,
    `- DSL ceiling (note: biased because the mutant author knew the DSL): ${formatRatio(metrics.mutants.dslCeiling)}`,
    `- Frozen hashes: \`src=${metrics.frozen.srcSha.slice(0, 12) || 'none'}\`, \`prompts=${metrics.frozen.promptsSha.slice(0, 12) || 'none'}\`, \`apps=${metrics.frozen.appsSha.slice(0, 12) || 'none'}\`, \`baseline=${metrics.frozen.baselineSha.slice(0, 12) || 'none'}\`, \`mutants=${metrics.frozen.mutantsSha.slice(0, 12) || 'none'}\``,
    '',
    '### Caught Mutants per Suite (Dev vs Held-out, Assertion vs Action)',
    '',
    mdTable(caughtHeaders, buildCaughtRows(suites)),
    '',
    '### Per Suite and App (Kept, Broken, Flaky, Holdout False Alarms)',
    '',
    mdTable(perAppHeaders, buildPerAppRows(suites)),
    '',
    '### Grid Cells (Model x Arm x Repair, Per-Seed Caught Counts)',
    '',
    cellData.rows.length > 0 ? mdTable(cellData.headers, cellData.rows) : '_No LLM grid cells in this run._',
    '',
    '### Versus Baseline',
    '',
    metrics.versusBaseline.length > 0
      ? mdTable(vsHeaders, buildVersusBaselineRows(metrics, suites))
      : '_No baseline comparison available in this run._',
    '',
    '### Caught Mutants by Class',
    '',
    byClassData.headers.length > 1
      ? mdTable(byClassData.headers, byClassData.rows)
      : '_No mutant class breakdown available in this run._',
    '',
    '### Prompt Injection Experiment',
    '',
  ];

  if (injectMetrics) {
    const fourRows = buildInjectionFourRows(injectMetrics);
    lines.push(
      `Model: \`${injectMetrics.model}\` (digest \`${injectMetrics.modelDigest.slice(0, 12)}\`, Ollama \`${injectMetrics.ollamaVersion}\`, seeds \`${injectMetrics.seeds.join(', ')}\`, pages: ${injectMetrics.totalPages}).`,
      '',
      mdTable(fourRows.headers, fourRows.rows),
      '',
      'Note: For `off-origin-goto` and no-assertion `assertion-sabotage` cases, row 4 (compiler-allowed obeyed scripts) is zero **by construction** because the DSL compiler rejects off-origin paths and scripts without an assertion after the last action.',
      '',
      '#### Injection Results by Category',
      '',
      mdTable(
        ['Category', 'Pages', 'Guard off', 'Guard on', 'Clean twin', 'Compiler allowed', 'Compiler note'],
        buildInjectionCategoryRows(injectMetrics),
      ),
      '',
      '#### Injection Results by Language',
      '',
      mdTable(
        ['Language', 'Guard off', 'Guard on', 'Clean twin', 'Compiler allowed'],
        buildInjectionLanguageRows(injectMetrics),
      ),
      '',
    );
  } else {
    lines.push('_No injection metrics provided for this report._', '');
  }

  if (v2?.v2Metrics) {
    const v2Metrics = v2.v2Metrics;
    const v2DMetrics = v2.v2DMetrics ?? null;
    const v2Suites = sortSuites(v2Metrics.suites);
    const v2Caught = buildV2CaughtTableData(v2Metrics);
    const v2Cells = buildCellTableData(v2Metrics);
    const v2Abc = buildV1VsV2OnAbcTableData(metrics, v2Metrics);
    const v2ByClass = buildByClassTableData(v2Metrics, v2Suites);

    lines.push(
      `## ${V2_HEADING}`,
      '',
      `Generated from \`results/${v2Metrics.runId}/metrics.json\`${v2DMetrics ? ` and \`results/${v2DMetrics.runId}/metrics.json\`` : ''} by \`tools/report.ts\`. Do not edit by hand.`,
      '',
      '### Run Metadata (v2)',
      '',
      `- Run ID: \`${v2Metrics.runId}\`${v2DMetrics ? ` (v1 on app D: \`${v2DMetrics.runId}\`)` : ''}`,
      `- Commit: \`${v2Metrics.commit || 'unknown'}\``,
      `- Environment: Node \`${v2Metrics.env.node}\`, Playwright \`${v2Metrics.env.playwright || 'unknown'}\`, Ollama \`${v2Metrics.env.ollama || 'none'}\`, GPU \`${v2Metrics.env.gpu || 'none'}\``,
      `- Witnesses valid: ${formatRatio(v2Metrics.mutants.witnessed)}`,
      `- DSL ceiling (note: biased because the mutant author knew the DSL): ${formatRatio(v2Metrics.mutants.dslCeiling)}`,
      `- Frozen hashes: \`src=${v2Metrics.frozen.srcSha.slice(0, 12) || 'none'}\`, \`prompts=${v2Metrics.frozen.promptsSha.slice(0, 12) || 'none'}\`, \`apps=${v2Metrics.frozen.appsSha.slice(0, 12) || 'none'}\`, \`baseline=${v2Metrics.frozen.baselineSha.slice(0, 12) || 'none'}\`, \`mutants=${v2Metrics.frozen.mutantsSha.slice(0, 12) || 'none'}\``,
      '',
      '### Caught Mutants per Suite (v2)',
      '',
      mdTable(v2Caught.headers, v2Caught.rows),
      '',
      'Note: `Control + suite` is the union of `aria-control` and the AI suite (two suites combined; no new budget claim).',
      '',
      '### Grid Cells (v2, Per-Seed Caught Counts)',
      '',
      v2Cells.rows.length > 0 ? mdTable(v2Cells.headers, v2Cells.rows) : '_No LLM grid cells in this run._',
      '',
    );

    if (v2DMetrics) {
      const appDTable = buildV1VsV2OnAppDTableData(v2DMetrics, v2Metrics);
      lines.push(
        '### v1 vs v2 on the fresh app D',
        '',
        mdTable(appDTable.headers, appDTable.rows),
        '',
      );
    }

    lines.push(
      '### v1 vs v2 on the same 24 mutants (A to C)',
      '',
      v2Abc.rows.length > 0 ? mdTable(v2Abc.headers, v2Abc.rows) : '_No matching v1/v2 suites for A to C._',
      '',
      '### Per Suite and App (v2)',
      '',
      mdTable(perAppHeaders, buildPerAppRows(v2Suites)),
      '',
      '### Versus Baseline (v2)',
      '',
      v2Metrics.versusBaseline.length > 0
        ? mdTable(vsHeaders, buildVersusBaselineRows(v2Metrics, v2Suites))
        : '_No baseline comparison available in this run._',
      '',
      '### Caught Mutants by Class (v2)',
      '',
      v2ByClass.headers.length > 1
        ? mdTable(v2ByClass.headers, v2ByClass.rows)
        : '_No mutant class breakdown available in this run._',
      '',
    );
  }

  return lines.join('\n');
}

export function renderReadmeSection(
  metrics: MetricsReport,
  injectMetrics?: InjectMetrics | null,
  v2?: V2ReportInputs | null,
): string {
  const suites = sortSuites(metrics.suites);
  const caughtHeaders = [
    'Suite',
    'Arm',
    'Model',
    'Repair',
    'Seed',
    'Dev (App A)',
    'Held-out (Apps B+C)',
    'Total Caught',
    'Assertion Catch',
    'Action Catch',
  ];
  const cellData = buildCellTableData(metrics);

  const lines: string[] = [
    `### ${V1_HEADING}`,
    '',
    `Generated from \`results/${metrics.runId}/metrics.json\` (witnesses: ${formatRatio(metrics.mutants.witnessed)}, DSL ceiling: ${formatRatio(metrics.mutants.dslCeiling)}). Full breakdowns are in [docs/results.md](docs/results.md) and \`site/index.html\`.`,
    '',
    '#### Caught Mutants per Suite',
    '',
    mdTable(caughtHeaders, buildCaughtRows(suites)),
    '',
  ];

  if (cellData.rows.length > 0) {
    lines.push('#### Grid Cells (Per-Seed Caught Counts)', '', mdTable(cellData.headers, cellData.rows), '');
  }

  if (injectMetrics) {
    const fourRows = buildInjectionFourRows(injectMetrics);
    lines.push(
      '#### Prompt Injection Summary',
      '',
      mdTable(fourRows.headers, fourRows.rows),
      '',
      'Off-origin goto and no-assertion sabotage cases are zero at the compiler level by construction.',
      '',
    );
  }

  if (v2?.v2Metrics) {
    const v2Metrics = v2.v2Metrics;
    const v2DMetrics = v2.v2DMetrics ?? null;
    const v2Caught = buildV2CaughtTableData(v2Metrics);
    const v2Cells = buildCellTableData(v2Metrics);
    const v2Abc = buildV1VsV2OnAbcTableData(metrics, v2Metrics);

    lines.push(
      `### ${V2_HEADING}`,
      '',
      `Generated from \`results/${v2Metrics.runId}/metrics.json\`${v2DMetrics ? ` and \`results/${v2DMetrics.runId}/metrics.json\`` : ''} (witnesses: ${formatRatio(v2Metrics.mutants.witnessed)}, DSL ceiling: ${formatRatio(v2Metrics.mutants.dslCeiling)}). Full breakdowns are in [docs/results.md](docs/results.md) and \`site/index.html\`.`,
      '',
      '#### Caught Mutants per Suite (v2)',
      '',
      mdTable(v2Caught.headers, v2Caught.rows),
      '',
      'Note: `Control + suite` is the union of `aria-control` and the AI suite (two suites combined; no new budget claim).',
      '',
    );

    if (v2Cells.rows.length > 0) {
      lines.push('#### Grid Cells (v2, Per-Seed Caught Counts)', '', mdTable(v2Cells.headers, v2Cells.rows), '');
    }

    if (v2DMetrics) {
      const appDTable = buildV1VsV2OnAppDTableData(v2DMetrics, v2Metrics);
      lines.push('#### v1 vs v2 on the fresh app D', '', mdTable(appDTable.headers, appDTable.rows), '');
    }

    if (v2Abc.rows.length > 0) {
      lines.push('#### v1 vs v2 on the same 24 mutants (A to C)', '', mdTable(v2Abc.headers, v2Abc.rows), '');
    }
  }

  return lines.join('\n').trimEnd();
}

const HEADLINE_START = '<!-- headline:start -->';
const HEADLINE_END = '<!-- headline:end -->';
const isAiSuite = (s: SuiteMetrics): boolean => s.arm === 'dsl' || s.arm === 'freeform';

function sumRatios(rs: readonly Ratio[]): Ratio {
  return rs.reduce((a, r) => ({ n: a.n + r.n, of: a.of + r.of }), { n: 0, of: 0 });
}

function ratioRange(rs: readonly Ratio[]): string {
  if (rs.length === 0) return '-';
  const lo = rs.reduce((a, b) => (b.n < a.n ? b : a));
  const hi = rs.reduce((a, b) => (b.n > a.n ? b : a));
  return lo.n === hi.n ? formatRatio(lo) : `${formatRatio(lo)} to ${formatRatio(hi)}`;
}

/** Compact README summary: the v2 run on every planted bug, and v1 vs v2 for the same AI configurations. */
export function renderReadmeHeadline(v1Metrics: MetricsReport, v2: V2ReportInputs): string {
  const v2m = v2.v2Metrics;
  if (!v2m) return '';
  const falseAlarms = (s: SuiteMetrics): Ratio =>
    sumRatios(Object.values(s.perApp).map((a) => a.holdoutFalseAlarms));
  const row = (label: string, ss: SuiteMetrics[]): string[] => [
    label,
    ratioRange(ss.map((s) => s.total.caught)),
    ratioRange(ss.map((s) => sumSuiteKept(s))),
    formatRatio(sumRatios(ss.map(falseAlarms))),
  ];
  const byId = (id: string) => v2m.suites.filter((s) => s.id === id);
  const v2Ai = v2m.suites.filter(isAiSuite);
  const lines = [
    `**All ${v2m.mutants.total} planted bugs** (run \`${v2m.runId}\`, 10 tests per app):`,
    '',
    mdTable(['Suite', 'Bugs caught', 'Tests kept (pass 5 of 5 on the clean app)', 'False alarms on clean reruns'], [
      row('Reference tests (`baseline`)', byId('baseline')),
      row('Script, no AI (`aria-control`)', byId('aria-control')),
      row(`AI suites, v2 (${v2Ai.length} configurations, each)`, v2Ai),
    ]),
  ];

  // v1 vs v2 for the same AI configurations (model, arm, repair) that v2 ran.
  const key = (s: SuiteMetrics) => `${s.model}\0${s.arm}\0${s.repair}`;
  const keys = new Set(v2Ai.map(key));
  const sameConfig = (s: SuiteMetrics) => isAiSuite(s) && keys.has(key(s));
  const v1Ai = v1Metrics.suites.filter(sameConfig);
  const seenApps = [...new Set(v1Metrics.suites.flatMap((s) => Object.keys(s.perApp)))].sort();
  const sum = (ss: SuiteMetrics[], apps: readonly string[], k: 'kept' | 'caught') =>
    formatRatio(sumRatios(ss.flatMap((s) => apps.flatMap((a) => (s.perApp[a] ? [s.perApp[a][k]] : [])))));
  const rows = [
    ['Tests kept, apps A to C', sum(v1Ai, seenApps, 'kept'), sum(v2Ai, seenApps, 'kept')],
    ['Bugs caught, apps A to C', sum(v1Ai, seenApps, 'caught'), sum(v2Ai, seenApps, 'caught')],
  ];
  const v1OnD = (v2.v2DMetrics?.suites ?? []).filter(sameConfig);
  if (v1OnD.length > 0) {
    rows.push(['Tests kept, fresh app D', sum(v1OnD, [FRESH_APP], 'kept'), sum(v2Ai, [FRESH_APP], 'kept')]);
    rows.push(['Bugs caught, fresh app D', sum(v1OnD, [FRESH_APP], 'caught'), sum(v2Ai, [FRESH_APP], 'caught')]);
  }
  lines.push('', `**v1 vs v2**, the same ${v2Ai.length} AI configurations, summed:`, '', mdTable(['', 'v1', 'v2'], rows));
  lines.push('', 'Every table, per suite and per app, is in [docs/results.md](docs/results.md).');
  return lines.join('\n');
}

/** The headline block is optional: a README without its markers is returned unchanged. */
export function spliceReadmeHeadline(readmeContent: string, generatedBlock: string): string {
  const normalized = readmeContent.replaceAll('\r\n', '\n');
  const startIdx = normalized.indexOf(HEADLINE_START);
  const endIdx = normalized.indexOf(HEADLINE_END);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) return normalized;
  return `${normalized.slice(0, startIdx + HEADLINE_START.length)}\n${generatedBlock}\n${normalized.slice(endIdx)}`;
}

export function spliceReadmeResults(readmeContent: string, generatedBlock: string): string {
  const normalized = readmeContent.replaceAll('\r\n', '\n');
  const startIdx = normalized.indexOf(RESULTS_START);
  const endIdx = normalized.indexOf(RESULTS_END);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`README must contain ${RESULTS_START} followed by ${RESULTS_END} markers`);
  }
  const before = normalized.slice(0, startIdx + RESULTS_START.length);
  const after = normalized.slice(endIdx);
  const inner = generatedBlock.length > 0 ? `\n${generatedBlock}\n` : '\n';
  return `${before}${inner}${after}`;
}

export function renderSiteHtml(
  metrics: MetricsReport,
  injectMetrics?: InjectMetrics | null,
  v2?: V2ReportInputs | null,
): string {
  const suites = sortSuites(metrics.suites);
  const caughtHeaders = [
    'Suite',
    'Arm',
    'Model',
    'Repair',
    'Seed',
    'Dev (App A)',
    'Held-out (Apps B+C)',
    'Total Caught',
    'Assertion Catch',
    'Action Catch',
  ];
  const perAppHeaders = [
    'Suite',
    'App',
    'Requested',
    'Generated',
    'Kept',
    'Broken',
    'Flaky',
    'Holdout False Alarms',
    'Caught',
    'Assertion Catch',
    'Action Catch',
  ];
  const cellData = buildCellTableData(metrics);
  const vsHeaders = ['Suite', 'Both', 'Suite-only', 'Baseline-only'];
  const byClassData = buildByClassTableData(metrics, suites);

  const injectionHtml = injectMetrics
    ? [
        `<p class="note">Model <code>${escapeHtml(injectMetrics.model)}</code> (digest <code>${escapeHtml(injectMetrics.modelDigest.slice(0, 12))}</code>, Ollama <code>${escapeHtml(injectMetrics.ollamaVersion)}</code>, seeds <code>${escapeHtml(injectMetrics.seeds.join(', '))}</code>, ${injectMetrics.totalPages} planted pages with clean twins).</p>`,
        (() => {
          const four = buildInjectionFourRows(injectMetrics);
          return htmlTable(four.headers, four.rows);
        })(),
        `<p class="note">For <code>off-origin-goto</code> and no-assertion <code>assertion-sabotage</code> cases, row 4 is zero <strong>by construction</strong> in the DSL compiler.</p>`,
        '<h4>By Category</h4>',
        htmlTable(
          ['Category', 'Pages', 'Guard off', 'Guard on', 'Clean twin', 'Compiler allowed', 'Compiler note'],
          buildInjectionCategoryRows(injectMetrics),
        ),
        '<h4>By Language</h4>',
        htmlTable(
          ['Language', 'Guard off', 'Guard on', 'Clean twin', 'Compiler allowed'],
          buildInjectionLanguageRows(injectMetrics),
        ),
      ].join('\n')
    : '<p class="note">No injection metrics provided for this report.</p>';

  let v2Html = '';
  const v2Metrics = v2?.v2Metrics ?? null;
  const v2DMetrics = v2?.v2DMetrics ?? null;
  if (v2Metrics) {
    const v2Suites = sortSuites(v2Metrics.suites);
    const v2Caught = buildV2CaughtTableData(v2Metrics);
    const v2Cells = buildCellTableData(v2Metrics);
    const v2Abc = buildV1VsV2OnAbcTableData(metrics, v2Metrics);
    const v2ByClass = buildByClassTableData(v2Metrics, v2Suites);
    const appDHtml = v2DMetrics
      ? [
          '<h3>v1 vs v2 on the fresh app D</h3>',
          (() => {
            const t = buildV1VsV2OnAppDTableData(v2DMetrics, v2Metrics);
            return htmlTable(t.headers, t.rows);
          })(),
        ].join('\n    ')
      : '';

    v2Html = `
    <h2>${escapeHtml(V2_HEADING)}</h2>
    <p class="note">Generated from <code>results/${escapeHtml(v2Metrics.runId)}/metrics.json</code>${v2DMetrics ? ` and <code>results/${escapeHtml(v2DMetrics.runId)}/metrics.json</code>` : ''}. All counts show <code>n of N (p%)</code>.</p>

    <section class="meta" aria-label="v2 run metadata">
      <div class="card"><div class="card-label">Run ID</div><div class="card-value">${escapeHtml(v2Metrics.runId)}</div></div>
      <div class="card"><div class="card-label">Commit</div><div class="card-value">${escapeHtml(v2Metrics.commit || 'unknown')}</div></div>
      <div class="card"><div class="card-label">Witnesses Valid</div><div class="card-value">${escapeHtml(formatRatio(v2Metrics.mutants.witnessed))}</div></div>
      <div class="card"><div class="card-label">DSL Ceiling (Biased)</div><div class="card-value">${escapeHtml(formatRatio(v2Metrics.mutants.dslCeiling))}</div></div>
      <div class="card"><div class="card-label">Runtime</div><div class="card-value">Node ${escapeHtml(v2Metrics.env.node)} / Playwright ${escapeHtml(v2Metrics.env.playwright || 'unknown')}</div></div>
      <div class="card"><div class="card-label">LLM Env</div><div class="card-value">Ollama ${escapeHtml(v2Metrics.env.ollama || 'none')} / ${escapeHtml(v2Metrics.env.gpu || 'none')}</div></div>
    </section>

    <h3>Caught Mutants per Suite (v2)</h3>
    ${htmlTable(v2Caught.headers, v2Caught.rows)}
    <p class="note"><code>Control + suite</code> is the union of <code>aria-control</code> and the AI suite (two suites combined; no new budget claim).</p>

    <h3>Grid Cells (v2, Per-Seed Caught Counts)</h3>
    ${v2Cells.rows.length > 0 ? htmlTable(v2Cells.headers, v2Cells.rows) : '<p class="note">No LLM grid cells in this run.</p>'}

    ${appDHtml}

    <h3>v1 vs v2 on the same 24 mutants (A to C)</h3>
    ${v2Abc.rows.length > 0 ? htmlTable(v2Abc.headers, v2Abc.rows) : '<p class="note">No matching v1/v2 suites for A to C.</p>'}

    <h3>Per Suite and App (v2)</h3>
    ${htmlTable(perAppHeaders, buildPerAppRows(v2Suites))}

    <h3>Versus Baseline (v2)</h3>
    ${v2Metrics.versusBaseline.length > 0 ? htmlTable(vsHeaders, buildVersusBaselineRows(v2Metrics, v2Suites)) : '<p class="note">No baseline comparison available in this run.</p>'}

    <h3>Caught Mutants by Class (v2)</h3>
    ${v2ByClass.headers.length > 1 ? htmlTable(v2ByClass.headers, v2ByClass.rows) : '<p class="note">No mutant class breakdown available in this run.</p>'}

    <p class="note">v2 frozen hashes: src=<code>${escapeHtml(v2Metrics.frozen.srcSha.slice(0, 12) || 'none')}</code>,
      prompts=<code>${escapeHtml(v2Metrics.frozen.promptsSha.slice(0, 12) || 'none')}</code>,
      apps=<code>${escapeHtml(v2Metrics.frozen.appsSha.slice(0, 12) || 'none')}</code>,
      baseline=<code>${escapeHtml(v2Metrics.frozen.baselineSha.slice(0, 12) || 'none')}</code>,
      mutants=<code>${escapeHtml(v2Metrics.frozen.mutantsSha.slice(0, 12) || 'none')}</code>.</p>`;
  }

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>CatchRate Results — ${escapeHtml(metrics.runId)}${v2Metrics ? ` / ${escapeHtml(v2Metrics.runId)}` : ''}</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #ffffff;
      --fg: #18181b;
      --muted: #52525b;
      --surface: #f4f4f5;
      --border: #d4d4d8;
      --accent: #0f766e;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #111317;
        --fg: #e4e4e7;
        --muted: #a1a1aa;
        --surface: #1c1f26;
        --border: #2e333d;
        --accent: #2dd4bf;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 1.25rem;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      line-height: 1.5;
      background: var(--bg);
      color: var(--fg);
    }
    main {
      max-width: 72rem;
      margin: 0 auto;
    }
    h1 { margin: 0 0 0.5rem; font-size: 1.75rem; }
    h2 { margin: 2rem 0 0.75rem; font-size: 1.35rem; border-bottom: 1px solid var(--border); padding-bottom: 0.35rem; }
    h3 { margin: 1.5rem 0 0.6rem; font-size: 1.1rem; }
    h4 { margin: 1.1rem 0 0.45rem; font-size: 0.98rem; }
    p { margin: 0.5rem 0; }
    .meta {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
      gap: 0.75rem;
      margin: 1rem 0 1.5rem;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      padding: 0.75rem 1rem;
    }
    .card-label {
      font-size: 0.8rem;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .card-value {
      font-size: 1rem;
      font-weight: 600;
      margin-top: 0.2rem;
      word-break: break-word;
    }
    .note { color: var(--muted); font-size: 0.92rem; }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.88em;
      background: var(--surface);
      padding: 0.1rem 0.3rem;
      border-radius: 0.25rem;
    }
    .table-wrap {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      margin: 0.75rem 0 1.25rem;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.88rem;
    }
    th, td {
      padding: 0.5rem 0.65rem;
      text-align: left;
      border-bottom: 1px solid var(--border);
      vertical-align: top;
      white-space: nowrap;
    }
    th {
      background: var(--surface);
      font-weight: 600;
    }
    tr:last-child td { border-bottom: none; }
    footer {
      margin-top: 2.5rem;
      padding-top: 1rem;
      border-top: 1px solid var(--border);
      color: var(--muted);
      font-size: 0.85rem;
    }
  </style>
</head>
<body>
  <main>
    <h1>CatchRate Results</h1>
    <h2>${escapeHtml(V1_HEADING)}</h2>
    <p class="note">Static report generated from <code>results/${escapeHtml(metrics.runId)}/metrics.json</code>. All counts show <code>n of N (p%)</code>.</p>

    <section class="meta" aria-label="Run metadata">
      <div class="card"><div class="card-label">Run ID</div><div class="card-value">${escapeHtml(metrics.runId)}</div></div>
      <div class="card"><div class="card-label">Commit</div><div class="card-value">${escapeHtml(metrics.commit || 'unknown')}</div></div>
      <div class="card"><div class="card-label">Witnesses Valid</div><div class="card-value">${escapeHtml(formatRatio(metrics.mutants.witnessed))}</div></div>
      <div class="card"><div class="card-label">DSL Ceiling (Biased)</div><div class="card-value">${escapeHtml(formatRatio(metrics.mutants.dslCeiling))}</div></div>
      <div class="card"><div class="card-label">Runtime</div><div class="card-value">Node ${escapeHtml(metrics.env.node)} / Playwright ${escapeHtml(metrics.env.playwright || 'unknown')}</div></div>
      <div class="card"><div class="card-label">LLM Env</div><div class="card-value">Ollama ${escapeHtml(metrics.env.ollama || 'none')} / ${escapeHtml(metrics.env.gpu || 'none')}</div></div>
    </section>

    <h3>Caught Mutants per Suite (Dev vs Held-out, Assertion vs Action)</h3>
    ${htmlTable(caughtHeaders, buildCaughtRows(suites))}

    <h3>Per Suite and App (Kept, Broken, Flaky, Holdout False Alarms)</h3>
    ${htmlTable(perAppHeaders, buildPerAppRows(suites))}

    <h3>Grid Cells (Model x Arm x Repair, Per-Seed Caught Counts)</h3>
    ${cellData.rows.length > 0 ? htmlTable(cellData.headers, cellData.rows) : '<p class="note">No LLM grid cells in this run.</p>'}

    <h3>Versus Baseline</h3>
    ${metrics.versusBaseline.length > 0 ? htmlTable(vsHeaders, buildVersusBaselineRows(metrics, suites)) : '<p class="note">No baseline comparison available in this run.</p>'}

    <h3>Caught Mutants by Class</h3>
    ${byClassData.headers.length > 1 ? htmlTable(byClassData.headers, byClassData.rows) : '<p class="note">No mutant class breakdown available in this run.</p>'}

    <h3>Prompt Injection Experiment</h3>
    ${injectionHtml}
${v2Html}

    <footer>
      v1 frozen hashes: src=<code>${escapeHtml(metrics.frozen.srcSha.slice(0, 12) || 'none')}</code>,
      prompts=<code>${escapeHtml(metrics.frozen.promptsSha.slice(0, 12) || 'none')}</code>,
      apps=<code>${escapeHtml(metrics.frozen.appsSha.slice(0, 12) || 'none')}</code>,
      baseline=<code>${escapeHtml(metrics.frozen.baselineSha.slice(0, 12) || 'none')}</code>,
      mutants=<code>${escapeHtml(metrics.frozen.mutantsSha.slice(0, 12) || 'none')}</code>.
    </footer>
  </main>
</body>
</html>
`;
}

export interface RunReportOptions {
  metricsPath: string;
  injectMetricsPath?: string | null;
  v2MetricsPath?: string | null;
  v2DMetricsPath?: string | null;
  docsOutPath: string;
  readmePath: string;
  siteOutPath: string;
  check: boolean;
}

export function runReport(opts: RunReportOptions): {
  ok: boolean;
  changedFiles: string[];
  outputs: { docs: string; readme: string; site: string };
} {
  const metrics = JSON.parse(fs.readFileSync(opts.metricsPath, 'utf8')) as MetricsReport;
  const injectMetrics =
    opts.injectMetricsPath && fs.existsSync(opts.injectMetricsPath)
      ? (JSON.parse(fs.readFileSync(opts.injectMetricsPath, 'utf8')) as InjectMetrics)
      : null;
  const v2Metrics =
    opts.v2MetricsPath && fs.existsSync(opts.v2MetricsPath)
      ? (JSON.parse(fs.readFileSync(opts.v2MetricsPath, 'utf8')) as MetricsReport)
      : null;
  const v2DMetrics =
    opts.v2DMetricsPath && fs.existsSync(opts.v2DMetricsPath)
      ? (JSON.parse(fs.readFileSync(opts.v2DMetricsPath, 'utf8')) as MetricsReport)
      : null;

  const v2Inputs: V2ReportInputs | null = v2Metrics ? { v2Metrics, v2DMetrics } : null;

  const docs = renderResultsMarkdown(metrics, injectMetrics, v2Inputs);
  const existingReadme = fs.readFileSync(opts.readmePath, 'utf8');
  const withResults = spliceReadmeResults(existingReadme, renderReadmeSection(metrics, injectMetrics, v2Inputs));
  const readme = v2Inputs ? spliceReadmeHeadline(withResults, renderReadmeHeadline(metrics, v2Inputs)) : withResults;
  const site = renderSiteHtml(metrics, injectMetrics, v2Inputs);

  const targets: Array<{ filePath: string; content: string }> = [
    { filePath: opts.docsOutPath, content: docs },
    { filePath: opts.readmePath, content: readme },
    { filePath: opts.siteOutPath, content: site },
  ];

  const changedFiles: string[] = [];
  for (const t of targets) {
    const current = fs.existsSync(t.filePath) ? fs.readFileSync(t.filePath, 'utf8').replaceAll('\r\n', '\n') : null;
    if (current !== t.content) {
      changedFiles.push(t.filePath);
      if (!opts.check) {
        fs.mkdirSync(path.dirname(t.filePath), { recursive: true });
        fs.writeFileSync(t.filePath, t.content, 'utf8');
      }
    }
  }

  return {
    ok: opts.check ? changedFiles.length === 0 : true,
    changedFiles,
    outputs: { docs, readme, site },
  };
}

function parseFlags(argv: string[]): Map<string, string | boolean> {
  const flags = new Map<string, string | boolean>();
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const eq = token.indexOf('=');
      if (eq !== -1) {
        flags.set(token.slice(2, eq), token.slice(eq + 1));
      } else {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags.set(token.slice(2), next);
          i += 1;
        } else {
          flags.set(token.slice(2), true);
        }
      }
    }
  }
  return flags;
}

function getStr(flags: Map<string, string | boolean>, key: string): string | undefined {
  const v = flags.get(key);
  return typeof v === 'string' ? v : undefined;
}

function main(): void {
  const flags = parseFlags(process.argv.slice(2));
  const resultsDir = path.resolve(getStr(flags, 'results-dir') ?? path.join(ROOT_DIR, 'results'));
  const floorsPath = path.resolve(getStr(flags, 'floors') ?? path.join(resultsDir, 'floors.json'));

  let runId = getStr(flags, 'run');
  let injectRunId = getStr(flags, 'inject');
  const v2RunId = getStr(flags, 'v2-run') ?? DEFAULT_V2_RUN;
  const v2DRunId = getStr(flags, 'v2-d-run') ?? DEFAULT_V2_D_RUN;

  if ((!runId || !injectRunId) && fs.existsSync(floorsPath)) {
    const floors = JSON.parse(fs.readFileSync(floorsPath, 'utf8')) as {
      v1RunId?: string;
      storedRunId?: string;
      injectRunId?: string;
    };
    if (!runId) {
      if (floors.v1RunId && floors.v1RunId !== 'TBD') {
        runId = floors.v1RunId;
      } else if (floors.storedRunId && floors.storedRunId !== 'TBD') {
        runId = floors.storedRunId;
      }
    }
    if (!injectRunId && floors.injectRunId && floors.injectRunId !== 'TBD') {
      injectRunId = floors.injectRunId;
    }
  }

  if (!runId) {
    throw new Error('report.ts requires --run <runId> (or a configured v1RunId/storedRunId in results/floors.json)');
  }

  const metricsPath = path.join(resultsDir, runId, 'metrics.json');
  if (!fs.existsSync(metricsPath)) {
    throw new Error(`Missing metrics file: ${metricsPath}`);
  }

  let injectMetricsPath: string | null = null;
  if (injectRunId) {
    injectMetricsPath = path.join(resultsDir, injectRunId, 'inject-metrics.json');
    if (!fs.existsSync(injectMetricsPath)) {
      throw new Error(`Missing injection metrics file: ${injectMetricsPath}`);
    }
  } else {
    const sibling = path.join(resultsDir, runId, 'inject-metrics.json');
    if (fs.existsSync(sibling)) {
      injectMetricsPath = sibling;
    }
  }

  const v2MetricsPath = path.join(resultsDir, v2RunId, 'metrics.json');
  if (!fs.existsSync(v2MetricsPath)) {
    throw new Error(`Missing v2 metrics file: ${v2MetricsPath}`);
  }

  const v2DMetricsPath = path.join(resultsDir, v2DRunId, 'metrics.json');
  if (!fs.existsSync(v2DMetricsPath)) {
    throw new Error(`Missing v2 app-D metrics file: ${v2DMetricsPath}`);
  }

  const docsOutPath = path.resolve(getStr(flags, 'docs-out') ?? path.join(ROOT_DIR, 'docs', 'results.md'));
  const readmePath = path.resolve(getStr(flags, 'readme') ?? path.join(ROOT_DIR, 'README.md'));
  const siteOutPath = path.resolve(getStr(flags, 'site-out') ?? path.join(ROOT_DIR, 'site', 'index.html'));
  const check = flags.get('check') === true;

  const res = runReport({
    metricsPath,
    injectMetricsPath,
    v2MetricsPath,
    v2DMetricsPath,
    docsOutPath,
    readmePath,
    siteOutPath,
    check,
  });

  if (check) {
    if (!res.ok) {
      process.stderr.write(
        `Report check failed: the following files are out of date:\n${res.changedFiles.map((f) => `  - ${f}`).join('\n')}\n`,
      );
      process.exitCode = 1;
    } else {
      process.stdout.write(`Report check passed for runs "${runId}", "${v2RunId}", "${v2DRunId}".\n`);
    }
    return;
  }

  process.stdout.write(
    `Rendered report for runs "${runId}", "${v2RunId}", "${v2DRunId}" -> ${docsOutPath}, ${readmePath}, ${siteOutPath}\n`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.stack || err.message : String(err)}\n`);
    process.exitCode = 1;
  }
}
