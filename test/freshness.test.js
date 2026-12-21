import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, FIXTURES, tempDir } from './helpers.js';

const runCheck = (env) => spawnSync(process.execPath, [join(ROOT, 'scripts', 'check-freshness.js')], { env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });

test('fresh data: exit 0', () => {
  const r = runCheck({ HISTORY_PATH: join(FIXTURES, 'history-fresh.json'), NOW: '2026-12-22T15:00:00Z' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /fresh/);
  assert.doesNotMatch(r.stdout, /::warning/);
});

test('2 business days old is still fresh; 3 is stale: warning annotation and exit 1', () => {
  const two = runCheck({ HISTORY_PATH: join(FIXTURES, 'history-fresh.json'), NOW: '2026-12-23T15:00:00Z' });
  assert.equal(two.status, 0, two.stdout);
  const three = runCheck({ HISTORY_PATH: join(FIXTURES, 'history-fresh.json'), NOW: '2026-12-24T15:00:00Z' });
  assert.equal(three.status, 1, three.stdout);
  assert.match(three.stdout, /^::warning title=BCV data stale::.*2026-12-21/m);
});

test('no history or empty history: exit 1 with a warning', (t) => {
  const missing = runCheck({ HISTORY_PATH: join(tempDir(t), 'none.json'), NOW: '2026-12-22T15:00:00Z' });
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /::warning/);
  const p = join(tempDir(t), 'empty.json');
  writeFileSync(p, JSON.stringify({ stale: false, stale_since: null, last_error: null, entries: [] }));
  const empty = runCheck({ HISTORY_PATH: p, NOW: '2026-12-22T15:00:00Z' });
  assert.equal(empty.status, 1);
});
