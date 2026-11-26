import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { runPlaywrightDiagnostic } from '../src/matrix.ts';
import { startApp } from '../src/serve.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const FIXTURES = path.join(ROOT, 'test', 'fixtures');

// A blocked event loop lets pooled keep-alive sockets go stale while Playwright runs.
// On Linux the next health check or Ollama call then hits "other side closed".
test('Playwright runs do not block the event loop, so health checks after a run still work', async () => {
  const app = await startApp(path.join(FIXTURES, 'miniapp'));
  let ticks = 0;
  const timer = setInterval(() => ticks++, 50);
  try {
    assert.equal(await app.healthCheck(), true);
    const { rows } = await runPlaywrightDiagnostic({
      rootDir: ROOT,
      appsDir: FIXTURES,
      workDir: path.join(ROOT, '.work', `review3-${process.pid}`),
      specPath: path.join(FIXTURES, 'miniapp.spec.ts'),
      baseUrl: app.url,
      suite: 'review3',
      app: 'miniapp',
      reps: 1,
      captureFailureAria: false,
    });
    assert.ok(rows.length > 0, 'playwright produced rows');
    assert.ok(ticks > 5, `event loop ticked only ${ticks} times during the run`);
    assert.equal(await app.healthCheck(), true);
  } finally {
    clearInterval(timer);
    await app.stop();
  }
});
