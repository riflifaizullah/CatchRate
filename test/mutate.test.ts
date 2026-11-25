import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { applyMutant, MutantSchema, type Mutant } from '../src/mutate.ts';

function makeTempApp(): { root: string; appDir: string; workDir: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'catchrate-mutate-'));
  const appDir = path.join(root, 'app');
  const workDir = path.join(root, '.work');
  fs.mkdirSync(path.join(appDir, 'public'), { recursive: true });
  fs.writeFileSync(path.join(appDir, 'server.ts'), 'line1\r\nconst x = 1;\r\nconst dup = 0;\r\nconst dup = 0;\r\n', 'utf8');
  fs.writeFileSync(path.join(appDir, 'public', 'app.js'), 'console.log("ok");\n', 'utf8');
  return { root, appDir, workDir };
}

function baseMutant(edits: Mutant['edits']): Mutant {
  return MutantSchema.parse({
    id: 'M-01',
    app: 'miniapp',
    class: 'logic',
    requirement: 'R1',
    author: 'test',
    description: 'test mutant',
    edits,
    witness: {
      kind: 'dsl',
      script: {
        id: 'W1',
        title: 't',
        requirement: 'R1',
        steps: [
          { op: 'goto', path: '/' },
          { op: 'expectText', text: 'x' },
        ],
      },
    },
  });
}

test('applyMutant copies app to workDir, normalizes LF, applies single match, and never touches original', () => {
  const { root, appDir, workDir } = makeTempApp();
  try {
    const origBefore = fs.readFileSync(path.join(appDir, 'server.ts'), 'utf8');
    const mutant = baseMutant([{ file: 'server.ts', find: 'line1\nconst x = 1;', replace: 'line1\nconst x = 2;' }]);
    const outDir = applyMutant(appDir, workDir, mutant);

    const mutated = fs.readFileSync(path.join(outDir, 'server.ts'), 'utf8');
    assert.equal(mutated.includes('\r'), false, 'output normalized to LF');
    assert.equal(mutated.includes('const x = 2;'), true);
    assert.equal(fs.readFileSync(path.join(appDir, 'server.ts'), 'utf8'), origBefore, 'original untouched');
    assert.equal(fs.existsSync(path.join(outDir, 'public', 'app.js')), true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('applyMutant throws when find has 0 matches or >1 matches', () => {
  const { root, appDir, workDir } = makeTempApp();
  try {
    assert.throws(
      () => applyMutant(appDir, workDir, baseMutant([{ file: 'server.ts', find: 'not-present', replace: 'x' }])),
      /0 matches|exactly once/i,
    );
    assert.throws(
      () => applyMutant(appDir, workDir, baseMutant([{ file: 'server.ts', find: 'const dup = 0;', replace: 'const dup = 1;' }])),
      /2 matches|exactly once/i,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('applyMutant rejects path traversal and absolute paths in edit.file', () => {
  const { root, appDir, workDir } = makeTempApp();
  try {
    for (const badFile of ['../secret.txt', '..\\secret.txt', '/etc/passwd', 'C:\\Windows\\win.ini', 'public/../../outside.js']) {
      assert.throws(
        () => applyMutant(appDir, workDir, baseMutant([{ file: badFile, find: 'a', replace: 'b' }])),
        /traversal|outside|relative/i,
        `expected rejection for ${badFile}`,
      );
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
