import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import {
  chatCompletion,
  LLM_DEFAULT_OPTIONS,
  resolveModelMeta,
  type ChatMessage,
} from '../src/llm.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

function makeTempDir(prefix: string): string {
  const dir = path.join(ROOT, '.work', `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function startFakeOllama(handler: (req: http.IncomingMessage, body: string, res: http.ServerResponse) => void): Promise<{
  url: string;
  close: () => Promise<void>;
}> {
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      handler(req, Buffer.concat(chunks).toString('utf8'), res);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  return {
    url: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

test('llm sends exact Ollama options, caches response, and replays offline without network', async () => {
  const cacheDir = makeTempDir('llm-cache');
  let chatCalls = 0;
  let lastPayload: Record<string, unknown> | null = null;

  const fake = await startFakeOllama((req, body, res) => {
    if (req.url === '/api/version') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ version: '0.40.18' }));
      return;
    }
    if (req.url === '/api/tags') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ models: [{ name: 'qwen3.5:9b', digest: 'digest-abc-123' }] }));
      return;
    }
    if (req.url === '/api/chat') {
      chatCalls += 1;
      lastPayload = JSON.parse(body) as Record<string, unknown>;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          model: 'qwen3.5:9b',
          message: { role: 'assistant', content: '{"ok":true}' },
          done: true,
          done_reason: 'stop',
          prompt_eval_count: 120,
          eval_count: 15,
          total_duration: 1_500_000_000,
          load_duration: 50_000_000,
          prompt_eval_duration: 400_000_000,
          eval_duration: 1_000_000_000,
        }),
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  try {
    const meta = await resolveModelMeta({
      baseUrl: fake.url,
      model: 'qwen3.5:9b',
      cacheDir,
      offline: false,
    });
    assert.equal(meta.ollamaVersion, '0.40.18');
    assert.equal(meta.modelDigest, 'digest-abc-123');

    const messages: ChatMessage[] = [
      { role: 'system', content: 'Be precise.' },
      { role: 'user', content: 'Return ok.' },
    ];
    const format = { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] };

    const r1 = await chatCompletion({
      baseUrl: fake.url,
      model: 'qwen3.5:9b',
      modelDigest: meta.modelDigest,
      ollamaVersion: meta.ollamaVersion,
      seed: 1,
      messages,
      format,
      cacheDir,
      offline: false,
    });

    assert.equal(chatCalls, 1);
    assert.equal(r1.ok, true);
    assert.equal(r1.cached, false);
    assert.equal(r1.content, '{"ok":true}');
    assert.equal(r1.promptTokens, 120);
    assert.equal(r1.outputTokens, 15);
    assert.equal(r1.wallMs, 1500);

    const payload = lastPayload as Record<string, unknown> | null;
    assert.ok(payload !== null);
    assert.equal(payload.stream, false);
    assert.equal(payload.think, false);
    assert.equal(payload.truncate, false);
    assert.deepEqual(payload.options, { ...LLM_DEFAULT_OPTIONS, seed: 1 });
    assert.deepEqual(payload.format, format);

    // Second live call hits cache
    const r2 = await chatCompletion({
      baseUrl: fake.url,
      model: 'qwen3.5:9b',
      modelDigest: meta.modelDigest,
      ollamaVersion: meta.ollamaVersion,
      seed: 1,
      messages,
      format,
      cacheDir,
      offline: false,
    });
    assert.equal(chatCalls, 1);
    assert.equal(r2.cached, true);
    assert.equal(r2.wallMs, 1500);

    // Shut down server and verify offline replay makes zero network calls
    await fake.close();

    const offlineMeta = await resolveModelMeta({
      baseUrl: 'http://127.0.0.1:1',
      model: 'qwen3.5:9b',
      cacheDir,
      offline: true,
    });
    assert.equal(offlineMeta.modelDigest, 'digest-abc-123');
    assert.equal(offlineMeta.ollamaVersion, '0.40.18');

    const r3 = await chatCompletion({
      baseUrl: 'http://127.0.0.1:1',
      model: 'qwen3.5:9b',
      modelDigest: offlineMeta.modelDigest,
      ollamaVersion: offlineMeta.ollamaVersion,
      seed: 1,
      messages,
      format,
      cacheDir,
      offline: true,
    });
    assert.equal(r3.ok, true);
    assert.equal(r3.cached, true);
    assert.equal(r3.content, '{"ok":true}');
    assert.equal(r3.wallMs, 1500);

    // Offline cache miss throws without network call
    await assert.rejects(
      chatCompletion({
        baseUrl: 'http://127.0.0.1:1',
        model: 'qwen3.5:9b',
        modelDigest: offlineMeta.modelDigest,
        ollamaVersion: offlineMeta.ollamaVersion,
        seed: 2,
        messages,
        format,
        cacheDir,
        offline: true,
      }),
      /cache miss/i,
    );
  } finally {
    await fake.close().catch(() => {});
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});

test('llm classifies HTTP 400 context overflow and done_reason=length as typed, non-retried failures', async () => {
  const cacheDir = makeTempDir('llm-fail');
  let calls = 0;

  const fake = await startFakeOllama((req, body, res) => {
    if (req.url === '/api/chat') {
      calls += 1;
      const parsed = JSON.parse(body) as { messages: ChatMessage[] };
      const text = parsed.messages[0]?.content ?? '';
      if (text.includes('OVERFLOW')) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'prompt exceeds context length' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          model: 'qwen3.5:9b',
          message: { role: 'assistant', content: '{"partial":' },
          done: true,
          done_reason: 'length',
          prompt_eval_count: 200,
          eval_count: 1200,
          total_duration: 2_000_000_000,
        }),
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  try {
    const overflow = await chatCompletion({
      baseUrl: fake.url,
      model: 'qwen3.5:9b',
      modelDigest: 'd1',
      ollamaVersion: '0.40.18',
      seed: 1,
      messages: [{ role: 'user', content: 'OVERFLOW prompt' }],
      cacheDir,
      offline: false,
    });
    assert.equal(overflow.ok, false);
    if (!overflow.ok) {
      assert.equal(overflow.reason, 'context_overflow');
    }
    assert.equal(calls, 1, 'must never retry with shorter prompt');

    const truncated = await chatCompletion({
      baseUrl: fake.url,
      model: 'qwen3.5:9b',
      modelDigest: 'd1',
      ollamaVersion: '0.40.18',
      seed: 1,
      messages: [{ role: 'user', content: 'LONG output' }],
      cacheDir,
      offline: false,
    });
    assert.equal(truncated.ok, false);
    if (!truncated.ok) {
      assert.equal(truncated.reason, 'length_truncated');
    }
    assert.equal(calls, 2, 'must never retry truncated output');

    // Both typed failures replay identically offline
    await fake.close();
    const overflowReplay = await chatCompletion({
      baseUrl: 'http://127.0.0.1:1',
      model: 'qwen3.5:9b',
      modelDigest: 'd1',
      ollamaVersion: '0.40.18',
      seed: 1,
      messages: [{ role: 'user', content: 'OVERFLOW prompt' }],
      cacheDir,
      offline: true,
    });
    assert.equal(overflowReplay.ok, false);
    if (!overflowReplay.ok) assert.equal(overflowReplay.reason, 'context_overflow');

    const truncReplay = await chatCompletion({
      baseUrl: 'http://127.0.0.1:1',
      model: 'qwen3.5:9b',
      modelDigest: 'd1',
      ollamaVersion: '0.40.18',
      seed: 1,
      messages: [{ role: 'user', content: 'LONG output' }],
      cacheDir,
      offline: true,
    });
    assert.equal(truncReplay.ok, false);
    if (!truncReplay.ok) assert.equal(truncReplay.reason, 'length_truncated');
  } finally {
    await fake.close().catch(() => {});
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});

test('resolveModelMeta reads committed manifest fallback in offline mode', async () => {
  const dir = makeTempDir('llm-manifest');
  const cacheDir = path.join(dir, 'cache');
  const manifestPath = path.join(dir, 'manifest.json');
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(
    manifestPath,
    JSON.stringify({
      id: '9b-dsl-s1',
      model: 'qwen3.5:9b',
      modelDigest: 'manifest-digest-999',
      ollamaVersion: '0.40.18',
      gpu: 'Test GPU',
    }),
    'utf8',
  );
  try {
    const meta = await resolveModelMeta({
      baseUrl: 'http://127.0.0.1:1',
      model: 'qwen3.5:9b',
      cacheDir,
      offline: true,
      fallbackManifestPaths: [manifestPath],
    });
    assert.equal(meta.modelDigest, 'manifest-digest-999');
    assert.equal(meta.ollamaVersion, '0.40.18');
    assert.equal(meta.gpu, 'Test GPU');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
