import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, FIXTURES } from './helpers.js';
import { PLATFORMS, validateReferrals, renderReferrals } from '../src/lib/referrals.js';

const empty = { binance: '', okx: '', bybit: '', bitget: '', airtm: '', contra: '' };

test('the shipped config is schema-valid: all six keys, values empty or https URLs', () => {
  const cfg = JSON.parse(readFileSync(join(ROOT, 'config', 'referrals.json'), 'utf8'));
  assert.deepEqual(Object.keys(cfg).sort(), PLATFORMS.map((p) => p.key).sort());
  for (const [key, value] of Object.entries(cfg)) {
    assert.equal(typeof value, 'string', key);
    if (value) assert.equal(new URL(value).protocol, 'https:', key);
  }
  assert.doesNotThrow(() => validateReferrals(cfg));
});

test('fixture configs: the set fixture renders exactly its two links, the empty one renders nothing', () => {
  const set = JSON.parse(readFileSync(join(FIXTURES, 'referrals-set.json'), 'utf8'));
  const html = renderReferrals(validateReferrals(set));
  assert.equal((html.match(/<li/g) || []).length, 2);
  assert.match(html, /href="https:\/\/www\.binance\.example\/register\?ref=TESTBIN" rel="sponsored noopener"/);
  assert.match(html, /href="https:\/\/www\.bybit\.example\/invite\?ref=TESTBYB" rel="sponsored noopener"/);
  const empty = JSON.parse(readFileSync(join(FIXTURES, 'referrals-empty.json'), 'utf8'));
  assert.equal(renderReferrals(validateReferrals(empty)), '');
});

test('several links each keep rel and their own disclosure, with no reward amounts', () => {
  const html = renderReferrals(validateReferrals({ ...empty, binance: 'https://a.example/r?ref=1', bybit: 'https://b.example/i?ref=2' }));
  const items = html.match(/<li[\s\S]*?<\/li>/g);
  assert.equal(items.length, 2);
  for (const li of items) {
    assert.match(li, /rel="sponsored noopener"/);
    assert.match(li, /Enlace de referido/);
  }
  const text = html.replace(/<[^>]*>/g, ' ');
  assert.doesNotMatch(text, /\d/);
});

test('no link renders when every value is empty', () => {
  assert.equal(renderReferrals(validateReferrals(empty)), '');
});

test('a set value renders as a sponsored link next to a disclosure line', () => {
  const html = renderReferrals(validateReferrals({ ...empty, binance: 'https://example.com/ref?code=ABC&x=1' }));
  const items = html.match(/<li[\s\S]*?<\/li>/g);
  assert.equal(items.length, 1);
  const li = items[0];
  assert.match(li, /<a [^>]*href="https:\/\/example\.com\/ref\?code=ABC&amp;x=1"/);
  assert.match(li, /rel="sponsored noopener"/);
  assert.match(li, />Binance</);
  assert.match(li, /Enlace de referido/);
  assert.doesNotMatch(html, /OKX|Bybit|Bitget|Airtm|Contra/);
});

test('invalid referral values are rejected', () => {
  assert.throws(() => validateReferrals({ ...empty, okx: 'http://insecure.example' }), /okx/);
  assert.throws(() => validateReferrals({ ...empty, okx: 'javascript:alert(1)' }), /okx/);
  assert.throws(() => validateReferrals({ ...empty, unknown: 'https://x.example' }), /unknown/);
});
