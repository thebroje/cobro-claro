// T21: guides 5-6 (PayPal, Payoneer in Venezuela), research 07: build, sources, BCV-only rule,
// FAQPage, sitemap, links, and the routes.json values sourced from the official pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, FIXTURES, tempDir } from './helpers.js';
import { build } from '../src/build.js';
import { computeCashout } from '../src/lib/calc.js';
import { resolveRoutes } from '../src/lib/routes.js';

const BASE = 'https://thebroje.github.io/cobro-claro/';
const PAYPAL = 'guias/paypal-venezuela/';
const PAYONEER = 'guias/payoneer-venezuela/';
const P1 = 'https://www.paypal.com/ve/business/paypal-business-fees';
const P2 = 'https://www.paypal.com/ve/digital-wallet/paypal-consumer-fees';
const Y1 = 'https://www.payoneer.com/pricing/';
const Y2 = 'https://payoneer.custhelp.com/app/answers/detail/a_id/43738/~/annual-account-fee';
const Y7 = 'https://pages.payoneer.com/es/partner/airtm/';

const NEW = {
  [PAYPAL]: {
    title: 'PayPal en Venezuela: comisiones, límites y cómo sacar tu saldo (2026)',
    sources: [
      P1, P2,
      'https://www.paypal.com/ve/legalhub/paypal/useragreement-full',
      'https://www.paypal.com/ve/legalhub/acceptableuse-full',
      'https://www.paypal.com/ve/legalhub/paypal/seller-protection',
      'https://developer.paypal.com/payouts/supported-features',
      'https://help.airtm.com/es-LA/support/solutions/articles/47001285269-c%C3%B3mo-retirar-saldo-de-paypal-a-airtm',
      'https://help.airtm.com/es-LA/support/solutions/articles/47001265604-c%C3%B3mo-recibir-fondos-en-tu-cuenta-virtual-usa',
    ],
    facts: ['5,40 %', '0,30 USD', '4,90 %', '4,70 %', '4,40 %', '3,5 %', '4,5 %', '8,00 USD', '180 días', 'Centro de resoluciones', 'Cuenta Virtual USA', '0,70 USDC + 0,50 %'],
  },
  [PAYONEER]: {
    title: 'Payoneer en Venezuela: requisitos, comisiones y cómo retirar (2026)',
    sources: [
      Y1, Y2, Y7,
      'https://payoneer.custhelp.com/app/answers/detail/a_id/30809/',
      'https://payoneer.custhelp.com/app/answers/detail/a_id/18786/',
      'https://pubs.payoneer.com/legal/PayoneerTermsAndConditionsINC_Nov2026.htm',
      'https://support.upwork.com/hc/en-us/articles/211063988-How-to-use-Payoneer-to-withdraw-your-earnings',
      'https://help.contra.com/en/articles/10008642-payouts',
      'https://heldfunds.com/data/payoneer/',
    ],
    facts: ['1 %', 'mínimo de 1 USD', '29,95 USD', '6.000 USD', '4 %', '5.000 USD', '10.000 USD', '3,99 % + 0,49 USD', '0,50 %', '3 días hábiles', '180 días'],
  },
};
// Secondary sources that mix P2P rates or currency trading (research 07 policy note): never cited.
const BANNED_SOURCES = ['rankia.co', 'elcambiove.com', 'cobrarve.com', 'fintechvenezuelaguia'];

function doBuild(t) {
  const outDir = join(tempDir(t), 'dist');
  const result = build({
    root: ROOT, outDir, baseUrl: BASE,
    historyPath: join(FIXTURES, 'history-fresh.json'),
    referralsPath: join(FIXTURES, 'referrals-set.json'),
    now: new Date('2026-12-21T16:00:00Z'),
  });
  return { result, read: (p) => readFileSync(join(outDir, p), 'utf8') };
}

const jsonLd = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const text = (html) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ');
const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const routeSection = (cmp, id) => cmp.match(new RegExp(`<section class="ruta" id="ruta-${id}"[\\s\\S]*?</section>`))[0];

test('both guides build with notice, disclosure link, canonical, dated Article JSON-LD, their sources and labels', (t) => {
  const { read } = doBuild(t);
  for (const [path, g] of Object.entries(NEW)) {
    const html = read(path + 'index.html');
    assert.match(html, /No es asesoría financiera/, path);
    assert.match(html, /href="\/cobro-claro\/divulgacion\/"/, path);
    assert.ok(html.includes(`<link rel="canonical" href="${BASE}${path}">`), path + ' canonical');
    assert.ok(html.includes(`<h1>${g.title}</h1>`), path + ' title');
    assert.match(html, /Publicada: <time datetime="2026-12-21">[^<]+<\/time> · Actualizada: <time datetime="2026-12-21">/, path);
    const art = jsonLd(html).find((x) => x['@type'] === 'Article');
    assert.deepEqual([art.headline, art.datePublished, art.dateModified, art.mainEntityOfPage], [g.title, '2026-12-21', '2026-12-21', BASE + path]);
    assert.match(html, /<h2>Fuentes<\/h2>/, path);
    for (const url of g.sources) assert.ok(html.includes(`href="${url}"`), path + ' cites ' + url);
    for (const f of g.facts) assert.ok(text(html).includes(f), path + ' states ' + f);
    assert.match(html, /fuente secundaria/, path + ' shows secondary-source labels');
    assert.match(html, /sin confirmar/, path + ' shows unconfirmed items');
    assert.match(html, /Fuentes revisadas el <time datetime="2026-12-21">/, path);
  }
});

test('new guides publish no rate other than BCV, cite no P2P-mixing source and carry no referral link', (t) => {
  const { read } = doBuild(t);
  for (const path of Object.keys(NEW)) {
    const html = read(path + 'index.html');
    const body = text(html);
    assert.doesNotMatch(html, /paralel/i, path);
    assert.doesNotMatch(body, /\b(p2p|c2c|usdt)\b/i, path);
    assert.doesNotMatch(body, /tasa\s+(p2p|c2c|paralela|del mercado|binance|airtm|zinli|del cajero|de cambio de)/i, path);
    // No bolívar amounts or rates at all: no number followed by "Bs", "VES" or "bolívares por".
    assert.doesNotMatch(body, /\d[\d.,]*\s*(Bs\b|VES\b|bol[ií]vares por)/i, path);
    assert.doesNotMatch(html, /rel="sponsored|[?&]ref=/, path);
    assert.doesNotMatch(body, /\b(compra|vende|invierte|especula)\s+(ya|ahora|hoy)\b/i, path);
    for (const s of BANNED_SOURCES) assert.ok(!html.includes(s), path + ' must not cite ' + s);
  }
});

test('new guides carry a 5-question FAQ mirrored by a valid FAQPage JSON-LD, before the sources', (t) => {
  const { read } = doBuild(t);
  for (const path of Object.keys(NEW)) {
    const html = read(path + 'index.html');
    const faq = jsonLd(html).filter((x) => x['@type'] === 'FAQPage');
    assert.equal(faq.length, 1, path);
    const [page] = faq;
    assert.equal(page['@context'], 'https://schema.org');
    assert.equal(page.mainEntity.length, 5, path);
    const section = html.match(/<section class="faq"[\s\S]*?<\/section>/)[0];
    const visibleQ = [...section.matchAll(/<h3>([\s\S]*?)<\/h3>/g)].map((m) => unescape(m[1]));
    const visibleA = [...section.matchAll(/<h3>[\s\S]*?<\/h3>\n<p>([\s\S]*?)(?: <span class="fuente">[\s\S]*?<\/span>)?<\/p>/g)].map((m) => unescape(m[1]));
    assert.equal(visibleQ.length, 5);
    for (const [i, q] of page.mainEntity.entries()) {
      assert.equal(q['@type'], 'Question');
      assert.ok(q.name.startsWith('¿') && q.name.endsWith('?'), q.name);
      assert.equal(q.acceptedAnswer['@type'], 'Answer');
      assert.equal(q.name, visibleQ[i], path + ' question ' + i);
      assert.equal(q.acceptedAnswer.text, visibleA[i], path + ' answer ' + i);
    }
    assert.equal((section.match(/<span class="fuente">/g) || []).length, 5, path + ' every answer has a source');
    for (const s of BANNED_SOURCES) assert.ok(!section.includes(s), path);
    assert.ok(html.indexOf('<section class="faq"') < html.indexOf('<h2>Fuentes</h2>'), path + ' FAQ before sources');
  }
});

test('sitemap grows by 2 (12 -> 14 indexable pages) with both new guides; the build writes 15 pages', (t) => {
  const PREVIOUS_SITEMAP = 12; // before T21 (T16 evidence, L32)
  const { result, read } = doBuild(t);
  const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal(locs.length, PREVIOUS_SITEMAP + 2);
  assert.equal(new Set(locs).size, locs.length);
  assert.equal(result.pages.length, PREVIOUS_SITEMAP + 3); // plus the noindex 404 page
  for (const path of Object.keys(NEW)) {
    assert.ok(read('sitemap.xml').includes(`<loc>${BASE}${path}</loc><lastmod>2026-12-21</lastmod>`), path);
  }
});

test('/guias/, the related routes on /comparar/ and guide 1 link the new guides', (t) => {
  const { read } = doBuild(t);
  const list = read('guias/index.html');
  for (const [path, g] of Object.entries(NEW)) assert.ok(list.includes(`<a href="/cobro-claro/${path}">${g.title}</a>`), path);
  const cmp = read('comparar/index.html');
  const rel = (path) => new RegExp(`Guía relacionada: <a href="/cobro-claro/${path.replace(/\//g, '\\/')}">`);
  assert.match(routeSection(cmp, 'paypal-airtm'), rel(PAYPAL));
  assert.match(routeSection(cmp, 'paypal-airtm'), rel('guias/airtm-venezuela/'));
  assert.match(routeSection(cmp, 'payoneer'), rel(PAYONEER));
  assert.match(routeSection(cmp, 'payoneer'), rel('guias/airtm-venezuela/'));
  const g1 = read('guias/como-cobrar-en-dolares-desde-venezuela/index.html');
  const part = (h) => {
    const rest = g1.slice(g1.indexOf(h) + h.length);
    return rest.slice(0, rest.search(/<h[23][ >]/));
  };
  assert.ok(part('<h3>PayPal → Airtm</h3>').includes(`href="/cobro-claro/${PAYPAL}"`), 'guide 1 PayPal section');
  const pyn = part('<h3>Payoneer</h3>');
  assert.ok(pyn.includes(`href="/cobro-claro/${PAYONEER}"`), 'guide 1 Payoneer section');
  for (const url of [Y1, Y2, Y7]) assert.ok(pyn.includes(`href="${url}"`), 'guide 1 Payoneer cites ' + url);
  for (const f of ['1 %', '29,95 USD', '4 %']) assert.ok(text(pyn).includes(f), 'guide 1 Payoneer states ' + f);
  assert.doesNotMatch(text(pyn), /Las comisiones de Payoneer por recibir, retirar y convertir quedan sin confirmar/);
});

const data = JSON.parse(readFileSync(join(ROOT, 'content', 'routes.json'), 'utf8'));
const routes = resolveRoutes(data);
const variant = (routeId, variantId) => routes.find((r) => r.id === routeId).variants.find((v) => v.id === variantId);
const asInput = (steps) => steps.map((s) => ({ label: s.label, percent: s.percent, fixed: s.fixed, enabled: s.enabled, ...(s.min !== undefined ? { min: s.min } : {}) }));
const cashout = (routeId, variantId, amountUsd) => computeCashout({ amountUsd, steps: asInput(variant(routeId, variantId).steps), userRate: 1000, bcvRate: 947.4028 });

test('PayPal → Airtm defaults still compute 100 USD -> 92,20 USD; the official tiers and the 4,5 % send conversion are notes', () => {
  const r = cashout('paypal-airtm', 'directo', 100);
  assert.deepEqual(r.steps.map((s) => s.fee), [5.7, 0, 0, 1.17, 0.93, 0]);
  assert.equal(r.netUsd, 92.2);
  const notes = data.routes.find((x) => x.id === 'paypal-airtm').notes;
  const tiers = notes.find((n) => /volumen/.test(n.text));
  assert.ok(tiers, 'tiers note');
  for (const f of ['5,40 %', '4,90 %', '4,70 %', '4,40 %', '3.000', '10.000', '100.000']) assert.ok(tiers.text.includes(f), 'tiers ' + f);
  assert.equal(data.sources[tiers.source].url, P1);
  assert.equal(data.sources[tiers.source].date, '2026-10-28');
  const fx = notes.find((n) => /4,5 %/.test(n.text));
  assert.ok(fx && /enviar pagos/.test(fx.text), 'send-conversion note');
  assert.equal(data.sources[fx.source].url, P2);
});

test('Payoneer defaults: receive 1 % (min 1 USD), Payoneer -> Airtm 4 % (min 1 USD), Airtm cashier 1 %; unsourced steps stay "sin confirmar"', () => {
  const v = variant('payoneer', 'directo');
  assert.deepEqual(v.steps.map((s) => s.id), ['payoneer-recibir', 'payoneer-airtm', 'airtm-cajero', 'airtm-servicio']);
  const [recibir, airtm, cajero, servicio] = v.steps;
  assert.deepEqual([recibir.percent, recibir.fixed, recibir.min, recibir.source.url, recibir.source.date], [1, 0, 1, Y1, '2026-01-01']);
  assert.deepEqual([airtm.percent, airtm.fixed, airtm.min, airtm.source.url], [4, 0, 1, Y7]);
  assert.deepEqual([cajero.percent, cajero.source.url], [1, 'https://www.airtm.com/es/como-funciona-airtm/']);
  assert.deepEqual([servicio.status, servicio.percent, servicio.fixed], ['sin confirmar', 0, 0]);
  for (const id of ['contra', 'deel']) {
    const s = variant('payoneer', id).steps.find((x) => x.id === 'payoneer-recibir-retiro');
    assert.deepEqual([s.status, s.percent, s.fixed], ['sin confirmar', 0, 0], id);
  }
  const r100 = cashout('payoneer', 'directo', 100);
  assert.deepEqual(r100.steps.map((s) => s.fee), [1, 3.96, 0.95, 0]);
  assert.equal(r100.netUsd, 94.09);
  // Small amount: both minimums apply.
  const r20 = cashout('payoneer', 'directo', 20);
  assert.deepEqual(r20.steps.map((s) => s.fee), [1, 1, 0.18, 0]);
  assert.equal(r20.netUsd, 17.82);
});

test('/comparar/ shows the Payoneer and PayPal official values with source, date label and "verificado el"', (t) => {
  const { read } = doBuild(t);
  const cmp = read('comparar/index.html');
  const pyn = routeSection(cmp, 'payoneer');
  assert.match(pyn, /<h2 id="h-payoneer">Payoneer → Airtm<\/h2>/);
  for (const s of ['1 % (mínimo de 1 USD)', '4 %', '5.000 USD por transacción', '10.000 USD al mes', '29,95 USD', '6.000 USD']) assert.ok(pyn.includes(s), 'payoneer: ' + s);
  assert.match(pyn, new RegExp(`href="${Y1.replace(/[.\/]/g, '\\$&')}"[^>]*>[^<]+</a> \\(fecha de la fuente: 2026-01-01\\) · verificado el <time datetime="2026-12-21">`));
  assert.match(pyn, new RegExp(`href="${Y7.replace(/[.\/]/g, '\\$&')}"[^>]*>[^<]+</a> \\(sin fecha publicada\\) · verificado el <time datetime="2026-12-21">`));
  assert.ok(pyn.includes(`href="${Y2}"`), 'annual fee source');
  assert.match(pyn, /sin confirmar/i);
  const ppa = routeSection(cmp, 'paypal-airtm');
  for (const s of ['4,90 %', '4,40 %', '4,5 %']) assert.ok(ppa.includes(s), 'paypal: ' + s);
  assert.match(ppa, new RegExp(`href="${P1.replace(/[.\/]/g, '\\$&')}"[^>]*>[^<]+</a> \\(fecha de la fuente: 2026-10-28\\) · verificado el <time datetime="2026-12-21">`));
  const sources = (cmp.match(/class="fuente"/g) || []).length;
  assert.equal((cmp.match(/verificado el <time datetime="2026-12-21">/g) || []).length, sources);
});

test('the Payoneer guide worked example equals the calculator defaults (100 USD)', (t) => {
  const { read } = doBuild(t);
  const body = text(read(PAYONEER + 'index.html')).replace(/\s+/g, ' ');
  const r = cashout('payoneer', 'directo', 100);
  const usd = (n) => n.toFixed(2).replace('.', ',') + ' USD';
  const m = body.match(/100 USD que te paga un cliente quedan en ([\d,]+ USD)[^.]*: ([\d,]+ USD) al recibir \(1 %\), ([\d,]+ USD) al pasar a Airtm \(4 %\) y ([\d,]+ USD) de margen del cajero/);
  assert.ok(m, 'worked example sentence');
  assert.deepEqual(m.slice(1), [usd(r.netUsd), ...r.steps.slice(0, 3).map((s) => usd(s.fee))]);
});
