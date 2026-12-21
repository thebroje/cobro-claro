import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, FIXTURES, tempDir } from './helpers.js';
import { build } from '../src/build.js';
import { stubDocument } from './dom-stub.js';

let counter = 0;

async function loadApp(t, { search = '', page = 'calculadora-cobro/index.html', historyPath = join(FIXTURES, 'history-fresh.json'), now = new Date('2026-12-21T16:00:00Z') } = {}) {
  const out = join(tempDir(t), 'dist');
  build({ root: ROOT, outDir: out, baseUrl: 'https://example.com/', historyPath, referralsPath: join(FIXTURES, 'referrals-empty.json'), now });
  const doc = stubDocument(readFileSync(join(out, page), 'utf8'));
  globalThis.document = doc;
  globalThis.location = { search };
  t.after(() => { delete globalThis.document; delete globalThis.location; });
  counter += 1;
  await import(pathToFileURL(join(out, 'assets', 'app.js')).href + '?n=' + counter);
  const $ = (id) => doc.getElementById(id);
  const type = (id, value) => { $(id).value = value; $('calc-form').dispatch('input', $(id)); };
  const net = () => ($('resultado').innerText.match(/Neto en dólares [\d.,]+ USD/) || [''])[0];
  return { doc, $, type, net };
}

test('renders the steps of the default route with source links and the optional step unchecked', async (t) => {
  const { $ } = await loadApp(t);
  assert.equal($('ruta').value, 'paypal-airtm');
  assert.equal($('variante').value, 'directo');
  assert.equal($('variante-campo').hidden, false);
  const steps = $('pasos').children;
  assert.equal(steps.length, 6);
  assert.match(steps[0].innerText, /^1\. Comisión de PayPal al recibir el pago fuente: Vivir de Freelance/);
  assert.equal($('paso-0-pct').value, '5,4');
  assert.equal($('paso-0-fijo').value, '0,3');
  assert.equal($('paso-1-activo').checked, false);
  assert.match(steps[2].innerText, /sin confirmar/);
});

test('empty rate shows the prompt instead of a result', async (t) => {
  const { $ } = await loadApp(t);
  assert.equal($('resultado').innerText, 'Escribe la tasa que te ofrecen para ver el resultado.');
  assert.equal($('tasa-eco').textContent, '');
});

test('optional step toggle: off shows "no aplica", on applies 3,5 %', async (t) => {
  const { $, type, net } = await loadApp(t);
  type('tasa-usuario', '1000');
  assert.equal(net(), 'Neto en dólares 92,20 USD');
  assert.match($('resultado').innerText, /no aplica/);
  $('paso-1-activo').checked = true;
  $('calc-form').dispatch('change', $('paso-1-activo'));
  assert.equal(net(), 'Neto en dólares 88,94 USD');
  assert.match($('resultado').innerText, /Diferencia contra la tasa BCV -58,00 Bs por USD \(-6,12 %\)/);
});

test('?ruta= preselects the route and variant switching changes the plan fee', async (t) => {
  const { $, type, net } = await loadApp(t, { search: '?ruta=contra-binance' });
  assert.equal($('ruta').value, 'contra-binance');
  assert.equal($('variante').value, 'contra-gratis');
  assert.equal($('variante-label').textContent, 'Origen y plan');
  type('monto', '500');
  type('tasa-usuario', '1000');
  assert.equal(net(), 'Neto en dólares 490,00 USD');
  $('variante').value = 'contra-pro';
  $('variante').dispatch('change');
  assert.equal(net(), 'Neto en dólares 495,00 USD');
  assert.match($('pasos').children[0].innerText, /plan Pro/);
  $('ruta').value = 'zinli';
  $('ruta').dispatch('change');
  assert.equal($('variante-campo').hidden, false);
  assert.equal($('variante').value, 'zinli-a-zinli');
  assert.equal(net(), 'Neto en dólares 481,25 USD');
  $('ruta').value = 'airtm';
  $('ruta').dispatch('change');
  assert.equal($('variante-campo').hidden, true);
  assert.equal(net(), 'Neto en dólares 495,00 USD');
});

test('a step with a source minimum shows an editable minimum field and applies it', async (t) => {
  const { $, type, net } = await loadApp(t, { search: '?ruta=zinli' });
  $('variante').value = 'tarjeta';
  $('variante').dispatch('change');
  assert.equal($('paso-0-min'), null, 'no minimum field for the top-up step');
  assert.equal($('paso-1-min').value, '2');
  assert.equal($('paso-1-pct').value, '2,5');
  type('monto', '50');
  type('tasa-usuario', '1000');
  assert.equal(net(), 'Neto en dólares 46,12 USD');
  type('paso-1-min', '0');
  assert.equal(net(), 'Neto en dólares 46,92 USD');
  $('paso-0-activo').checked = false;
  $('calc-form').dispatch('change', $('paso-0-activo'));
  assert.equal(net(), 'Neto en dólares 48,75 USD');
});

test('an unknown ?ruta= keeps the default route', async (t) => {
  const { $ } = await loadApp(t, { search: '?ruta=nope' });
  assert.equal($('ruta').value, 'paypal-airtm');
});

test('the interpreted rate is echoed next to the input', async (t) => {
  const { $, type } = await loadApp(t);
  type('tasa-usuario', '1.050');
  assert.equal($('tasa-eco').textContent, 'Se interpreta como 1.050,00 Bs por USD');
  assert.match($('resultado').innerText, /a 1\.050,00 Bs por USD/);
  type('tasa-usuario', '947,40');
  assert.equal($('tasa-eco').textContent, 'Se interpreta como 947,40 Bs por USD');
  type('tasa-usuario', 'abc');
  assert.match($('tasa-eco').textContent, /^No se entiende/);
});

test('the stale banner hidden at build time is revealed in the browser once the value is old', async (t) => {
  const historyPath = join(tempDir(t), 'old.json');
  writeFileSync(historyPath, JSON.stringify({ stale: false, stale_since: null, last_error: null, entries: [{ date: '2026-12-01', value_date: '2026-12-01', rate: 900, source: 'bcv.org.ve', fetched_at: '2026-12-01T20:00:00.000Z' }] }));
  const { $ } = await loadApp(t, { page: 'index.html', historyPath, now: new Date('2026-12-01T21:00:00Z') });
  assert.equal($('stale-banner').hidden, false);
});
