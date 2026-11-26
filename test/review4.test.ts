import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');

// v2 keeps frozen.json as the v1 record, so the matrix must be able to check a different freeze file.
test('matrix checks the freeze file given with --freeze', () => {
  const missing = path.join(ROOT, '.work', `no-such-freeze-${process.pid}.json`);
  const res = spawnSync(process.execPath, [
    'src/cli.ts', 'matrix', '--suites', 'v2-9b-dsl-s1', '--apps', 'helpdesk',
    '--dir', 'mutants', '--freeze', missing, '--run-id', `review4-${process.pid}`,
  ], { cwd: ROOT, encoding: 'utf8' });
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /no-such-freeze-/);
});
