import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.js';
import { resolveRoutes } from '../src/lib/routes.js';

const data = JSON.parse(readFileSync(join(ROOT, 'content', 'routes.json'), 'utf8'));
const routes = resolveRoutes(data);
const step = (routeId, variantId, stepId) =>
  routes.find((r) => r.id === routeId).variants.find((v) => v.id === variantId).steps.find((s) => s.id === stepId);

const VIVIR = { label: 'Vivir de Freelance (artículo del 2026-10-28)', url: 'https://vivirdefreelance.com/', date: '2026-10-28' };
const CONTRA = 'https://client-help.contra.com/en/articles/9708244-payout-options-for-contractors';
const DEEL = 'https://www.deel.com/es/blog/stablecoin-cobrar-en-dolares-desde-venezuela/';

test('unsourced steps stay "sin confirmar" and start at 0; sourced steps carry url and date', () => {
  for (const r of routes) {
    for (const v of r.variants) {
      for (const s of v.steps) {
        if (s.source) {
          assert.match(s.source.url, /^https:\/\//, r.id + '/' + s.id);
          assert.match(s.source.date, /^\d{4}-\d{2}-\d{2}$/, r.id + '/' + s.id);
          assert.equal(s.status, 'según la fuente');
        } else {
          assert.equal(s.status, 'sin confirmar', r.id + '/' + s.id);
          assert.equal(s.percent, 0);
          assert.equal(s.fixed, 0);
        }
      }
    }
  }
});

test('sourced fee values from research 03', () => {
  assert.deepEqual(
    (({ percent, fixed, source, optional, enabled }) => ({ percent, fixed, source, optional, enabled }))(step('paypal-airtm', 'directo', 'paypal-recibir')),
    { percent: 5.4, fixed: 0.3, source: VIVIR, optional: false, enabled: true },
  );
  const fx = step('paypal-airtm', 'directo', 'paypal-fx');
  assert.deepEqual([fx.percent, fx.fixed, fx.optional, fx.enabled], [3.5, 0, true, false]);
  assert.deepEqual(fx.source, VIVIR);
  assert.deepEqual([step('paypal-airtm', 'contra', 'contra-retiro').percent, step('paypal-airtm', 'contra', 'contra-retiro').source.url], [2, CONTRA]);
  assert.deepEqual([step('paypal-airtm', 'deel', 'deel-retiro').percent, step('paypal-airtm', 'deel', 'deel-retiro').source.url], [2.5, DEEL]);
  const cap = step('payoneer', 'contra', 'contra-retiro');
  assert.deepEqual([cap.percent, cap.fixed, cap.source.url], [0, 3, CONTRA]);
  assert.match(cap.note, /tope/);
  assert.deepEqual([step('payoneer', 'deel', 'deel-retiro').percent, step('payoneer', 'deel', 'deel-retiro').source.date], [1, '2026-10-29']);
  assert.equal(step('paypal-airtm', 'contra', 'paypal-recibir-retiro').status, 'sin confirmar');
});

test('routes without origins have a single base variant', () => {
  for (const id of ['zinli', 'airtm']) {
    const r = routes.find((x) => x.id === id);
    assert.equal(r.variants.length, 1);
    assert.equal(r.variants[0].id, 'base');
    assert.equal(r.variants[0].label, null);
  }
});

test('unknown payout or source references fail loudly', () => {
  const bad = structuredClone(data);
  bad.routes[0].variants[0].steps[0] = { id: 'x', label: 'x', payout: 'nope' };
  assert.throws(() => resolveRoutes(bad), /nope/);
  const bad2 = structuredClone(data);
  bad2.routes[0].steps[0].source = 'missing-source';
  assert.throws(() => resolveRoutes(bad2), /missing-source/);
});
