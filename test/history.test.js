import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateCandidate, businessDaysSince, isStale, emptyHistory, appendEntry, markFailure, latestEntry, RATE_JUMP_BOUNDS, parseJumpBounds,
} from '../src/lib/bcv.js';

const last = { date: '2026-12-19', value_date: '2026-12-21', rate: 947.4028, source: 'bcv.org.ve' };

test('validateCandidate accepts a positive, plausible rate', () => {
  assert.deepEqual(validateCandidate({ rate: 950.1, value_date: '2026-12-22' }, last), { ok: true });
  assert.deepEqual(validateCandidate({ rate: 36, value_date: '2024-01-02' }, null), { ok: true });
});

test('validateCandidate rejects non-positive, non-numeric and bad dates', () => {
  for (const rate of [0, -5, NaN, Infinity, '947']) {
    assert.equal(validateCandidate({ rate, value_date: '2026-12-22' }, last).ok, false, String(rate));
  }
  assert.equal(validateCandidate({ rate: 950, value_date: '22/12/2026' }, last).ok, false);
  assert.equal(validateCandidate({ rate: 950, value_date: '2026-02-30' }, last).ok, false);
});

test('validateCandidate rejects implausible jumps against the last value unless allowed', () => {
  const big = validateCandidate({ rate: 947.4028 * 2, value_date: '2026-12-22' }, last);
  assert.equal(big.ok, false);
  assert.match(big.reason, /plausible/);
  assert.equal(validateCandidate({ rate: 9.47, value_date: '2026-12-22' }, last).ok, false);
  assert.equal(validateCandidate({ rate: 9.47, value_date: '2026-12-22' }, last, { allowJump: true }).ok, true);
});

test('businessDaysSince counts weekdays after the value date up to today', () => {
  assert.equal(businessDaysSince('2026-12-18', '2026-12-21'), 1); // Fri -> Mon
  assert.equal(businessDaysSince('2026-12-18', '2026-12-22'), 2);
  assert.equal(businessDaysSince('2026-12-18', '2026-12-23'), 3);
  assert.equal(businessDaysSince('2026-12-21', '2026-12-19'), 0); // value date ahead of today
  assert.equal(businessDaysSince('2026-12-21', '2026-12-21'), 0);
});

test('isStale is true only when the data is older than 2 business days', () => {
  assert.equal(isStale('2026-12-18', '2026-12-22'), false);
  assert.equal(isStale('2026-12-18', '2026-12-23'), true);
  assert.equal(isStale('2026-12-21', '2026-12-19'), false);
  assert.equal(isStale(null, '2026-12-19'), true);
});

test('appendEntry adds new value dates in order and never duplicates', () => {
  let h = emptyHistory();
  let r = appendEntry(h, { ...last, fetched_at: 'x' });
  assert.equal(r.changed, true);
  h = r.history;
  r = appendEntry(h, { ...last, fetched_at: 'y' });
  assert.equal(r.changed, false);
  assert.equal(r.history.entries.length, 1);
  assert.equal(r.history.entries[0].fetched_at, 'x');
  r = appendEntry(r.history, { date: '2026-12-17', value_date: '2026-12-18', rate: 940, source: 'bcv.org.ve' });
  assert.deepEqual(r.history.entries.map((e) => e.value_date), ['2026-12-18', '2026-12-21']);
  assert.equal(latestEntry(r.history).value_date, '2026-12-21');
});

test('appendEntry replaces a corrected rate for the same value date', () => {
  const h = appendEntry(emptyHistory(), last).history;
  const r = appendEntry(h, { ...last, rate: 948 });
  assert.equal(r.changed, true);
  assert.equal(r.history.entries.length, 1);
  assert.equal(r.history.entries[0].rate, 948);
});

test('appendEntry clears the stale flag; markFailure keeps entries and marks stale once', () => {
  const h = appendEntry(emptyHistory(), last).history;
  const f1 = markFailure(h, 'both sources failed', '2026-12-22T13:00:00.000Z');
  assert.equal(f1.changed, true);
  assert.equal(f1.history.stale, true);
  assert.equal(f1.history.stale_since, '2026-12-22T13:00:00.000Z');
  assert.equal(f1.history.entries.length, 1);
  const f2 = markFailure(f1.history, 'both sources failed', '2026-12-22T17:00:00.000Z');
  assert.equal(f2.changed, false);
  assert.equal(f2.history.stale_since, '2026-12-22T13:00:00.000Z');
  const ok = appendEntry(f2.history, { ...last, value_date: '2026-12-22', rate: 950 });
  assert.equal(ok.history.stale, false);
  assert.equal(ok.history.stale_since, null);
  assert.equal(ok.history.last_error, null);
});

test('default jump bounds are 0.85-1.15 of the last stored rate', () => {
  assert.deepEqual(RATE_JUMP_BOUNDS, { min: 0.85, max: 1.15 });
  const base = { rate: 1000, value_date: '2026-12-21' };
  const v = (rate) => validateCandidate({ rate, value_date: '2026-12-22' }, base).ok;
  assert.equal(v(1149.99), true);
  assert.equal(v(1150.01), false);
  assert.equal(v(850.01), true);
  assert.equal(v(849.99), false);
});

test('jump bounds are configurable', () => {
  const base = { rate: 1000, value_date: '2026-12-21' };
  const c = { rate: 1300, value_date: '2026-12-22' };
  assert.equal(validateCandidate(c, base).ok, false);
  assert.equal(validateCandidate(c, base, { bounds: { min: 0.5, max: 1.5 } }).ok, true);
  assert.match(validateCandidate(c, base, { bounds: { min: 0.9, max: 1.2 } }).reason, /0\.9-1\.2/);
});

test('parseJumpBounds reads env values and rejects invalid ones', () => {
  assert.deepEqual(parseJumpBounds({}), { bounds: { min: 0.85, max: 1.15 }, warning: null });
  assert.deepEqual(parseJumpBounds({ RATE_JUMP_MIN: '0.8', RATE_JUMP_MAX: '1.25' }).bounds, { min: 0.8, max: 1.25 });
  for (const env of [{ RATE_JUMP_MIN: 'x' }, { RATE_JUMP_MIN: '1.1' }, { RATE_JUMP_MAX: '0.9' }, { RATE_JUMP_MIN: '0' }, { RATE_JUMP_MAX: '-2' }]) {
    const r = parseJumpBounds(env);
    assert.deepEqual(r.bounds, RATE_JUMP_BOUNDS, JSON.stringify(env));
    assert.match(r.warning, /RATE_JUMP/);
  }
});
