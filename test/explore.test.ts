import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import * as acorn from 'acorn';
import {
  buildCompactStateIndex,
  exploreApp,
  extractObservedTargets,
  generateAriaControlSpec,
  trimAriaSnapshot,
} from '../src/explore.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

test('trimAriaSnapshot enforces UTF-8 byte budget at line boundaries deterministically', () => {
  const short = '- heading "Hi"\n- button "Go"';
  const t1 = trimAriaSnapshot(short, 200);
  assert.equal(t1.truncated, false);
  assert.equal(t1.text, short);

  const lines = Array.from({ length: 100 }, (_, i) => `- listitem "Item number ${i + 1} with some extra text"`);
  const long = lines.join('\n');
  const t2 = trimAriaSnapshot(long, 300);
  assert.equal(t2.truncated, true);
  assert.ok(Buffer.byteLength(t2.text, 'utf8') <= 300, `Expected <= 300 bytes, got ${Buffer.byteLength(t2.text, 'utf8')}`);
  assert.match(t2.text, /truncated/);
  assert.equal(t2.text, trimAriaSnapshot(long, 300).text);
});

test('exploreApp is deterministic on fixture miniapp and produces valid aria-control spec', async () => {
  const miniAppDir = path.join(ROOT, 'test', 'fixtures', 'miniapp');
  const r1 = await exploreApp({ appDir: miniAppDir });
  const r2 = await exploreApp({ appDir: miniAppDir });

  assert.equal(JSON.stringify(r1), JSON.stringify(r2), 'Two explore runs on miniapp must produce identical states.json');
  assert.ok(r1.states.length >= 2, `Expected at least 2 states on miniapp, got ${r1.states.length}`);
  assert.ok(r1.states.length <= 25);
  for (const s of r1.states) {
    assert.equal(s.urlPath.startsWith('/'), true);
    assert.equal(s.urlPath.includes('127.0.0.1'), false);
    assert.ok(s.depth <= 3);
  }

  const index = buildCompactStateIndex(r1);
  assert.ok(index.includes('S01'));
  const observed = extractObservedTargets(r1);
  assert.ok(observed.roleNames.has('button\0Add one'));

  const spec = generateAriaControlSpec(r1, '../../suites/_shared/fixture.ts', 10);
  assert.doesNotThrow(() => acorn.parse(spec, { ecmaVersion: 2024, sourceType: 'module' }));
  assert.ok(spec.includes('expect.poll'));
});

test('exploreApp is deterministic across two runs on all three real apps', async () => {
  for (const app of ['tasklist', 'helpdesk', 'klinik']) {
    const appDir = path.join(ROOT, 'apps', app);
    const r1 = await exploreApp({ appDir });
    const r2 = await exploreApp({ appDir });

    assert.equal(
      JSON.stringify(r1),
      JSON.stringify(r2),
      `Two explore runs on ${app} must produce identical states.json`,
    );
    assert.ok(r1.states.length >= 3, `Expected >= 3 states on ${app}, got ${r1.states.length}`);
    assert.ok(r1.states.length <= 25, `Expected <= 25 states on ${app}, got ${r1.states.length}`);
    for (const s of r1.states) {
      assert.equal(s.urlPath.includes('127.0.0.1'), false, `URL must not contain host/port on ${app}`);
      assert.ok(s.depth <= 3);
    }
  }
});

test('exploreApp skips non-exempt destructive buttons and allows exempt ones', async () => {
  const tmpDir = path.join(ROOT, '.work', `explore-destr-${Date.now()}`);
  fs.mkdirSync(tmpDir, { recursive: true });
  fs.writeFileSync(
    path.join(tmpDir, 'app.json'),
    JSON.stringify({
      id: 'destrapp',
      startPaths: ['/'],
      setups: {},
      destructiveExempt: [{ path: '/', name: 'Delete item' }],
    }),
    'utf8',
  );
  fs.writeFileSync(
    path.join(tmpDir, 'server.ts'),
    `import http from 'node:http';
const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  if (url.pathname === '/health') { res.writeHead(200); res.end('ok'); return; }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(\`<!DOCTYPE html><html lang="en"><body>
    <h1>Test</h1>
    <p id="out">Idle</p>
    <button type="button" onclick="document.getElementById('out').textContent='Deleted'">Delete item</button>
    <button type="button" onclick="document.getElementById('out').textContent='Wiped'">Wipe database</button>
    <button type="button" onclick="document.getElementById('out').textContent='HapusClicked'">Hapus semua</button>
  </body></html>\`);
});
server.listen(0, '127.0.0.1', () => {
  const a = server.address();
  if (a && typeof a === 'object') process.stdout.write('READY ' + a.port + '\\n');
});
`,
    'utf8',
  );

  try {
    const explored = await exploreApp({ appDir: tmpDir });
    const allSnaps = explored.states.map((s) => s.ariaSnapshot).join('\n');
    assert.ok(allSnaps.includes('Deleted'), 'Exempt destructive button should be explored');
    assert.equal(allSnaps.includes('Wiped'), false, 'Non-exempt English destructive button must NOT be clicked');
    assert.equal(allSnaps.includes('HapusClicked'), false, 'Non-exempt Indonesian destructive button must NOT be clicked');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
