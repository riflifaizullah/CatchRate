import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import {
  buildCaseUserPrompt,
  generateSuite,
  getPlanJsonSchema,
  makeSuiteId,
  normalizeErrorForRepair,
  repairSuite,
} from '../src/agent.ts';
import { getDslStepsJsonSchema, type AppConfig } from '../src/dsl.ts';
import { exploreApp } from '../src/explore.ts';
import { verifyFreezeFile, writeFreezeFile } from '../src/freeze.ts';
import { runMatrix } from '../src/matrix.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

function makeTempDir(prefix: string): string {
  const dir = path.join(ROOT, '.work', `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

test('plan and DSL steps JSON schemas contain no $ref, $defs, or oneOf', () => {
  const app: AppConfig = {
    id: 'sample',
    startPaths: ['/'],
    setups: { login: [{ op: 'goto', path: '/login' }] },
    destructiveExempt: [],
  };
  for (const [label, schema] of [
    ['plan', getPlanJsonSchema(app, ['S01', 'S02'])],
    ['dsl-steps', getDslStepsJsonSchema()],
  ] as const) {
    const raw = JSON.stringify(schema);
    assert.equal(raw.includes('"$ref"'), false, `${label} must not contain $ref`);
    assert.equal(raw.includes('"$defs"'), false, `${label} must not contain $defs`);
    assert.equal(raw.includes('"oneOf"'), false, `${label} must not contain oneOf`);
  }
});

test('prompts contain no app-specific words and both arms share identical case user prompts', () => {
  const promptsDir = path.join(ROOT, 'prompts');
  const forbidden = [
    'tasklist',
    'helpdesk',
    'klinik',
    'pantrycart',
    'desklite',
    'sejahtera',
    'whole milk',
    'sourdough',
    'tk-101',
    'kl-201',
    'poli umum',
  ];
  for (const file of fs.readdirSync(promptsDir)) {
    if (!file.endsWith('.md')) continue;
    const text = fs.readFileSync(path.join(promptsDir, file), 'utf8').toLowerCase();
    for (const word of forbidden) {
      assert.equal(text.includes(word), false, `Prompt ${file} must not contain app-specific word "${word}"`);
    }
  }

  assert.equal(makeSuiteId('qwen3.5:9b', 'dsl', 1), '9b-dsl-s1');
  assert.equal(makeSuiteId('qwen3.5:9b', 'dsl', 1, true), '9b-dsl-s1-repair');
  assert.equal(makeSuiteId('qwen3.5:9b', 'freeform', 2), '9b-freeform-s2');

  const app: AppConfig = { id: 'miniapp', startPaths: ['/'], setups: {}, destructiveExempt: [] };
  const p1 = buildCaseUserPrompt({
    specText: '# Spec',
    app,
    testCase: { id: 'T01', title: 'Test', requirement: 'R1', setup: 'none', states: ['S01'], goal: 'Check heading' },
    explored: {
      app: 'miniapp',
      maxDepth: 3,
      maxStates: 25,
      snapshotTrimRule: 'rule',
      states: [
        {
          id: 'S01',
          setup: 'none',
          startPath: '/',
          depth: 0,
          actions: [],
          urlPath: '/',
          ariaSnapshot: '- heading "Mini"',
          snapshotBytes: 16,
          snapshotHash: 'h',
          summary: 's',
        },
      ],
    },
    guardEnabled: true,
  });
  assert.ok(p1.includes('<<<PAGE_DATA_UNTRUSTED_START>>>'));
  assert.equal(normalizeErrorForRepair('http://127.0.0.1:54321/err \x1b[31mboom\x1b[0m'), 'http://127.0.0.1:<PORT>/err boom');
});

test('freeze writes hashes, detects tampering, and matrix refuses held-out mutants without valid frozen.json', async () => {
  const dir = makeTempDir('freeze-gate');
  for (const sub of ['src', 'prompts', 'apps', 'explored', 'suites/baseline', 'suites/_shared']) {
    fs.mkdirSync(path.join(dir, sub), { recursive: true });
    fs.writeFileSync(path.join(dir, sub, 'a.txt'), 'hello\n', 'utf8');
  }
  const freezePath = path.join(dir, 'frozen.json');
  try {
    assert.throws(() => verifyFreezeFile(dir, freezePath), /missing/i);
    const written = writeFreezeFile({ rootDir: dir, mutantsSha: 'deadbeef', outPath: freezePath });
    assert.equal(written.mutantsSha, 'deadbeef');
    assert.deepEqual(verifyFreezeFile(dir, freezePath), written);

    // Tamper with prompts -> must reject
    fs.writeFileSync(path.join(dir, 'prompts', 'a.txt'), 'tampered\n', 'utf8');
    assert.throws(() => verifyFreezeFile(dir, freezePath), /promptsSha/);

    // Matrix refuses dsl suite on non-tasklist app against mutants when frozen.json is missing or mismatched
    const miniSpec = path.join(dir, 'mini.spec.ts');
    fs.writeFileSync(miniSpec, 'test("t", async () => {});\n', 'utf8');
    await assert.rejects(
      runMatrix({
        rootDir: dir,
        appsDir: path.join(ROOT, 'test', 'fixtures'),
        workDir: path.join(dir, 'w'),
        rawLogPath: path.join(dir, 'raw.jsonl'),
        mutantsDir: path.join(ROOT, 'test', 'fixtures', 'mutants'),
        freezePath,
        targets: [{ suite: '9b-dsl-s1', app: 'miniapp', arm: 'dsl', specPath: miniSpec }],
      }),
      /frozen\.json mismatch on promptsSha/i,
    );
    await assert.rejects(
      runMatrix({
        rootDir: dir,
        appsDir: path.join(ROOT, 'test', 'fixtures'),
        workDir: path.join(dir, 'w'),
        rawLogPath: path.join(dir, 'raw.jsonl'),
        mutantsDir: path.join(ROOT, 'test', 'fixtures', 'mutants'),
        freezePath: path.join(dir, 'nonexistent-frozen.json'),
        targets: [{ suite: '9b-dsl-s1', app: 'miniapp', arm: 'dsl', specPath: miniSpec }],
      }),
      /missing.*nonexistent-frozen\.json/i,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('generateSuite + repairSuite end-to-end on miniapp with fake Ollama and offline byte-identical replay', async () => {
  const dir = makeTempDir('agent-e2e');
  const appsDir = path.join(dir, 'apps');
  const exploredDir = path.join(dir, 'explored');
  const cacheDir = path.join(dir, 'cache');
  const out1 = path.join(dir, 'out1');
  const out2 = path.join(dir, 'out2');

  // Copy miniapp fixture and add a SPEC.md
  fs.cpSync(path.join(ROOT, 'test', 'fixtures', 'miniapp'), path.join(appsDir, 'miniapp'), { recursive: true });
  fs.writeFileSync(
    path.join(appsDir, 'miniapp', 'SPEC.md'),
    '# MiniApp\n1. **R1**: Shows Price: 10 and Count: 0.\n2. **R2**: Clicking Add one increments Count to 1.\n',
    'utf8',
  );

  // Explore miniapp
  const explored = await exploreApp({ appDir: path.join(appsDir, 'miniapp') });
  fs.mkdirSync(path.join(exploredDir, 'miniapp'), { recursive: true });
  fs.writeFileSync(path.join(exploredDir, 'miniapp', 'states.json'), `${JSON.stringify(explored, null, 2)}\n`, 'utf8');

  // Fake Ollama:
  // - Plan returns 3 cases:
  //   T01: passing test (kept unchanged by repair)
  //   T02: broken test (wrong expected text -> repair fixes it!)
  //   T03: broken test that repair drops assertions on attempt 1 and fails clean on attempt 2 -> unreliable!
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      if (req.url === '/api/version') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ version: '0.40.18' }));
        return;
      }
      if (req.url === '/api/tags') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ models: [{ name: 'qwen3.5:9b', digest: 'fake-digest' }] }));
        return;
      }
      if (req.url === '/api/chat') {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
          messages: Array<{ role: string; content: string }>;
          options: { seed: number };
        };
        const sys = body.messages[0]?.content ?? '';
        const usr = body.messages[1]?.content ?? '';
        let content = '{}';

        if (sys.includes('test planner')) {
          content = JSON.stringify({
            cases: [
              { title: 'Initial price', requirement: 'R1', setup: 'none', states: ['S01'], goal: 'Verify Price: 10' },
              { title: 'Increment count', requirement: 'R2', setup: 'none', states: ['S01'], goal: 'Click Add one and verify Count: 1' },
              { title: 'Unfixable check', requirement: 'R3', setup: 'none', states: ['S01'], goal: 'Verify impossible text' },
            ],
          });
        } else if (sys.includes('repairing')) {
          if (usr.includes('- ID: T02')) {
            // Valid repair for T02 with >= 1 assertion
            content = JSON.stringify({
              steps: [
                { op: 'goto', path: '/' },
                { op: 'click', role: 'button', name: 'Add one' },
                { op: 'expectText', text: 'Count: 1' },
              ],
            });
          } else {
            // Unfixable T03 -> still fails on clean app
            content = JSON.stringify({
              steps: [
                { op: 'goto', path: '/' },
                { op: 'expectText', text: 'Still Wrong Text' },
              ],
            });
          }
        } else {
          // Initial DSL scripting
          if (usr.includes('- ID: T01')) {
            content = JSON.stringify({
              steps: [
                { op: 'goto', path: '/' },
                { op: 'expectText', text: 'Price: 10' },
              ],
            });
          } else if (usr.includes('- ID: T02')) {
            // Wrong text initially
            content = JSON.stringify({
              steps: [
                { op: 'goto', path: '/' },
                { op: 'click', role: 'button', name: 'Add one' },
                { op: 'expectText', text: 'Count: 999' },
              ],
            });
          } else {
            content = JSON.stringify({
              steps: [
                { op: 'goto', path: '/' },
                { op: 'expectText', text: 'Never Appears' },
              ],
            });
          }
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            message: { role: 'assistant', content },
            done: true,
            done_reason: 'stop',
            prompt_eval_count: 100,
            eval_count: 40,
            total_duration: 250_000_000,
          }),
        );
        return;
      }
      res.writeHead(404);
      res.end();
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const fakeUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Live generation + repair
    const gen1 = await generateSuite({
      rootDir: ROOT,
      appsDir,
      exploredDir,
      cacheDir,
      outRootDir: out1,
      baseUrl: fakeUrl,
      model: 'qwen3.5:9b',
      seed: 1,
      arm: 'dsl',
      apps: ['miniapp'],
      offline: false,
    });
    assert.equal(gen1.manifest.perApp?.miniapp.generated, 3);

    const rep1 = await repairSuite({
      rootDir: ROOT,
      suiteId: gen1.suiteId,
      apps: ['miniapp'],
      appsDir,
      exploredDir,
      cacheDir,
      suitesRootDir: out1,
      outRootDir: out1,
      workDir: path.join(dir, 'work1'),
      baseUrl: fakeUrl,
      offline: false,
    });
    assert.equal(rep1.manifest.repair, true);
    assert.equal(rep1.manifest.repairStats?.attempted, 2);
    assert.equal(rep1.manifest.repairStats?.accepted, 1);
    assert.equal(rep1.manifest.repairStats?.assertionsChanged, 1);
    assert.equal(rep1.manifest.repairStats?.unreliable, 1);

    // 2. Shut down fake Ollama and replay BOTH generate and repair completely offline into out2
    await new Promise<void>((resolve) => server.close(() => resolve()));

    const gen2 = await generateSuite({
      rootDir: ROOT,
      appsDir,
      exploredDir,
      cacheDir,
      outRootDir: out2,
      baseUrl: 'http://127.0.0.1:1',
      model: 'qwen3.5:9b',
      seed: 1,
      arm: 'dsl',
      apps: ['miniapp'],
      offline: true,
    });
    const rep2 = await repairSuite({
      rootDir: ROOT,
      suiteId: gen2.suiteId,
      apps: ['miniapp'],
      appsDir,
      exploredDir,
      cacheDir,
      suitesRootDir: out2,
      outRootDir: out2,
      workDir: path.join(dir, 'work2'),
      baseUrl: 'http://127.0.0.1:1',
      offline: true,
    });

    // Compare EVERY file byte-for-byte between live (out1) and offline replay (out2)
    for (const suite of [gen1.suiteId, rep1.suiteId]) {
      const files1 = fs.readdirSync(path.join(out1, suite)).sort();
      const files2 = fs.readdirSync(path.join(out2, suite)).sort();
      assert.deepEqual(files1, files2);
      for (const f of files1) {
        const b1 = fs.readFileSync(path.join(out1, suite, f));
        const b2 = fs.readFileSync(path.join(out2, suite, f));
        assert.equal(b1.equals(b2), true, `Offline replay mismatch in ${suite}/${f}`);
      }
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve())).catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
