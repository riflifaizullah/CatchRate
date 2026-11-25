import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

export const MUTANT_CLASSES = [
  'logic',
  'validation',
  'ui-state',
  'navigation',
  'label',
  'localization',
  'a11y',
] as const;

export type MutantClass = (typeof MUTANT_CLASSES)[number];

export const MutantEditSchema = z.object({
  file: z.string().min(1),
  find: z.string().min(1),
  replace: z.string(),
});

export const MutantWitnessSchema = z.union([
  z.object({
    kind: z.literal('dsl'),
    script: z.unknown(),
  }),
  z.object({
    kind: z.literal('playwright'),
    file: z.string().min(1),
  }),
]);

export const MutantSchema = z.object({
  id: z.string().min(1),
  app: z.string().min(1),
  class: z.enum(MUTANT_CLASSES),
  requirement: z.string().min(1),
  author: z.string().min(1),
  description: z.string().min(1),
  edits: z.array(MutantEditSchema).min(1),
  witness: MutantWitnessSchema,
});

export type Mutant = z.infer<typeof MutantSchema>;

export function normalizeLF(text: string): string {
  return text.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
}

function resolveSafeEditPath(destRoot: string, rawRelFile: string): string {
  if (!rawRelFile || rawRelFile.includes('\0')) {
    throw new Error(`Invalid edit file path "${rawRelFile}": must be a relative path`);
  }
  if (path.isAbsolute(rawRelFile) || /^[A-Za-z]:/.test(rawRelFile) || rawRelFile.startsWith('/') || rawRelFile.startsWith('\\')) {
    throw new Error(`Rejected absolute or traversal path in edit.file: "${rawRelFile}"`);
  }
  const normalizedSegments = rawRelFile.replaceAll('\\', '/').split('/');
  if (normalizedSegments.some((seg) => seg === '..' || seg === '')) {
    throw new Error(`Rejected path traversal in edit.file: "${rawRelFile}"`);
  }
  const rootResolved = path.resolve(destRoot);
  const fullPath = path.resolve(rootResolved, ...normalizedSegments);
  if (!fullPath.startsWith(rootResolved + path.sep)) {
    throw new Error(`Resolved edit path escapes working copy: "${rawRelFile}"`);
  }
  return fullPath;
}

function countOccurrences(haystack: string, needle: string): number {
  if (needle.length === 0) return 0;
  let count = 0;
  let idx = 0;
  while (true) {
    const found = haystack.indexOf(needle, idx);
    if (found === -1) break;
    count += 1;
    idx = found + 1;
  }
  return count;
}

export function applyMutant(appDir: string, workDir: string, mutant: Mutant): string {
  const safeId = mutant.id.replace(/[^A-Za-z0-9_-]/g, '_');
  const destDir = path.join(workDir, `mutant-${safeId}-${crypto.randomBytes(4).toString('hex')}`);
  fs.mkdirSync(workDir, { recursive: true });
  fs.cpSync(appDir, destDir, { recursive: true });

  try {
    for (const edit of mutant.edits) {
      const targetPath = resolveSafeEditPath(destDir, edit.file);
      if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isFile()) {
        throw new Error(`Target file not found in app copy: "${edit.file}"`);
      }
      const original = normalizeLF(fs.readFileSync(targetPath, 'utf8'));
      const find = normalizeLF(edit.find);
      const replace = normalizeLF(edit.replace);
      const matches = countOccurrences(original, find);
      if (matches !== 1) {
        throw new Error(
          `Mutant ${mutant.id}: edit in "${edit.file}" must match exactly once after LF normalization (found ${matches} matches)`,
        );
      }
      const idx = original.indexOf(find);
      const updated = original.slice(0, idx) + replace + original.slice(idx + find.length);
      fs.writeFileSync(targetPath, updated, 'utf8');
    }
    return destDir;
  } catch (err) {
    fs.rmSync(destDir, { recursive: true, force: true });
    throw err;
  }
}

export interface LoadedMutant {
  mutant: Mutant;
  filePath: string;
}

export function loadMutantsFromDir(mutantsDir: string): LoadedMutant[] {
  const absDir = path.resolve(mutantsDir);
  if (!fs.existsSync(absDir)) return [];

  const jsonFiles: string[] = [];
  function walk(dir: string): void {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith('.json')) {
        jsonFiles.push(full);
      }
    }
  }
  walk(absDir);

  const seen = new Set<string>();
  return jsonFiles.map((filePath) => {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const mutant = MutantSchema.parse(raw);
    if (seen.has(mutant.id)) throw new Error(`Duplicate mutant id "${mutant.id}" in ${filePath}`);
    seen.add(mutant.id);
    return { mutant, filePath };
  });
}
