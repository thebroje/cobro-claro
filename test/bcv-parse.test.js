import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers.js';
import { parseNumberEs, parseBcvHtml, parseDolarApi, caracasDate } from '../src/lib/bcv.js';

test('parseNumberEs reads Spanish-formatted numbers', () => {
  assert.equal(parseNumberEs('947,40280000'), 947.4028);
  assert.equal(parseNumberEs(' 1.011,44722928 '), 1011.44722928);
  assert.equal(parseNumberEs('36,5'), 36.5);
  assert.ok(Number.isNaN(parseNumberEs('abc')));
  assert.ok(Number.isNaN(parseNumberEs('')));
});

test('parseBcvHtml takes the USD block (not EUR/CNY) and the value date from the home page', () => {
  const out = parseBcvHtml(fixture('bcv-home.html'));
  assert.deepEqual(out, { rate: 947.4028, value_date: '2026-12-21' });
});

test('parseBcvHtml throws when the USD block is missing', () => {
  assert.throws(() => parseBcvHtml('<html><body><div id="euro"><strong>1,0</strong></div></body></html>'), /USD/);
});

test('parseBcvHtml throws when the value date is missing', () => {
  const html = '<div id="dolar"><strong class="strong-tb">947,40</strong></div>';
  assert.throws(() => parseBcvHtml(html), /fecha valor/i);
});

test('parseDolarApi reads promedio and the date in Caracas time', () => {
  const out = parseDolarApi(fixture('dolarapi-oficial.json'));
  assert.deepEqual(out, { rate: 947.4028, value_date: '2026-12-21' });
});

test('parseDolarApi accepts an object and rejects missing or non-positive values', () => {
  assert.deepEqual(parseDolarApi({ promedio: 36.1, fechaActualizacion: '2026-03-02T00:00:00-04:00' }), { rate: 36.1, value_date: '2026-03-02' });
  assert.throws(() => parseDolarApi({ promedio: null, fechaActualizacion: '2026-03-02T00:00:00-04:00' }), /promedio/);
  assert.throws(() => parseDolarApi('not json'), /JSON/);
  assert.throws(() => parseDolarApi({ promedio: 10, fechaActualizacion: 'nope' }), /fecha/i);
});

test('caracasDate converts an instant to the Venezuelan calendar date (UTC-4)', () => {
  assert.equal(caracasDate(new Date('2026-12-22T03:59:00Z')), '2026-12-21');
  assert.equal(caracasDate(new Date('2026-12-22T04:00:00Z')), '2026-12-22');
});
