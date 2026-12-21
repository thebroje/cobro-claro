// T18: guide 1 uses the research 05 values, links the Zinli/Airtm guides, keeps its worked
// example equal to the calculator defaults; the Airtm promotion notes state their end dates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, FIXTURES, tempDir } from './helpers.js';
import { build } from '../src/build.js';
import { computeCashout, parseDecimal } from '../src/lib/calc.js';
import { resolveRoutes } from '../src/lib/routes.js';
import { formatNumber } from '../src/lib/html.js';

const BASE = 'https://thebroje.github.io/cobro-claro/';
const GUIDE = 'guias/como-cobrar-en-dolares-desde-venezuela/';
const data = JSON.parse(readFileSync(join(ROOT, 'content', 'routes.json'), 'utf8'));
const guides = JSON.parse(readFileSync(join(ROOT, 'content', 'guides.json'), 'utf8'));
const src = (key) => data.sources[key];

function doBuild(t) {
  const outDir = join(tempDir(t), 'dist');
  build({
    root: ROOT, outDir, baseUrl: BASE,
    historyPath: join(FIXTURES, 'history-fresh.json'),
    referralsPath: join(FIXTURES, 'referrals-set.json'),
    now: new Date('2026-12-21T16:00:00Z'),
  });
  return (p) => readFileSync(join(outDir, p), 'utf8');
}

const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/−/g, '-');
/** From an opening heading to the next h2/h3 (or the end of the article). */
function section(html, heading) {
  const start = html.indexOf(heading);
  assert.ok(start >= 0, 'missing heading ' + heading);
  const rest = html.slice(start + heading.length);
  const end = rest.search(/<h[23][ >]/);
  return heading + (end >= 0 ? rest.slice(0, end) : rest);
}
const sentences = (html) => text(html).split(/(?<=[.:;])\s+/);
const unconfirmed = (html) => sentences(html).filter((s) => /sin confirmar/.test(s));
const link = (path) => `href="/cobro-claro/${path}"`;

test('guide 1 keeps its dates: dateModified 2026-12-21 in guides.json and the Article JSON-LD', (t) => {
  const g = guides.find((x) => x.slug === 'como-cobrar-en-dolares-desde-venezuela');
  assert.equal(g.dateModified, '2026-12-21');
  assert.equal(g.title, 'Cómo cobrar en dólares desde Venezuela siendo freelancer (2026)');
  const html = doBuild(t)(GUIDE + 'index.html');
  const art = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])).find((x) => x['@type'] === 'Article');
  assert.equal(art.dateModified, '2026-12-21');
});

test('PayPal → Airtm: Cuenta Virtual USA fee and cashier margin are sourced, no longer "sin confirmar"; links the Airtm guide', (t) => {
  const html = doBuild(t)(GUIDE + 'index.html');
  const s = section(html, '<h3>PayPal → Airtm</h3>');
  const body = text(s);
  assert.ok(body.includes('0,70 USDC + 0,50 %'), body);
  assert.ok(s.includes(`href="${src('airtm-cv-ve').url}"`), 'cites 47001265604');
  assert.match(body, /de 1 a 5 %|de 1 % a 5 %/);
  assert.ok(s.includes(`href="${src('airtm-como-funciona').url}"`), 'cites como-funciona');
  assert.ok(body.includes('de 1 a 5 días hábiles'));
  assert.ok(s.includes(link('guias/airtm-venezuela/')), 'links the Airtm guide');
  for (const line of unconfirmed(s)) {
    assert.doesNotMatch(line, /pasar el saldo a Airtm|retirar a bolívares|cajero|0,70|al recibir el ACH/, line);
  }
  assert.doesNotMatch(body, /Las comisiones al pasar el saldo a Airtm y al retirar a bolívares siguen sin confirmar/);
});

test('PayPal → Airtm in guide 1: the ended invitation promo and the running cashback are named with "terminó" / "vigente hasta"', (t) => {
  const s = section(doBuild(t)(GUIDE + 'index.html'), '<h3>PayPal → Airtm</h3>');
  const lines = sentences(s);
  const ended = lines.find((l) => /por invitación/.test(l));
  assert.ok(ended && /terminó el 23 de octubre de 2026/.test(ended) && !/vigente/.test(ended), ended);
  const running = lines.find((l) => /reembolso de comisiones/.test(l));
  assert.ok(running && /vigente hasta el 31 de diciembre de 2026/.test(running) && !/terminó/.test(running), running);
  assert.match(text(s), /Las promociones cambian.*app/);
  assert.ok(s.includes(`href="${src('airtm-cv-promo').url}"`), 'cites the cashback article');
});

test('Zinli: fees and limits come from the Zinli FAQ, only FX stays "sin confirmar"; links the Zinli guide', (t) => {
  const html = doBuild(t)(GUIDE + 'index.html');
  const s = section(html, '<h3>Zinli</h3>');
  const body = text(s);
  for (const f of ['3,75 %', '4 %', '1,50 USD', '5 %', '2,5 %', 'mínimo de 2 USD', '0,99 USD al mes', '500 USD al mes', '1.000 USD al mes']) {
    assert.ok(body.includes(f), 'zinli states ' + f);
  }
  assert.ok(s.includes(`href="${src('zinli-faq').url}"`));
  assert.ok(s.includes(link('guias/zinli-venezuela/')), 'links the Zinli guide');
  assert.doesNotMatch(body, /No encontramos en nuestras fuentes sus comisiones ni sus límites/);
  for (const line of unconfirmed(s)) {
    assert.doesNotMatch(line, /sus comisiones|límite|recarga|cajero|tarjeta|Mercantil/, line);
  }
});

test('Airtm directo: cashier margin and Venezuela limits are sourced; only the receive and service fees stay "sin confirmar"; links the Airtm guide', (t) => {
  const html = doBuild(t)(GUIDE + 'index.html');
  const s = section(html, '<h3>Airtm directo</h3>');
  const body = text(s);
  assert.match(body, /de 1 a 5 %|de 1 % a 5 %/);
  assert.ok(s.includes(`href="${src('airtm-como-funciona').url}"`));
  for (const f of ['2.000 USD por semana', '4.000 USD por mes', '1.000 USD por semana', '3.000 USD por mes', '300 USD por operación']) {
    assert.ok(body.includes(f), 'airtm states ' + f);
  }
  assert.ok(s.includes(`href="${src('airtm-limites-ve').url}"`));
  assert.ok(s.includes(link('guias/airtm-venezuela/')), 'links the Airtm guide');
  assert.doesNotMatch(body, /comisiones de Airtm al recibir y al retirar \(sin confirmar/);
  for (const line of unconfirmed(s)) assert.doesNotMatch(line, /al retirar|cajero|límite/, line);
});

test('guide 1 lists every newly cited source with the routes.json label', (t) => {
  const html = doBuild(t)(GUIDE + 'index.html');
  const sources = section(html, '<h2>Fuentes</h2>');
  for (const key of ['airtm-cv-ve', 'airtm-cv-acceso', 'airtm-como-funciona', 'airtm-limites-ve', 'airtm-cv-promo', 'zinli-faq']) {
    const s = src(key);
    assert.ok(sources.includes(`<a href="${s.url}" rel="noopener">${s.label}</a>`), key);
  }
});

test('the 100 USD worked example equals computeCashout with the calculator defaults', (t) => {
  const read = doBuild(t);
  const calc = read('calculadora-cobro/index.html');
  assert.match(calc, /id="monto"[^>]*value="100"/, 'calculator default amount');
  const [route] = resolveRoutes(data); // the calculator opens on the first route and its first variant
  const [variant] = route.variants;
  assert.deepEqual([route.id, variant.id], ['paypal-airtm', 'directo']);
  const inputs = variant.steps.map((s) => ({ label: s.label, percent: s.percent, fixed: s.fixed, enabled: s.enabled, ...(s.min !== undefined ? { min: s.min } : {}) }));

  const html = read(GUIDE + 'index.html');
  const ex = text(section(html, '<h2>Cómo calcular cuánto te llega</h2>'));
  assert.ok(ex.includes('100 USD'));
  assert.ok(ex.includes('PayPal → Airtm'));
  const rate = parseDecimal(ex.match(/tasa inventada de ([\d.,]+) Bs por USD/)[1]);
  const bcv = parseDecimal(ex.match(/tasa BCV de ([\d.,]+) Bs/)[1]);
  assert.equal(rate, 1000);
  const r = computeCashout({ amountUsd: 100, steps: inputs, userRate: rate, bcvRate: bcv });
  assert.ok(r.ok);

  const usd = (n) => formatNumber(n) + ' USD';
  let pos = 0;
  for (const s of r.steps.filter((x) => x.fee > 0)) {
    for (const needle of [usd(s.fee), usd(s.net)]) {
      const at = ex.indexOf(needle, pos);
      assert.ok(at >= 0, `example shows ${needle} after position ${pos} (step ${s.label})`);
      pos = at + needle.length;
    }
  }
  for (const needle of [formatNumber(r.bolivares) + ' Bs', formatNumber(r.effectiveRate) + ' Bs', formatNumber(r.diffRate) + ' Bs por dólar', `(${formatNumber(r.diffPercent)} %)`]) {
    const at = ex.indexOf(needle, pos);
    assert.ok(at >= 0, `example shows ${needle} after position ${pos}`);
    pos = at + needle.length;
  }
  // Zero-fee steps are explained: the FX step is off by default and the unconfirmed ones count 0.
  assert.ok(r.steps.some((s) => s.skipped));
  assert.match(ex, /conversión de moneda/i);
  assert.match(ex, /sin confirmar/);
  // The FX-on figure quoted next to the example matches the calculator too.
  const fxOn = computeCashout({ amountUsd: 100, steps: inputs.map((s) => ({ ...s, enabled: true })), userRate: rate });
  assert.ok(ex.includes(usd(fxOn.netUsd)), 'FX-on net ' + usd(fxOn.netUsd));
});

test('guide 1 still publishes no rate other than BCV and makes no buy/sell call (L18)', (t) => {
  const html = doBuild(t)(GUIDE + 'index.html');
  const body = text(html.replace(/<script[\s\S]*?<\/script>/g, ' '));
  assert.doesNotMatch(html, /paralel/i);
  assert.doesNotMatch(body, /tasa\s+(p2p|c2c|paralela|del mercado|binance|airtm|zinli|del cajero)/i);
  assert.doesNotMatch(body, /\b(compra|vende|invierte|especula)\s+(ya|ahora|hoy)\b/i);
  assert.match(body, /No es asesoría financiera/);
});

test('/comparar/: the two Airtm promotions on PayPal → Airtm are named, dated and flagged as changing', (t) => {
  const cmp = doBuild(t)('comparar/index.html');
  const sec = cmp.match(/<section class="ruta" id="ruta-paypal-airtm"[\s\S]*?<\/section>/)[0];
  const items = [...sec.match(/<ul class="notas">([\s\S]*?)<\/ul>/)[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1]);
  const ended = items.find((i) => /Cuenta Virtual USA” por invitación/.test(i));
  assert.ok(ended, 'invitation promo note');
  assert.match(ended, /terminó el 23 de octubre de 2026/);
  assert.doesNotMatch(ended, /vigente/);
  assert.match(ended, /href="https:\/\/help\.airtm\.com\/"/);
  const running = items.find((i) => /reembolso de comisiones de la Cuenta Virtual USA/.test(i));
  assert.ok(running, 'cashback promo note');
  assert.match(running, /vigente hasta el 31 de diciembre de 2026/);
  assert.match(running, /22 de julio de 2026/);
  assert.doesNotMatch(running, /terminó/);
  assert.ok(running.includes(`href="${src('airtm-cv-promo').url}"`));
  for (const i of [ended, running]) assert.match(i, /Las promociones cambian: .*app de Airtm/);
});
