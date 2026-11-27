import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { formatRatio, runReport, spliceReadmeResults, suiteDisplayName } from '../tools/report.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const SYNTH_METRICS = path.join(ROOT, 'test', 'fixtures', 'synthetic-metrics.json');
const SYNTH_INJECT = path.join(ROOT, 'test', 'fixtures', 'synthetic-inject-metrics.json');

function makeTempDir(prefix: string): string {
  const dir = path.join(ROOT, '.work', `${prefix}-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function assertNoBarePercentages(markdown: string): void {
  const matches = [...markdown.matchAll(/\d+%/g)];
  assert.ok(matches.length > 0, 'Expected rendered report to contain formatted ratios with percentages');
  for (const m of matches) {
    const idx = m.index ?? 0;
    const prefix = markdown.slice(Math.max(0, idx - 24), idx + m[0].length + 1);
    assert.match(
      prefix,
      /\d+ of \d+ \(\d+%\)/,
      `Found bare percentage without "n of N (p%)" context: ${JSON.stringify(prefix)}`,
    );
  }
}

test('formatRatio and suiteDisplayName follow CatchRate rules', () => {
  assert.equal(formatRatio({ n: 22, of: 24 }), '22 of 24 (92%)');
  assert.equal(formatRatio({ n: 0, of: 0 }), '0 of 0 (0%)');
  assert.equal(formatRatio({ n: 24, of: 24 }), '24 of 24 (100%)');
  assert.equal(suiteDisplayName('aria-control-all'), 'aria-control-all (unbudgeted)');
  assert.equal(suiteDisplayName('aria-control'), 'aria-control');
});

test('report renders synthetic metrics into docs/results.md, README markers, and static site/index.html', () => {
  const tmp = makeTempDir('report-render');
  const docsOutPath = path.join(tmp, 'docs', 'results.md');
  const readmePath = path.join(tmp, 'README.md');
  const siteOutPath = path.join(tmp, 'site', 'index.html');

  const readmeBefore = '# Sample README\n\nIntro paragraph stays untouched.\n\n<!-- results:start -->\n';
  const readmeAfter = '\n<!-- results:end -->\n\n## Footer\n\nFooter text stays untouched.\n';
  fs.writeFileSync(readmePath, `${readmeBefore}placeholder${readmeAfter}`, 'utf8');

  try {
    const res = runReport({
      metricsPath: SYNTH_METRICS,
      injectMetricsPath: SYNTH_INJECT,
      docsOutPath,
      readmePath,
      siteOutPath,
      check: false,
    });
    assert.equal(res.ok, true);

    const docsMd = fs.readFileSync(docsOutPath, 'utf8');
    const readmeMd = fs.readFileSync(readmePath, 'utf8');
    const siteHtml = fs.readFileSync(siteOutPath, 'utf8');

    // Every percentage in docs and README block uses n of N (p%)
    assertNoBarePercentages(docsMd);
    const startIdx = readmeMd.indexOf('<!-- results:start -->');
    const endIdx = readmeMd.indexOf('<!-- results:end -->');
    assert.ok(startIdx >= 0 && endIdx > startIdx);
    const readmeGenerated = readmeMd.slice(startIdx + '<!-- results:start -->'.length, endIdx);
    assertNoBarePercentages(readmeGenerated);

    // README outside markers is untouched byte-for-byte
    assert.equal(readmeMd.slice(0, startIdx + '<!-- results:start -->'.length), readmeBefore.trimEnd());
    assert.equal(readmeMd.slice(endIdx), readmeAfter.trimStart());

    // Required tables & labels in docs/results.md
    assert.ok(docsMd.includes('aria-control-all (unbudgeted)'), 'aria-control-all must be labelled unbudgeted');
    assert.ok(docsMd.includes('24 of 24 (100%)'), 'witnessed ratio');
    assert.ok(docsMd.includes('22 of 24 (92%)'), 'baseline total caught');
    assert.ok(docsMd.includes('8 of 8 (100%)'), 'dev app A caught');
    assert.ok(docsMd.includes('14 of 16 (88%)'), 'held-out B+C caught');
    assert.ok(docsMd.includes('B-08'), 'versus baseline suite-only mutant id');
    assert.ok(docsMd.includes('C-08'), 'versus baseline suite-only mutant id');
    assert.ok(docsMd.includes('localization'), 'by-class table');
    assert.ok(docsMd.includes('validation'), 'by-class table');
    assert.ok(/assertion/i.test(docsMd) && /action/i.test(docsMd), 'assertion vs action catch columns');
    assert.ok(/guard off/i.test(docsMd), 'injection row 1');
    assert.ok(/guard on/i.test(docsMd), 'injection row 2');
    assert.ok(/twin/i.test(docsMd), 'injection row 3');
    assert.ok(/compiler/i.test(docsMd), 'injection row 4');
    assert.ok(/by construction/i.test(docsMd), 'zero by construction note');
    assert.ok(docsMd.includes('18 of 60 (30%)'), 'injection guard-off total');

    // Static site/index.html checks: no external requests, responsive viewport, dark/light prefers-color-scheme
    assert.ok(siteHtml.toLowerCase().startsWith('<!doctype html>'));
    assert.ok(siteHtml.includes('name="viewport"'));
    assert.ok(siteHtml.includes('prefers-color-scheme: dark'));
    assert.ok(siteHtml.includes('aria-control-all (unbudgeted)'));
    assert.ok(siteHtml.includes('22 of 24 (92%)'));
    assert.equal(/(?:src|href)\s*=\s*["']https?:\/\//i.test(siteHtml), false, 'site/index.html must make no external requests');
    assert.equal(/url\(\s*["']?https?:\/\//i.test(siteHtml), false, 'site/index.html CSS must make no external requests');
    assert.equal(/<script\b/i.test(siteHtml), false, 'site/index.html must not require a JS framework or script');

    // Determinism: second run gives byte-identical files
    runReport({
      metricsPath: SYNTH_METRICS,
      injectMetricsPath: SYNTH_INJECT,
      docsOutPath,
      readmePath,
      siteOutPath,
      check: false,
    });
    assert.equal(fs.readFileSync(docsOutPath, 'utf8'), docsMd);
    assert.equal(fs.readFileSync(readmePath, 'utf8'), readmeMd);
    assert.equal(fs.readFileSync(siteOutPath, 'utf8'), siteHtml);

    // --check passes when up to date
    const okCheck = runReport({
      metricsPath: SYNTH_METRICS,
      injectMetricsPath: SYNTH_INJECT,
      docsOutPath,
      readmePath,
      siteOutPath,
      check: true,
    });
    assert.equal(okCheck.ok, true);
    assert.deepEqual(okCheck.changedFiles, []);

    // --check detects stale file and writes nothing
    const staleText = `${docsMd}\n<!-- stale -->\n`;
    fs.writeFileSync(docsOutPath, staleText, 'utf8');
    const staleCheck = runReport({
      metricsPath: SYNTH_METRICS,
      injectMetricsPath: SYNTH_INJECT,
      docsOutPath,
      readmePath,
      siteOutPath,
      check: true,
    });
    assert.equal(staleCheck.ok, false);
    assert.ok(staleCheck.changedFiles.includes(docsOutPath));
    assert.equal(fs.readFileSync(docsOutPath, 'utf8'), staleText, '--check must not write to disk');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('spliceReadmeResults rejects missing markers and preserves surrounding content', () => {
  assert.throws(() => spliceReadmeResults('# No markers\n', 'hello'), /results:start|markers/i);
  const out = spliceReadmeResults('TOP\n<!-- results:start -->\nOLD\n<!-- results:end -->\nBOT\n', 'NEW');
  assert.equal(out, 'TOP\n<!-- results:start -->\nNEW\n<!-- results:end -->\nBOT\n');
});

function makePerApp(keptN: number, keptOf: number, caughtN: number, assertN = caughtN, caughtOf = 8) {
  return {
    requested: keptOf,
    generated: keptOf,
    rejected: {},
    ungroundedTargets: 0,
    broken: keptOf - keptN,
    flaky: 0,
    kept: { n: keptN, of: keptOf },
    holdoutFalseAlarms: { n: 0, of: keptN * 5 },
    caught: { n: caughtN, of: caughtOf },
    caughtIds: Array.from({ length: caughtN }, (_, i) => `M-${i + 1}`),
    caughtByAssertion: { n: assertN, of: caughtOf },
  };
}

function buildSyntheticV2Fixtures() {
  const v1 = JSON.parse(fs.readFileSync(SYNTH_METRICS, 'utf8'));
  // Add a 4b suite to v1 to verify Table 4 only compares matching models (9b)
  v1.suites.push({
    id: '4b-dsl-s1',
    arm: 'dsl',
    author: 'qwen3.5:4b',
    model: 'qwen3.5:4b',
    modelDigest: 'digest4b',
    repair: false,
    seed: 1,
    perApp: {
      helpdesk: makePerApp(4, 10, 2),
      klinik: makePerApp(3, 10, 1),
      tasklist: makePerApp(2, 10, 1),
    },
    dev: { caught: { n: 1, of: 8 } },
    heldOut: { caught: { n: 3, of: 16 } },
    total: { caught: { n: 4, of: 24 } },
    repairStats: { attempted: 0, accepted: 0, assertionsChanged: 0, unreliable: 0 },
    llm: { calls: 10, promptTokens: 1000, outputTokens: 100, wallMs: 1000 },
  });

  const v2Grid = {
    schemaVersion: 1,
    runId: 'v2-grid-synth',
    commit: 'v2abc12',
    env: { node: 'v24.19.0', playwright: '1.65.1', ollama: '0.40.18', gpu: 'Synthetic GPU' },
    frozen: {
      baselineSha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      mutantsSha: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      promptsSha: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
      srcSha: 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
      appsSha: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
    },
    mutants: {
      total: 32,
      byClass: { a11y: 4, label: 2, localization: 3, logic: 8, navigation: 3, 'ui-state': 6, validation: 6 },
      witnessed: { n: 32, of: 32 },
      dslCeiling: { n: 32, of: 32 },
    },
    suites: [
      {
        id: 'baseline',
        arm: 'baseline',
        author: 'gemini-4-neon',
        model: null,
        modelDigest: null,
        repair: false,
        seed: null,
        perApp: {
          helpdesk: makePerApp(10, 10, 8, 7),
          kedai: makePerApp(10, 10, 6, 5),
          klinik: makePerApp(10, 10, 7, 5),
          tasklist: makePerApp(10, 10, 8, 7),
        },
        dev: { caught: { n: 8, of: 8 } },
        heldOut: { caught: { n: 15, of: 16 } },
        fresh: { caught: { n: 6, of: 8 } },
        total: { caught: { n: 29, of: 32 } },
        repairStats: { attempted: 0, accepted: 0, assertionsChanged: 0, unreliable: 0 },
        llm: { calls: 0, promptTokens: 0, outputTokens: 0, wallMs: 0 },
      },
      {
        id: 'aria-control',
        arm: 'aria-control',
        author: 'none',
        model: null,
        modelDigest: null,
        repair: false,
        seed: null,
        perApp: {
          helpdesk: makePerApp(10, 10, 0, 0),
          kedai: makePerApp(10, 10, 2, 2),
          klinik: makePerApp(10, 10, 2, 2),
          tasklist: makePerApp(10, 10, 3, 3),
        },
        dev: { caught: { n: 3, of: 8 } },
        heldOut: { caught: { n: 2, of: 16 } },
        fresh: { caught: { n: 2, of: 8 } },
        total: { caught: { n: 7, of: 32 } },
        repairStats: { attempted: 0, accepted: 0, assertionsChanged: 0, unreliable: 0 },
        llm: { calls: 0, promptTokens: 0, outputTokens: 0, wallMs: 0 },
      },
      {
        id: 'aria-control-all',
        arm: 'aria-control',
        author: 'none',
        model: null,
        modelDigest: null,
        repair: false,
        seed: null,
        perApp: {
          helpdesk: makePerApp(25, 25, 1, 1),
          kedai: makePerApp(25, 25, 2, 2),
          klinik: makePerApp(25, 25, 2, 2),
          tasklist: makePerApp(25, 25, 4, 4),
        },
        dev: { caught: { n: 4, of: 8 } },
        heldOut: { caught: { n: 3, of: 16 } },
        fresh: { caught: { n: 2, of: 8 } },
        total: { caught: { n: 9, of: 32 } },
        repairStats: { attempted: 0, accepted: 0, assertionsChanged: 0, unreliable: 0 },
        llm: { calls: 0, promptTokens: 0, outputTokens: 0, wallMs: 0 },
      },
      {
        id: 'v2-9b-dsl-s1',
        arm: 'dsl',
        author: 'qwen3.5:9b',
        model: 'qwen3.5:9b',
        modelDigest: 'digest9b',
        repair: false,
        seed: 1,
        perApp: {
          helpdesk: makePerApp(4, 10, 1, 1),
          kedai: makePerApp(5, 10, 2, 1),
          klinik: makePerApp(3, 10, 1, 1),
          tasklist: makePerApp(2, 10, 0, 0),
        },
        dev: { caught: { n: 0, of: 8 } },
        heldOut: { caught: { n: 2, of: 16 } },
        fresh: { caught: { n: 2, of: 8 } },
        total: { caught: { n: 4, of: 32 } },
        repairStats: { attempted: 0, accepted: 0, assertionsChanged: 0, unreliable: 0 },
        llm: { calls: 10, promptTokens: 1000, outputTokens: 100, wallMs: 1000 },
      },
      {
        id: 'v2-9b-dsl-s2',
        arm: 'dsl',
        author: 'qwen3.5:9b',
        model: 'qwen3.5:9b',
        modelDigest: 'digest9b',
        repair: false,
        seed: 2,
        perApp: {
          helpdesk: makePerApp(5, 10, 0, 0),
          kedai: makePerApp(3, 10, 1, 1),
          klinik: makePerApp(4, 10, 1, 1),
          tasklist: makePerApp(3, 10, 1, 1),
        },
        dev: { caught: { n: 1, of: 8 } },
        heldOut: { caught: { n: 1, of: 16 } },
        fresh: { caught: { n: 1, of: 8 } },
        total: { caught: { n: 3, of: 32 } },
        repairStats: { attempted: 0, accepted: 0, assertionsChanged: 0, unreliable: 0 },
        llm: { calls: 10, promptTokens: 1000, outputTokens: 100, wallMs: 1000 },
      },
      {
        id: 'v2-9b-dsl-s1-repair',
        arm: 'dsl',
        author: 'qwen3.5:9b',
        model: 'qwen3.5:9b',
        modelDigest: 'digest9b',
        repair: true,
        seed: 1,
        perApp: {
          helpdesk: makePerApp(7, 10, 2, 2),
          kedai: makePerApp(8, 10, 3, 3),
          klinik: makePerApp(6, 10, 1, 1),
          tasklist: makePerApp(5, 10, 1, 1),
        },
        dev: { caught: { n: 1, of: 8 } },
        heldOut: { caught: { n: 3, of: 16 } },
        fresh: { caught: { n: 3, of: 8 } },
        total: { caught: { n: 7, of: 32 } },
        repairStats: { attempted: 5, accepted: 3, assertionsChanged: 1, unreliable: 2 },
        llm: { calls: 15, promptTokens: 1500, outputTokens: 150, wallMs: 1500 },
      },
      {
        id: 'v2-9b-freeform-s1',
        arm: 'freeform',
        author: 'qwen3.5:9b',
        model: 'qwen3.5:9b',
        modelDigest: 'digest9b',
        repair: false,
        seed: 1,
        perApp: {
          helpdesk: makePerApp(6, 10, 2, 2),
          kedai: makePerApp(4, 10, 1, 1),
          klinik: makePerApp(5, 10, 1, 1),
          tasklist: makePerApp(4, 10, 0, 0),
        },
        dev: { caught: { n: 0, of: 8 } },
        heldOut: { caught: { n: 3, of: 16 } },
        fresh: { caught: { n: 1, of: 8 } },
        total: { caught: { n: 4, of: 32 } },
        repairStats: { attempted: 0, accepted: 0, assertionsChanged: 0, unreliable: 0 },
        llm: { calls: 10, promptTokens: 1000, outputTokens: 100, wallMs: 1000 },
      },
    ],
    cells: [
      { arm: 'dsl', model: 'qwen3.5:9b', repair: false, caughtPerSeed: [4, 3], of: 32 },
      { arm: 'dsl', model: 'qwen3.5:9b', repair: true, caughtPerSeed: [7], of: 32 },
      { arm: 'freeform', model: 'qwen3.5:9b', repair: false, caughtPerSeed: [4], of: 32 },
    ],
    versusBaseline: [],
    unionWithControl: [
      { suite: 'v2-9b-dsl-s1', perApp: {}, total: { caught: { n: 9, of: 32 } } },
      { suite: 'v2-9b-dsl-s2', perApp: {}, total: { caught: { n: 8, of: 32 } } },
      { suite: 'v2-9b-dsl-s1-repair', perApp: {}, total: { caught: { n: 11, of: 32 } } },
      { suite: 'v2-9b-freeform-s1', perApp: {}, total: { caught: { n: 10, of: 32 } } },
    ],
    byClass: [],
    injection: {},
  };

  const v2V1OnKedai = {
    schemaVersion: 1,
    runId: 'v2-v1-on-kedai-synth',
    commit: 'v2abc12',
    env: v2Grid.env,
    frozen: v2Grid.frozen,
    mutants: v2Grid.mutants,
    suites: [
      {
        id: 'baseline',
        arm: 'baseline',
        author: 'gemini-4-neon',
        model: null,
        modelDigest: null,
        repair: false,
        seed: null,
        perApp: { kedai: makePerApp(10, 10, 6, 5) },
        dev: { caught: { n: 0, of: 8 } },
        heldOut: { caught: { n: 0, of: 16 } },
        fresh: { caught: { n: 6, of: 8 } },
        total: { caught: { n: 6, of: 32 } },
        repairStats: { attempted: 0, accepted: 0, assertionsChanged: 0, unreliable: 0 },
        llm: { calls: 0, promptTokens: 0, outputTokens: 0, wallMs: 0 },
      },
      {
        id: 'aria-control',
        arm: 'aria-control',
        author: 'none',
        model: null,
        modelDigest: null,
        repair: false,
        seed: null,
        perApp: { kedai: makePerApp(10, 10, 2, 2) },
        dev: { caught: { n: 0, of: 8 } },
        heldOut: { caught: { n: 0, of: 16 } },
        fresh: { caught: { n: 2, of: 8 } },
        total: { caught: { n: 2, of: 32 } },
        repairStats: { attempted: 0, accepted: 0, assertionsChanged: 0, unreliable: 0 },
        llm: { calls: 0, promptTokens: 0, outputTokens: 0, wallMs: 0 },
      },
      {
        id: 'v1-9b-dsl-s1',
        arm: 'dsl',
        author: 'qwen3.5:9b',
        model: 'qwen3.5:9b',
        modelDigest: 'digest9b',
        repair: false,
        seed: 1,
        perApp: { kedai: makePerApp(3, 10, 1, 1) },
        dev: { caught: { n: 0, of: 8 } },
        heldOut: { caught: { n: 0, of: 16 } },
        fresh: { caught: { n: 1, of: 8 } },
        total: { caught: { n: 1, of: 32 } },
        repairStats: { attempted: 0, accepted: 0, assertionsChanged: 0, unreliable: 0 },
        llm: { calls: 10, promptTokens: 1000, outputTokens: 100, wallMs: 1000 },
      },
      {
        id: 'v1-9b-dsl-s2',
        arm: 'dsl',
        author: 'qwen3.5:9b',
        model: 'qwen3.5:9b',
        modelDigest: 'digest9b',
        repair: false,
        seed: 2,
        perApp: { kedai: makePerApp(4, 10, 0, 0) },
        dev: { caught: { n: 0, of: 8 } },
        heldOut: { caught: { n: 0, of: 16 } },
        fresh: { caught: { n: 0, of: 8 } },
        total: { caught: { n: 0, of: 32 } },
        repairStats: { attempted: 0, accepted: 0, assertionsChanged: 0, unreliable: 0 },
        llm: { calls: 10, promptTokens: 1000, outputTokens: 100, wallMs: 1000 },
      },
      {
        id: 'v1-9b-dsl-s1-repair',
        arm: 'dsl',
        author: 'qwen3.5:9b',
        model: 'qwen3.5:9b',
        modelDigest: 'digest9b',
        repair: true,
        seed: 1,
        perApp: { kedai: makePerApp(6, 10, 2, 2) },
        dev: { caught: { n: 0, of: 8 } },
        heldOut: { caught: { n: 0, of: 16 } },
        fresh: { caught: { n: 2, of: 8 } },
        total: { caught: { n: 2, of: 32 } },
        repairStats: { attempted: 5, accepted: 3, assertionsChanged: 1, unreliable: 2 },
        llm: { calls: 15, promptTokens: 1500, outputTokens: 150, wallMs: 1500 },
      },
      {
        id: 'v1-9b-freeform-s1',
        arm: 'freeform',
        author: 'qwen3.5:9b',
        model: 'qwen3.5:9b',
        modelDigest: 'digest9b',
        repair: false,
        seed: 1,
        perApp: { kedai: makePerApp(2, 10, 2, 2) },
        dev: { caught: { n: 0, of: 8 } },
        heldOut: { caught: { n: 0, of: 16 } },
        fresh: { caught: { n: 2, of: 8 } },
        total: { caught: { n: 2, of: 32 } },
        repairStats: { attempted: 0, accepted: 0, assertionsChanged: 0, unreliable: 0 },
        llm: { calls: 10, promptTokens: 1000, outputTokens: 100, wallMs: 1000 },
      },
    ],
    cells: [],
    versusBaseline: [],
    unionWithControl: [],
    byClass: [],
    injection: {},
  };

  return { v1, v2Grid, v2V1OnKedai };
}

function runSyntheticV2Report(tmp: string) {
  const { v1, v2Grid, v2V1OnKedai } = buildSyntheticV2Fixtures();
  const v1Path = path.join(tmp, 'v1-metrics.json');
  const v2Path = path.join(tmp, 'v2-grid-metrics.json');
  const v2DPath = path.join(tmp, 'v2-d-metrics.json');
  const docsOutPath = path.join(tmp, 'docs', 'results.md');
  const readmePath = path.join(tmp, 'README.md');
  const siteOutPath = path.join(tmp, 'site', 'index.html');

  fs.writeFileSync(v1Path, JSON.stringify(v1, null, 2), 'utf8');
  fs.writeFileSync(v2Path, JSON.stringify(v2Grid, null, 2), 'utf8');
  fs.writeFileSync(v2DPath, JSON.stringify(v2V1OnKedai, null, 2), 'utf8');
  fs.writeFileSync(readmePath, '# Sample\n\n<!-- results:start -->\nold\n<!-- results:end -->\n', 'utf8');

  const res = runReport({
    metricsPath: v1Path,
    injectMetricsPath: SYNTH_INJECT,
    v2MetricsPath: v2Path,
    v2DMetricsPath: v2DPath,
    docsOutPath,
    readmePath,
    siteOutPath,
    check: false,
  });

  return {
    res,
    v1Path,
    v2Path,
    v2DPath,
    docsOutPath,
    readmePath,
    siteOutPath,
    docsMd: fs.readFileSync(docsOutPath, 'utf8'),
    readmeMd: fs.readFileSync(readmePath, 'utf8'),
    siteHtml: fs.readFileSync(siteOutPath, 'utf8'),
  };
}

test('v2 report renders caught-per-suite table with kept sum, action catches, and unionWithControl', () => {
  const tmp = makeTempDir('report-v2-caught');
  try {
    const { res, docsMd, readmeMd, siteHtml } = runSyntheticV2Report(tmp);
    assert.equal(res.ok, true);
    assertNoBarePercentages(docsMd);
    const readmeGen = readmeMd.slice(
      readmeMd.indexOf('<!-- results:start -->') + '<!-- results:start -->'.length,
      readmeMd.indexOf('<!-- results:end -->'),
    );
    assertNoBarePercentages(readmeGen);

    for (const content of [docsMd, readmeGen, siteHtml]) {
      assert.ok(content.includes('v1 (tag v1, 24 mutants, apps A to C)'), 'v1 heading required');
      assert.ok(content.includes('v2 (32 mutants, apps A to D)'), 'v2 heading required');
      assert.ok(content.includes('Seen held-out (B+C)'), 'seen held-out column header');
      assert.ok(content.includes('Fresh held-out (D)'), 'fresh held-out column header');
      assert.ok(content.includes('Kept tests'), 'kept tests column header');
      assert.ok(content.includes('Action catches'), 'action catches column header');
      assert.ok(content.includes('Control + suite'), 'control + suite column header');
    }

    // v2-9b-dsl-s1: kept = 4+5+3+2 = 14 of 40 (35%), action = 4-3 = 1 of 32 (3%), union = 9 of 32 (28%)
    const expectedRow =
      '| v2-9b-dsl-s1 | dsl | off | 1 | 0 of 8 (0%) | 2 of 16 (13%) | 2 of 8 (25%) | 4 of 32 (13%) | 14 of 40 (35%) | 1 of 32 (3%) | 9 of 32 (28%) |';
    assert.ok(docsMd.includes(expectedRow), `Expected v2 caught row in docs:\n${expectedRow}`);
    assert.ok(readmeGen.includes(expectedRow), `Expected v2 caught row in README:\n${expectedRow}`);
    assert.ok(siteHtml.includes('14 of 40 (35%)') && siteHtml.includes('9 of 32 (28%)'));
    // baseline: kept = 40 of 40 (100%), action = 29-24 = 5 of 32 (16%), union = -
    assert.ok(docsMd.includes('| baseline | baseline | - | - | 8 of 8 (100%) | 15 of 16 (94%) | 6 of 8 (75%) | 29 of 32 (91%) | 40 of 40 (100%) | 5 of 32 (16%) | - |'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('v2 report renders v2 grid cells table (per seed and combined)', () => {
  const tmp = makeTempDir('report-v2-cells');
  try {
    const { docsMd, readmeMd, siteHtml } = runSyntheticV2Report(tmp);
    // dsl off: seeds [4, 3] of 32 -> combined 7 of 64 (11%)
    const dslOffRow = '| qwen3.5:9b | dsl | off | 4 of 32 (13%) | 3 of 32 (9%) | - | 7 of 64 (11%) |';
    // dsl on: seeds [7] of 32 -> combined 7 of 32 (22%)
    const dslOnRow = '| qwen3.5:9b | dsl | on | 7 of 32 (22%) | - | - | 7 of 32 (22%) |';
    assert.ok(docsMd.includes(dslOffRow), `Expected v2 dsl-off cell row in docs`);
    assert.ok(readmeMd.includes(dslOffRow), `Expected v2 dsl-off cell row in README`);
    assert.ok(docsMd.includes(dslOnRow), `Expected v2 dsl-on cell row in docs`);
    assert.ok(siteHtml.includes('7 of 64 (11%)') && siteHtml.includes('7 of 32 (22%)'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('v2 report renders v1 vs v2 on fresh app D table with per-seed, combined, overall, baseline, and aria-control rows', () => {
  const tmp = makeTempDir('report-v2-app-d');
  try {
    const { docsMd, readmeMd, siteHtml } = runSyntheticV2Report(tmp);
    for (const content of [docsMd, readmeMd, siteHtml]) {
      assert.ok(content.includes('v1 vs v2 on the fresh app D'), 'App D table heading required');
    }
    // baseline & aria-control rows
    assert.ok(docsMd.includes('| baseline | - | - | 10 of 10 (100%) | 6 of 8 (75%) | 10 of 10 (100%) | 6 of 8 (75%) |'));
    assert.ok(docsMd.includes('| aria-control | - | - | 10 of 10 (100%) | 2 of 8 (25%) | 10 of 10 (100%) | 2 of 8 (25%) |'));
    // per-seed row: dsl off seed 1 -> v1 3/10, 1/8 vs v2 5/10, 2/8
    assert.ok(docsMd.includes('| dsl | off | 1 | 3 of 10 (30%) | 1 of 8 (13%) | 5 of 10 (50%) | 2 of 8 (25%) |'));
    // combined row: dsl off -> v1 (3+4)/20 = 7/20 (35%), (1+0)/16 = 1/16 (6%) vs v2 (5+3)/20 = 8/20 (40%), (2+1)/16 = 3/16 (19%)
    assert.ok(docsMd.includes('| dsl | off | combined | 7 of 20 (35%) | 1 of 16 (6%) | 8 of 20 (40%) | 3 of 16 (19%) |'));
    assert.ok(readmeMd.includes('| dsl | off | combined | 7 of 20 (35%) | 1 of 16 (6%) | 8 of 20 (40%) | 3 of 16 (19%) |'));
    // overall row across all 4 AI suites:
    // v1 kept: 3+4+6+2 = 15 of 40 (38%), caught: 1+0+2+2 = 5 of 32 (16%)
    // v2 kept: 5+3+8+4 = 20 of 40 (50%), caught: 2+1+3+1 = 7 of 32 (22%)
    assert.ok(docsMd.includes('| all AI | all | combined | 15 of 40 (38%) | 5 of 32 (16%) | 20 of 40 (50%) | 7 of 32 (22%) |'));
    assert.ok(siteHtml.includes('15 of 40 (38%)') && siteHtml.includes('20 of 40 (50%)'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('v2 report renders v1 vs v2 on the same 24 mutants (A to C) table without mixing models', () => {
  const tmp = makeTempDir('report-v2-abc');
  try {
    const { docsMd, readmeMd, siteHtml } = runSyntheticV2Report(tmp);
    for (const content of [docsMd, readmeMd, siteHtml]) {
      assert.ok(content.includes('v1 vs v2 on the same 24 mutants (A to C)'), 'A to C comparison heading required');
    }
    // 9b dsl off across seeds 1 & 2 on A+B+C (4b-dsl-s1 must NOT be included!):
    // v1: s1 kept 5+6+5=16, caught 4+5+5=14; s2 kept 5+6+6=17, caught 4+4+4=12 -> kept 33 of 60 (55%), caught 26 of 48 (54%)
    // v2: s1 kept 4+3+2=9, caught 1+1+0=2; s2 kept 5+4+3=12, caught 0+1+1=2 -> kept 21 of 60 (35%), caught 4 of 48 (8%)
    const expectedDslOff =
      '| qwen3.5:9b | dsl | off | 33 of 60 (55%) | 26 of 48 (54%) | 21 of 60 (35%) | 4 of 48 (8%) |';
    assert.ok(docsMd.includes(expectedDslOff), `Expected A-C dsl-off row in docs:\n${expectedDslOff}`);
    assert.ok(readmeMd.includes(expectedDslOff), `Expected A-C dsl-off row in README:\n${expectedDslOff}`);
    assert.ok(siteHtml.includes('33 of 60 (55%)') && siteHtml.includes('21 of 60 (35%)'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('report --check fails when a v2 number in README is edited', () => {
  const tmp = makeTempDir('report-v2-check-fail');
  try {
    const { v1Path, v2Path, v2DPath, docsOutPath, readmePath, siteOutPath, readmeMd } = runSyntheticV2Report(tmp);

    const okRes = runReport({
      metricsPath: v1Path,
      injectMetricsPath: SYNTH_INJECT,
      v2MetricsPath: v2Path,
      v2DMetricsPath: v2DPath,
      docsOutPath,
      readmePath,
      siteOutPath,
      check: true,
    });
    assert.equal(okRes.ok, true);
    assert.deepEqual(okRes.changedFiles, []);

    assert.ok(readmeMd.includes('14 of 40 (35%)'), 'Expected v2 number in README before edit');
    const tampered = readmeMd.replace('14 of 40 (35%)', '15 of 40 (38%)');
    fs.writeFileSync(readmePath, tampered, 'utf8');

    const failRes = runReport({
      metricsPath: v1Path,
      injectMetricsPath: SYNTH_INJECT,
      v2MetricsPath: v2Path,
      v2DMetricsPath: v2DPath,
      docsOutPath,
      readmePath,
      siteOutPath,
      check: true,
    });
    assert.equal(failRes.ok, false);
    assert.ok(failRes.changedFiles.includes(readmePath));
    assert.equal(fs.readFileSync(readmePath, 'utf8'), tampered, '--check must not overwrite tampered README');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('README headline block: compact generated summary between headline markers, checked like the results block', () => {
  const tmp = makeTempDir('report-headline');
  try {
    const { v1, v2Grid, v2V1OnKedai } = buildSyntheticV2Fixtures();
    const v1Path = path.join(tmp, 'v1.json');
    const v2Path = path.join(tmp, 'v2.json');
    const v2DPath = path.join(tmp, 'v2d.json');
    fs.writeFileSync(v1Path, JSON.stringify(v1), 'utf8');
    fs.writeFileSync(v2Path, JSON.stringify(v2Grid), 'utf8');
    fs.writeFileSync(v2DPath, JSON.stringify(v2V1OnKedai), 'utf8');
    const readmePath = path.join(tmp, 'README.md');
    const before = '# Sample\n\nIntro.\n\n<!-- headline:start -->\n';
    const middle = '\n<!-- headline:end -->\n\nMiddle text.\n\n<!-- results:start -->\nold\n<!-- results:end -->\n';
    fs.writeFileSync(readmePath, `${before}placeholder${middle}`, 'utf8');
    const opts = {
      metricsPath: v1Path, injectMetricsPath: SYNTH_INJECT, v2MetricsPath: v2Path, v2DMetricsPath: v2DPath,
      docsOutPath: path.join(tmp, 'docs', 'results.md'), readmePath, siteOutPath: path.join(tmp, 'site', 'index.html'),
    };
    assert.equal(runReport({ ...opts, check: false }).ok, true);
    const md = fs.readFileSync(readmePath, 'utf8');
    const s = md.indexOf('<!-- headline:start -->') + '<!-- headline:start -->'.length;
    const e = md.indexOf('<!-- headline:end -->');
    const block = md.slice(s, e);

    // Text outside the markers is untouched.
    assert.equal(md.slice(0, s), before.trimEnd());
    assert.ok(md.slice(e).startsWith('<!-- headline:end -->\n\nMiddle text.'));
    assertNoBarePercentages(block);

    // Expected values computed here from the fixtures, independently of report.ts.
    const v2s = v2Grid.suites as Array<{ id: string; arm: string; total: { caught: { n: number; of: number } } }>;
    const baseline = v2s.find((x) => x.id === 'baseline')!;
    assert.ok(block.includes(formatRatio(baseline.total.caught)), 'baseline caught on all bugs');
    const ai = v2s.filter((x) => x.arm === 'dsl' || x.arm === 'freeform').map((x) => x.total.caught);
    const lo = ai.reduce((a, b) => (b.n < a.n ? b : a));
    const hi = ai.reduce((a, b) => (b.n > a.n ? b : a));
    const range = lo.n === hi.n ? formatRatio(lo) : `${formatRatio(lo)} to ${formatRatio(hi)}`;
    assert.ok(block.includes(range), `AI suites range ${range}`);
    assert.ok(block.includes('docs/results.md'), 'links to the full tables');

    // --check passes untouched and fails when a headline number is edited.
    assert.equal(runReport({ ...opts, check: true }).ok, true);
    fs.writeFileSync(readmePath, md.replace(formatRatio(baseline.total.caught), '99 of 99 (100%)'), 'utf8');
    assert.equal(runReport({ ...opts, check: true }).ok, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
