// Runs the swimming maze path check (scripts/check-mazes.mjs) as part of the suite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

test('swim mazes: reachable rings, fair tour length, fish lanes', () => {
  const r = spawnSync(process.execPath, [new URL('../scripts/check-mazes.mjs', import.meta.url).pathname], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
