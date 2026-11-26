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
