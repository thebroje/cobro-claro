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
          assert.ok(s.source.label, r.id + '/' + s.id + ' label');
          // A source without a published date carries null and renders "sin fecha publicada".
          assert.ok(s.source.date === null || /^\d{4}-\d{2}-\d{2}$/.test(s.source.date), r.id + '/' + s.id + ' date');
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

const ZINLI_FAQ = 'https://www.zinli.com/preguntas-frecuentes';
const AIRTM_HOW = 'https://www.airtm.com/es/como-funciona-airtm/';
const AIRTM_CV = 'https://help.airtm.com/es-LA/support/solutions/articles/47001265604';

test('Zinli steps from research 05: card top-up 3,75 % (optional, on), then the exit chosen as variant', () => {
  const r = routes.find((x) => x.id === 'zinli');
  assert.deepEqual(r.variants.map((v) => v.id), ['zinli-a-zinli', 'mercantil', 'cajero', 'tarjeta']);
  for (const v of r.variants) {
    const top = v.steps[0];
    assert.deepEqual([top.id, top.percent, top.fixed, top.optional, top.enabled, top.source.url], ['zinli-recarga', 3.75, 0, true, true, ZINLI_FAQ]);
    assert.equal(v.steps.length, 2);
  }
  const exit = (id) => step('zinli', id, r.variants.find((v) => v.id === id).steps[1].id);
  assert.deepEqual([exit('zinli-a-zinli').percent, exit('zinli-a-zinli').fixed, exit('zinli-a-zinli').source.url], [0, 0, ZINLI_FAQ]);
  assert.deepEqual([exit('mercantil').percent, exit('mercantil').min, exit('mercantil').source.url], [4, undefined, ZINLI_FAQ]);
  assert.deepEqual([exit('cajero').percent, exit('cajero').min, exit('cajero').source.url], [5, 1.5, ZINLI_FAQ]);
  assert.match(exit('cajero').note, /1,50 USD/);
  assert.deepEqual([exit('tarjeta').percent, exit('tarjeta').min, exit('tarjeta').source.url], [2.5, 2, ZINLI_FAQ]);
  assert.match(exit('tarjeta').note, /mínimo/);
  assert.equal(step('zinli', 'mercantil', 'zinli-recarga').source.date, null);
});

test('Airtm steps from research 05: Cuenta Virtual USA 0,50 % + 0,70 on PayPal -> Airtm, cashier margin 1 % as a range', () => {
  for (const v of ['directo', 'contra', 'deel']) {
    const cv = step('paypal-airtm', v, 'airtm-cv-usa');
    assert.deepEqual([cv.percent, cv.fixed, cv.source.url], [0.5, 0.7, AIRTM_CV], v);
    assert.equal(step('paypal-airtm', v, 'paypal-retiro-cv').status, 'sin confirmar');
    assert.equal(step('paypal-airtm', v, 'airtm-servicio').status, 'sin confirmar');
  }
  for (const [routeId, variantId] of [['paypal-airtm', 'directo'], ['airtm', 'base']]) {
    const m = step(routeId, variantId, 'airtm-cajero');
    assert.deepEqual([m.percent, m.fixed, m.source.url], [1, 0, AIRTM_HOW], routeId);
    assert.match(m.label, /1 a 5 %/);
    assert.match(m.note, /1 a 5 %/);
  }
  assert.equal(step('airtm', 'base', 'airtm-recibir').status, 'sin confirmar');
  assert.deepEqual(routes.find((r) => r.id === 'paypal-airtm').variants[0].steps.map((s) => s.id),
    ['paypal-recibir', 'paypal-fx', 'paypal-retiro-cv', 'airtm-cv-usa', 'airtm-cajero', 'airtm-servicio']);
});

test('routes without origins have a single base variant', () => {
  for (const id of ['airtm']) {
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
