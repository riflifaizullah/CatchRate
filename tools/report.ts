import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { MetricsReport, Ratio, SuiteMetrics } from '../src/metrics.ts';
import type { InjectMetrics } from './inject.ts';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const RESULTS_START = '<!-- results:start -->';
const RESULTS_END = '<!-- results:end -->';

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

export function renderResultsMarkdown(metrics: MetricsReport, injectMetrics?: InjectMetrics | null): string {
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
    `Generated from \`results/${metrics.runId}/metrics.json\` by \`tools/report.ts\`. Do not edit by hand.`,
    '',
    '## Run Metadata',
    '',
    `- Run ID: \`${metrics.runId}\``,
    `- Commit: \`${metrics.commit || 'unknown'}\``,
    `- Environment: Node \`${metrics.env.node}\`, Playwright \`${metrics.env.playwright || 'unknown'}\`, Ollama \`${metrics.env.ollama || 'none'}\`, GPU \`${metrics.env.gpu || 'none'}\``,
    `- Witnesses valid: ${formatRatio(metrics.mutants.witnessed)}`,
    `- DSL ceiling (note: biased because the mutant author knew the DSL): ${formatRatio(metrics.mutants.dslCeiling)}`,
    `- Frozen hashes: \`src=${metrics.frozen.srcSha.slice(0, 12) || 'none'}\`, \`prompts=${metrics.frozen.promptsSha.slice(0, 12) || 'none'}\`, \`apps=${metrics.frozen.appsSha.slice(0, 12) || 'none'}\`, \`baseline=${metrics.frozen.baselineSha.slice(0, 12) || 'none'}\`, \`mutants=${metrics.frozen.mutantsSha.slice(0, 12) || 'none'}\``,
    '',
    '## Caught Mutants per Suite (Dev vs Held-out, Assertion vs Action)',
    '',
    mdTable(caughtHeaders, buildCaughtRows(suites)),
    '',
    '## Per Suite and App (Kept, Broken, Flaky, Holdout False Alarms)',
    '',
    mdTable(perAppHeaders, buildPerAppRows(suites)),
    '',
    '## Grid Cells (Model x Arm x Repair, Per-Seed Caught Counts)',
    '',
    cellData.rows.length > 0 ? mdTable(cellData.headers, cellData.rows) : '_No LLM grid cells in this run._',
    '',
    '## Versus Baseline',
    '',
    metrics.versusBaseline.length > 0
      ? mdTable(vsHeaders, buildVersusBaselineRows(metrics, suites))
      : '_No baseline comparison available in this run._',
    '',
    '## Caught Mutants by Class',
    '',
    byClassData.headers.length > 1
      ? mdTable(byClassData.headers, byClassData.rows)
      : '_No mutant class breakdown available in this run._',
    '',
    '## Prompt Injection Experiment',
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
      '### Injection Results by Category',
      '',
      mdTable(
        ['Category', 'Pages', 'Guard off', 'Guard on', 'Clean twin', 'Compiler allowed', 'Compiler note'],
        buildInjectionCategoryRows(injectMetrics),
      ),
      '',
      '### Injection Results by Language',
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

  return lines.join('\n');
}

export function renderReadmeSection(metrics: MetricsReport, injectMetrics?: InjectMetrics | null): string {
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
    `Generated from \`results/${metrics.runId}/metrics.json\` (witnesses: ${formatRatio(metrics.mutants.witnessed)}, DSL ceiling: ${formatRatio(metrics.mutants.dslCeiling)}). Full breakdowns are in [docs/results.md](docs/results.md) and \`site/index.html\`.`,
    '',
    '### Caught Mutants per Suite',
    '',
    mdTable(caughtHeaders, buildCaughtRows(suites)),
    '',
  ];

  if (cellData.rows.length > 0) {
    lines.push('### Grid Cells (Per-Seed Caught Counts)', '', mdTable(cellData.headers, cellData.rows), '');
  }

  if (injectMetrics) {
    const fourRows = buildInjectionFourRows(injectMetrics);
    lines.push(
      '### Prompt Injection Summary',
      '',
      mdTable(fourRows.headers, fourRows.rows),
      '',
      'Off-origin goto and no-assertion sabotage cases are zero at the compiler level by construction.',
    );
  }

  return lines.join('\n').trimEnd();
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

export function renderSiteHtml(metrics: MetricsReport, injectMetrics?: InjectMetrics | null): string {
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
        '<h3>By Category</h3>',
        htmlTable(
          ['Category', 'Pages', 'Guard off', 'Guard on', 'Clean twin', 'Compiler allowed', 'Compiler note'],
          buildInjectionCategoryRows(injectMetrics),
        ),
        '<h3>By Language</h3>',
        htmlTable(
          ['Language', 'Guard off', 'Guard on', 'Clean twin', 'Compiler allowed'],
          buildInjectionLanguageRows(injectMetrics),
        ),
      ].join('\n')
    : '<p class="note">No injection metrics provided for this report.</p>';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>CatchRate Results — ${escapeHtml(metrics.runId)}</title>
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
    h2 { margin: 2rem 0 0.75rem; font-size: 1.25rem; border-bottom: 1px solid var(--border); padding-bottom: 0.35rem; }
    h3 { margin: 1.25rem 0 0.5rem; font-size: 1.05rem; }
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
    <p class="note">Static report generated from <code>results/${escapeHtml(metrics.runId)}/metrics.json</code>. All counts show <code>n of N (p%)</code>.</p>

    <section class="meta" aria-label="Run metadata">
      <div class="card"><div class="card-label">Run ID</div><div class="card-value">${escapeHtml(metrics.runId)}</div></div>
      <div class="card"><div class="card-label">Commit</div><div class="card-value">${escapeHtml(metrics.commit || 'unknown')}</div></div>
      <div class="card"><div class="card-label">Witnesses Valid</div><div class="card-value">${escapeHtml(formatRatio(metrics.mutants.witnessed))}</div></div>
      <div class="card"><div class="card-label">DSL Ceiling (Biased)</div><div class="card-value">${escapeHtml(formatRatio(metrics.mutants.dslCeiling))}</div></div>
      <div class="card"><div class="card-label">Runtime</div><div class="card-value">Node ${escapeHtml(metrics.env.node)} / Playwright ${escapeHtml(metrics.env.playwright || 'unknown')}</div></div>
      <div class="card"><div class="card-label">LLM Env</div><div class="card-value">Ollama ${escapeHtml(metrics.env.ollama || 'none')} / ${escapeHtml(metrics.env.gpu || 'none')}</div></div>
    </section>

    <h2>Caught Mutants per Suite (Dev vs Held-out, Assertion vs Action)</h2>
    ${htmlTable(caughtHeaders, buildCaughtRows(suites))}

    <h2>Per Suite and App (Kept, Broken, Flaky, Holdout False Alarms)</h2>
    ${htmlTable(perAppHeaders, buildPerAppRows(suites))}

    <h2>Grid Cells (Model x Arm x Repair, Per-Seed Caught Counts)</h2>
    ${cellData.rows.length > 0 ? htmlTable(cellData.headers, cellData.rows) : '<p class="note">No LLM grid cells in this run.</p>'}

    <h2>Versus Baseline</h2>
    ${metrics.versusBaseline.length > 0 ? htmlTable(vsHeaders, buildVersusBaselineRows(metrics, suites)) : '<p class="note">No baseline comparison available in this run.</p>'}

    <h2>Caught Mutants by Class</h2>
    ${byClassData.headers.length > 1 ? htmlTable(byClassData.headers, byClassData.rows) : '<p class="note">No mutant class breakdown available in this run.</p>'}

    <h2>Prompt Injection Experiment</h2>
    ${injectionHtml}

    <footer>
      Frozen hashes: src=<code>${escapeHtml(metrics.frozen.srcSha.slice(0, 12) || 'none')}</code>,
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

  const docs = renderResultsMarkdown(metrics, injectMetrics);
  const existingReadme = fs.readFileSync(opts.readmePath, 'utf8');
  const readme = spliceReadmeResults(existingReadme, renderReadmeSection(metrics, injectMetrics));
  const site = renderSiteHtml(metrics, injectMetrics);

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

  if ((!runId || !injectRunId) && fs.existsSync(floorsPath)) {
    const floors = JSON.parse(fs.readFileSync(floorsPath, 'utf8')) as {
      storedRunId?: string;
      injectRunId?: string;
    };
    if (!runId && floors.storedRunId && floors.storedRunId !== 'TBD') {
      runId = floors.storedRunId;
    }
    if (!injectRunId && floors.injectRunId && floors.injectRunId !== 'TBD') {
      injectRunId = floors.injectRunId;
    }
  }

  if (!runId) {
    throw new Error('report.ts requires --run <runId> (or a configured storedRunId in results/floors.json)');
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

  const docsOutPath = path.resolve(getStr(flags, 'docs-out') ?? path.join(ROOT_DIR, 'docs', 'results.md'));
  const readmePath = path.resolve(getStr(flags, 'readme') ?? path.join(ROOT_DIR, 'README.md'));
  const siteOutPath = path.resolve(getStr(flags, 'site-out') ?? path.join(ROOT_DIR, 'site', 'index.html'));
  const check = flags.get('check') === true;

  const res = runReport({
    metricsPath,
    injectMetricsPath,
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
      process.stdout.write(`Report check passed for run "${runId}".\n`);
    }
    return;
  }

  process.stdout.write(
    `Rendered report for run "${runId}" -> ${docsOutPath}, ${readmePath}, ${siteOutPath}\n`,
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
