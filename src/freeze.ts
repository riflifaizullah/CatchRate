import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeLF } from './mutate.ts';

export interface FreezeManifest {
  baselineSha: string;
  mutantsSha: string;
  promptsSha: string;
  srcSha: string;
  appsSha: string;
  exploredSha: string;
  sharedSha: string;
}

export function hashDirectoryLF(dirPath: string): string {
  const absDir = path.resolve(dirPath);
  if (!fs.existsSync(absDir)) {
    throw new Error(`Cannot hash missing directory: ${absDir}`);
  }
  const files: string[] = [];
  function walk(cur: string): void {
    const entries = fs.readdirSync(cur, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.work') continue;
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        files.push(full);
      }
    }
  }
  walk(absDir);

  const hash = crypto.createHash('sha256');
  for (const file of files) {
    const rel = path.relative(absDir, file).replaceAll('\\', '/');
    const content = normalizeLF(fs.readFileSync(file, 'utf8'));
    hash.update(rel, 'utf8');
    hash.update('\0', 'utf8');
    hash.update(content, 'utf8');
    hash.update('\0', 'utf8');
  }
  return hash.digest('hex');
}

/** Same as: find . -type f | sort | xargs cat | sha256sum. This is how the sealed set was hashed before phase 2. */
export function hashMutantFiles(dir: string): string {
  const files = (fs.readdirSync(dir, { recursive: true }) as string[])
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => fs.statSync(path.join(dir, f)).isFile())
    .sort();
  const hash = crypto.createHash('sha256');
  for (const f of files) hash.update(normalizeLF(fs.readFileSync(path.join(dir, f), 'utf8')), 'utf8');
  return hash.digest('hex');
}

export function computeFreezeHashes(rootDir: string, mutantsSha: string): FreezeManifest {
  return {
    baselineSha: hashDirectoryLF(path.join(rootDir, 'suites', 'baseline')),
    mutantsSha,
    promptsSha: hashDirectoryLF(path.join(rootDir, 'prompts')),
    srcSha: hashDirectoryLF(path.join(rootDir, 'src')),
    appsSha: hashDirectoryLF(path.join(rootDir, 'apps')),
    exploredSha: hashDirectoryLF(path.join(rootDir, 'explored')),
    sharedSha: hashDirectoryLF(path.join(rootDir, 'suites', '_shared')),
  };
}

export function writeFreezeFile(opts: {
  rootDir: string;
  mutantsSha: string;
  outPath?: string;
}): FreezeManifest {
  if (!opts.mutantsSha || !opts.mutantsSha.trim()) {
    throw new Error('freeze requires a non-empty --mutants-sha');
  }
  const outPath = opts.outPath ?? path.join(opts.rootDir, 'frozen.json');
  if (fs.existsSync(outPath)) {
    throw new Error(`${outPath} already exists. Changing frozen code needs a log entry, then remove the file and freeze again.`);
  }
  const manifest = computeFreezeHashes(opts.rootDir, opts.mutantsSha.trim());
  fs.writeFileSync(outPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return manifest;
}

export function readFreezeFile(rootDir: string, freezePath?: string): FreezeManifest | null {
  const filePath = freezePath ?? path.join(rootDir, 'frozen.json');
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as FreezeManifest;
}

export function verifyFreezeFile(rootDir: string, freezePath?: string, mutantsDir?: string): FreezeManifest {
  const filePath = freezePath ?? path.join(rootDir, 'frozen.json');
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Refusing to run held-out mutants: missing ${filePath}. Run "node src/cli.ts freeze --mutants-sha <sha>" first.`,
    );
  }
  const stored = JSON.parse(fs.readFileSync(filePath, 'utf8')) as FreezeManifest;
  const actual = computeFreezeHashes(rootDir, stored.mutantsSha ?? '');
  const keys: Array<keyof Omit<FreezeManifest, 'mutantsSha'>> = [
    'srcSha',
    'promptsSha',
    'appsSha',
    'exploredSha',
    'baselineSha',
    'sharedSha',
  ];
  for (const key of keys) {
    if (!stored[key] || stored[key] !== actual[key]) {
      throw new Error(
        `Refusing to run held-out mutants: frozen.json mismatch on ${key} (expected ${stored[key] || 'missing'}, got ${actual[key]}).`,
      );
    }
  }
  if (!stored.mutantsSha) {
    throw new Error('Refusing to run held-out mutants: frozen.json missing mutantsSha.');
  }
  if (mutantsDir && hashMutantFiles(mutantsDir) !== stored.mutantsSha) {
    throw new Error('Refusing to run held-out mutants: frozen.json mismatch on mutantsSha.');
  }
  return stored;
}
