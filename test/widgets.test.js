import test from 'node:test';
import assert from 'node:assert/strict';
import { comparison, payoutsTable } from '../src/lib/widgets.js';

const route = (extra = {}) => ({
  id: 'r1', name: 'Ruta', summary: 'Resumen', rateLabel: 'Tasa', steps: [],
  facts: { fees: { value: 'sin confirmar' }, limits: { value: 'sin confirmar' }, payout: { value: 'sin confirmar' }, venezuela: { value: 'sin confirmar' } },
  ...extra,
});

test('a route without notes builds', () => {
  const html = comparison({ data: { sources: {}, routes: [route()] }, verified: '2026-12-21', base: '/' });
  assert.match(html, /<h2 id="h-r1">Ruta<\/h2>/);
  assert.doesNotMatch(html, /class="notas"/);
});

test('a note without a source renders "sin confirmar" instead of crashing', () => {
  const html = comparison({ data: { sources: {}, routes: [route({ notes: [{ text: 'Dato sin fuente.' }] })] }, verified: '2026-12-21', base: '/' });
  assert.match(html, /<li>Dato sin fuente\. <span class="sin-confirmar">\(fuente: sin confirmar\)<\/span><\/li>/);
  assert.doesNotMatch(html, /class="fuente"/);
});

test('a payout platform without a source renders "sin confirmar"', () => {
  const html = payoutsTable({ data: { sources: {}, payouts: [{ platform: 'X', items: [{ id: 'x1', label: 'Retiro', percent: 1, fixed: 0, display: '1 %' }] }] }, verified: '2026-12-21' });
  assert.match(html, /<h3>X<\/h3>/);
  assert.match(html, /<span class="sin-confirmar">Fuente: sin confirmar<\/span>/);
  assert.doesNotMatch(html, /class="fuente"/);
});
