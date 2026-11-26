import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_OLLAMA_URL = process.env.OLLAMA_HOST || 'http://127.0.0.1:11434';

export const LLM_DEFAULT_OPTIONS = {
  num_ctx: 8192,
  num_predict: 1200,
  temperature: 0.7,
  top_p: 0.8,
  top_k: 20,
  presence_penalty: 0,
} as const;

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ModelMeta {
  model: string;
  modelDigest: string;
  ollamaVersion: string;
  gpu: string;
}

export type LlmFailureReason = 'context_overflow' | 'length_truncated';

export type ChatCompletionResult =
  | {
      ok: true;
      content: string;
      doneReason: string;
      promptTokens: number;
      outputTokens: number;
      wallMs: number;
      cacheKey: string;
      cached: boolean;
    }
  | {
      ok: false;
      reason: LlmFailureReason;
      message: string;
      content: string;
      doneReason: string;
      promptTokens: number;
      outputTokens: number;
      wallMs: number;
      cacheKey: string;
      cached: boolean;
    };

export interface ChatCompletionParams {
  baseUrl?: string;
  model: string;
  modelDigest: string;
  ollamaVersion: string;
  seed: number;
  messages: ChatMessage[];
  format?: Record<string, unknown>;
  cacheDir: string;
  offline: boolean;
}

interface CacheEntry {
  key: {
    modelDigest: string;
    ollamaVersion: string;
    options: Record<string, number>;
    think: false;
    format: Record<string, unknown> | null;
    messages: ChatMessage[];
  };
  ok: boolean;
  failureReason?: LlmFailureReason;
  errorMessage?: string;
  content: string;
  doneReason: string;
  promptTokens: number;
  outputTokens: number;
  totalDurationNs: number;
  loadDurationNs: number;
  promptEvalDurationNs: number;
  evalDurationNs: number;
  wallMs: number;
}

interface EnvMetaFile {
  ollamaVersion: string;
  gpu: string;
  models: Record<string, { digest: string }>;
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalJson(v)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

export function computeLlmCacheKey(params: {
  modelDigest: string;
  ollamaVersion: string;
  seed: number;
  messages: ChatMessage[];
  format?: Record<string, unknown>;
}): { hash: string; keyObj: CacheEntry['key'] } {
  const keyObj: CacheEntry['key'] = {
    modelDigest: params.modelDigest,
    ollamaVersion: params.ollamaVersion,
    options: {
      ...LLM_DEFAULT_OPTIONS,
      seed: params.seed,
    },
    think: false,
    format: params.format ?? null,
    messages: params.messages,
  };
  const hash = crypto.createHash('sha256').update(canonicalJson(keyObj), 'utf8').digest('hex');
  return { hash, keyObj };
}

export function detectGpuName(): string {
  try {
    const out = execFileSync('nvidia-smi', ['--query-gpu=name', '--format=csv,noheader'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    }).trim();
    const firstLine = out.split(/\r?\n/)[0]?.trim();
    return firstLine || 'unknown';
  } catch {
    return 'unknown';
  }
}

function readEnvMeta(cacheDir: string): EnvMetaFile | null {
  const metaPath = path.join(cacheDir, 'env.json');
  if (!fs.existsSync(metaPath)) return null;
  return JSON.parse(fs.readFileSync(metaPath, 'utf8')) as EnvMetaFile;
}

function writeEnvMeta(cacheDir: string, meta: EnvMetaFile): void {
  fs.mkdirSync(cacheDir, { recursive: true });
  const sortedModels: Record<string, { digest: string }> = {};
  for (const k of Object.keys(meta.models).sort()) {
    sortedModels[k] = meta.models[k];
  }
  const normalized: EnvMetaFile = {
    ollamaVersion: meta.ollamaVersion,
    gpu: meta.gpu,
    models: sortedModels,
  };
  fs.writeFileSync(path.join(cacheDir, 'env.json'), `${JSON.stringify(normalized, null, 2)}\n`, 'utf8');
}

export async function resolveModelMeta(opts: {
  baseUrl?: string;
  model: string;
  cacheDir: string;
  offline: boolean;
  fallbackManifestPaths?: string[];
}): Promise<ModelMeta> {
  if (opts.offline) {
    // Offline mode: NEVER make any network call. Read from cache/llm/env.json first, then committed manifests.
    const envMeta = readEnvMeta(opts.cacheDir);
    if (envMeta && envMeta.models[opts.model]?.digest && envMeta.ollamaVersion) {
      return {
        model: opts.model,
        modelDigest: envMeta.models[opts.model].digest,
        ollamaVersion: envMeta.ollamaVersion,
        gpu: envMeta.gpu || 'unknown',
      };
    }

    for (const mPath of opts.fallbackManifestPaths ?? []) {
      if (fs.existsSync(mPath)) {
        const parsed = JSON.parse(fs.readFileSync(mPath, 'utf8')) as {
          model?: string | null;
          modelDigest?: string | null;
          ollamaVersion?: string | null;
          gpu?: string;
        };
        if (parsed.model === opts.model && parsed.modelDigest && parsed.ollamaVersion) {
          return {
            model: opts.model,
            modelDigest: parsed.modelDigest,
            ollamaVersion: parsed.ollamaVersion,
            gpu: parsed.gpu || 'unknown',
          };
        }
      }
    }

    throw new Error(
      `Offline mode: missing committed model metadata for "${opts.model}". Expected manifest or ${path.join(opts.cacheDir, 'env.json')}.`,
    );
  }

  const baseUrl = (opts.baseUrl || DEFAULT_OLLAMA_URL).replace(/\/+$/, '');
  const [verRes, tagsRes] = await Promise.all([
    fetch(`${baseUrl}/api/version`),
    fetch(`${baseUrl}/api/tags`),
  ]);
  if (!verRes.ok) {
    throw new Error(`Failed to fetch Ollama version (${verRes.status}): ${await verRes.text()}`);
  }
  if (!tagsRes.ok) {
    throw new Error(`Failed to fetch Ollama tags (${tagsRes.status}): ${await tagsRes.text()}`);
  }
  const verJson = (await verRes.json()) as { version?: string };
  const tagsJson = (await tagsRes.json()) as {
    models?: Array<{ name?: string; model?: string; digest?: string }>;
  };

  const ollamaVersion = verJson.version;
  if (!ollamaVersion) {
    throw new Error('Ollama /api/version returned no version');
  }
  const found = (tagsJson.models ?? []).find(
    (m) => m.name === opts.model || m.model === opts.model,
  );
  if (!found || !found.digest) {
    throw new Error(`Model "${opts.model}" not found in Ollama /api/tags`);
  }

  const gpu = detectGpuName();
  const existing = readEnvMeta(opts.cacheDir);
  writeEnvMeta(opts.cacheDir, {
    ollamaVersion,
    gpu,
    models: {
      ...(existing?.models ?? {}),
      [opts.model]: { digest: found.digest },
    },
  });

  return {
    model: opts.model,
    modelDigest: found.digest,
    ollamaVersion,
    gpu,
  };
}

function entryToResult(entry: CacheEntry, cacheKey: string, cached: boolean): ChatCompletionResult {
  if (!entry.ok) {
    return {
      ok: false,
      reason: entry.failureReason ?? 'length_truncated',
      message: entry.errorMessage ?? 'LLM call failed',
      content: entry.content,
      doneReason: entry.doneReason,
      promptTokens: entry.promptTokens,
      outputTokens: entry.outputTokens,
      wallMs: entry.wallMs,
      cacheKey,
      cached,
    };
  }
  return {
    ok: true,
    content: entry.content,
    doneReason: entry.doneReason,
    promptTokens: entry.promptTokens,
    outputTokens: entry.outputTokens,
    wallMs: entry.wallMs,
    cacheKey,
    cached,
  };
}

export async function chatCompletion(params: ChatCompletionParams): Promise<ChatCompletionResult> {
  const { hash, keyObj } = computeLlmCacheKey({
    modelDigest: params.modelDigest,
    ollamaVersion: params.ollamaVersion,
    seed: params.seed,
    messages: params.messages,
    format: params.format,
  });

  const cacheFile = path.join(params.cacheDir, `${hash}.json`);
  if (fs.existsSync(cacheFile)) {
    const cachedEntry = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as CacheEntry;
    return entryToResult(cachedEntry, hash, true);
  }

  if (params.offline) {
    throw new Error(`Offline LLM cache miss for ${hash} (model=${params.model}, seed=${params.seed})`);
  }

  const baseUrl = (params.baseUrl || DEFAULT_OLLAMA_URL).replace(/\/+$/, '');
  const payload: Record<string, unknown> = {
    model: params.model,
    messages: params.messages,
    stream: false,
    think: false,
    truncate: false,
    options: keyObj.options,
  };
  if (params.format) {
    payload.format = params.format;
  }

  const startedAt = Date.now();
  const res = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const measuredMs = Date.now() - startedAt;

  const errText = res.ok ? '' : await res.text();
  if (res.status === 400 && /context/i.test(errText)) {
    const entry: CacheEntry = {
      key: keyObj,
      ok: false,
      failureReason: 'context_overflow',
      errorMessage: `HTTP 400 context overflow: ${errText.slice(0, 300)}`,
      content: '',
      doneReason: 'error_400',
      promptTokens: 0,
      outputTokens: 0,
      totalDurationNs: 0,
      loadDurationNs: 0,
      promptEvalDurationNs: 0,
      evalDurationNs: 0,
      wallMs: measuredMs,
    };
    fs.mkdirSync(params.cacheDir, { recursive: true });
    fs.writeFileSync(cacheFile, `${JSON.stringify(entry, null, 2)}\n`, 'utf8');
    return entryToResult(entry, hash, false);
  }

  if (!res.ok) {
    throw new Error(`Ollama /api/chat failed with HTTP ${res.status}: ${errText.slice(0, 400)}`);
  }

  const data = (await res.json()) as {
    message?: { content?: string };
    done_reason?: string;
    prompt_eval_count?: number;
    eval_count?: number;
    total_duration?: number;
    load_duration?: number;
    prompt_eval_duration?: number;
    eval_duration?: number;
  };

  const content = data.message?.content ?? '';
  const doneReason = data.done_reason ?? '';
  const promptTokens = data.prompt_eval_count ?? 0;
  const outputTokens = data.eval_count ?? 0;
  const totalDurationNs = data.total_duration ?? 0;
  const loadDurationNs = data.load_duration ?? 0;
  const promptEvalDurationNs = data.prompt_eval_duration ?? 0;
  const evalDurationNs = data.eval_duration ?? 0;
  const wallMs = totalDurationNs > 0 ? Math.round(totalDurationNs / 1e6) : measuredMs;

  const truncated = doneReason === 'length';
  const entry: CacheEntry = {
    key: keyObj,
    ok: !truncated,
    ...(truncated
      ? {
          failureReason: 'length_truncated' as const,
          errorMessage: `Output truncated at token cap (done_reason="length", eval_count=${outputTokens})`,
        }
      : {}),
    content,
    doneReason,
    promptTokens,
    outputTokens,
    totalDurationNs,
    loadDurationNs,
    promptEvalDurationNs,
    evalDurationNs,
    wallMs,
  };

  fs.mkdirSync(params.cacheDir, { recursive: true });
  fs.writeFileSync(cacheFile, `${JSON.stringify(entry, null, 2)}\n`, 'utf8');
  return entryToResult(entry, hash, false);
}
