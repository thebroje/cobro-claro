import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tempDir } from './helpers.js';
import { run } from '../src/lib/pipeline.js';

const NOW = new Date('2026-12-21T16:30:00Z');
const ok = (name, rate, value_date = '2026-12-21') => ({ name, load: async () => ({ rate, value_date }) });
const failing = (name, msg = 'boom') => ({ name, load: async () => { throw new Error(msg); } });
const quiet = () => {};

function seed(dir, entries, extra = {}) {
  const p = join(dir, 'bcv-history.json');
  writeFileSync(p, JSON.stringify({ stale: false, stale_since: null, last_error: null, entries, ...extra }, null, 2) + '\n');
  return p;
}
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));

test('primary source ok: exit 0, entry appended with date, value_date, rate, source', async (t) => {
  const p = join(tempDir(t), 'bcv-history.json');
  const code = await run({ historyPath: p, sources: [ok('bcv.org.ve', 947.4028), failing('ve.dolarapi.com')], now: NOW, log: quiet });
  assert.equal(code, 0);
  const h = read(p);
  assert.equal(h.stale, false);
  assert.equal(h.entries.length, 1);
  assert.deepEqual(
    { date: h.entries[0].date, value_date: h.entries[0].value_date, rate: h.entries[0].rate, source: h.entries[0].source },
    { date: '2026-12-21', value_date: '2026-12-21', rate: 947.4028, source: 'bcv.org.ve' },
  );
  assert.equal(h.entries[0].fetched_at, NOW.toISOString());
});

test('primary fails: falls back to the second source', async (t) => {
  const p = join(tempDir(t), 'bcv-history.json');
  const code = await run({ historyPath: p, sources: [failing('bcv.org.ve'), ok('ve.dolarapi.com', 947.4028)], now: NOW, log: quiet });
  assert.equal(code, 0);
  assert.equal(read(p).entries[0].source, 've.dolarapi.com');
});

test('implausible primary value is rejected and the fallback is used', async (t) => {
  const dir = tempDir(t);
  const p = seed(dir, [{ date: '2026-12-18', value_date: '2026-12-18', rate: 940, source: 'bcv.org.ve' }]);
  const code = await run({ historyPath: p, sources: [ok('bcv.org.ve', 94000), ok('ve.dolarapi.com', 947.4028)], now: NOW, log: quiet });
  assert.equal(code, 0);
  const h = read(p);
  assert.equal(h.entries.length, 2);
  assert.equal(h.entries[1].source, 've.dolarapi.com');
  assert.equal(h.entries[1].rate, 947.4028);
});

test('all sources fail with history: exit 0, last good value kept and marked stale', async (t) => {
  const dir = tempDir(t);
  const entries = [{ date: '2026-12-18', value_date: '2026-12-18', rate: 940, source: 'bcv.org.ve' }];
  const p = seed(dir, entries);
  const code = await run({ historyPath: p, sources: [failing('bcv.org.ve'), failing('ve.dolarapi.com')], now: NOW, log: quiet });
  assert.equal(code, 0);
  const h = read(p);
  assert.equal(h.stale, true);
  assert.deepEqual(h.entries, entries);
  assert.match(h.last_error, /bcv\.org\.ve/);
});

test('all sources fail with no history: exit 2 and no file is created', async (t) => {
  const p = join(tempDir(t), 'bcv-history.json');
  const code = await run({ historyPath: p, sources: [failing('bcv.org.ve'), failing('ve.dolarapi.com')], now: NOW, log: quiet });
  assert.equal(code, 2);
  assert.equal(existsSync(p), false);
});

test('running twice with the same value does not duplicate or rewrite the file', async (t) => {
  const p = join(tempDir(t), 'bcv-history.json');
  const sources = [ok('bcv.org.ve', 947.4028)];
  await run({ historyPath: p, sources, now: NOW, log: quiet });
  const first = readFileSync(p, 'utf8');
  const code = await run({ historyPath: p, sources, now: new Date('2026-12-21T20:30:00Z'), log: quiet });
  assert.equal(code, 0);
  assert.equal(readFileSync(p, 'utf8'), first);
  assert.equal(read(p).entries.length, 1);
});

test('every source rejected: a ::warning:: annotation when annotate is on, exit contract unchanged', async (t) => {
  const dir = tempDir(t);
  const p1 = seed(dir, [{ date: '2026-12-18', value_date: '2026-12-18', rate: 940, source: 'bcv.org.ve' }]);
  const logs = [];
  const code = await run({ historyPath: p1, sources: [ok('bcv.org.ve', 2000), failing('ve.dolarapi.com')], now: NOW, log: (l) => logs.push(l), annotate: true });
  assert.equal(code, 0);
  assert.ok(logs.some((l) => /^::warning title=BCV rate::/.test(l) && /plausible/.test(l)), logs.join('\n'));
  const quietLogs = [];
  await run({ historyPath: p1, sources: [failing('bcv.org.ve')], now: NOW, log: (l) => quietLogs.push(l) });
  assert.ok(!quietLogs.some((l) => l.startsWith('::')));
});

test('custom bounds are honored by run()', async (t) => {
  const dir = tempDir(t);
  const p1 = seed(dir, [{ date: '2026-12-18', value_date: '2026-12-18', rate: 940, source: 'bcv.org.ve' }]);
  const code = await run({ historyPath: p1, sources: [ok('bcv.org.ve', 1300)], now: NOW, log: quiet, bounds: { min: 0.5, max: 1.5 } });
  assert.equal(code, 0);
  assert.equal(read(p1).entries.at(-1).rate, 1300);
});
