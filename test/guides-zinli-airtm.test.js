// Guides 3-4 (Zinli, Airtm in Venezuela), research 05: build, sources, BCV-only rule, FAQPage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, FIXTURES, tempDir } from './helpers.js';
import { build } from '../src/build.js';

const BASE = 'https://thebroje.github.io/cobro-claro/';
const NEW = {
  'guias/zinli-venezuela/': {
    title: 'Zinli en Venezuela: requisitos, comisiones y límites (2026)',
    sources: [
      'https://www.zinli.com/preguntas-frecuentes',
      'https://zinli-landingpage.cdn.prismic.io/zinli-landingpage/afpChcBOoF08xpLd_20260505-TerminosyCondiciones-Contrato-Zinli.pdf',
      'https://www.zinli.com/contacto',
      'https://www.zinli.com/quienes-somos',
      'https://cryptonews.net/es/news/security/32610013/',
      'https://2001online.com/servicios/reportan-retencion-de-fondos-en-cuentas-zinli-en-venezuela-esto-es-lo-que-se-sabe-20263261300',
    ],
    facts: ['3,75 %', '1,50 USD', '2,5 %', '0,99 USD', '500 USD', 'MFTECH', '+507 6952-4572'],
  },
  'guias/airtm-venezuela/': {
    title: 'Airtm en Venezuela: cómo funciona, comisiones y límites (2026)',
    sources: [
      'https://www.airtm.com/es/terminos-y-condiciones/',
      'https://www.airtm.com/es/como-funciona-airtm/',
      'https://help.airtm.com/es-LA/support/solutions/articles/47001265604',
      'https://help.airtm.com/es-LA/support/solutions/articles/47001198089',
      'https://bloqueos.vesinfiltro.org/static/blocking-data-2026-10-30.csv',
      'https://eldiario.com/2026/12/18/sitios-web-bloqueados-venezuela/',
    ],
    facts: ['0,70 USDC', '0,50 %', '1 % a 5 %', '4.000 USD', '3.000 USD', '10 USD al mes', 'escrow', '31 de diciembre de 2026'],
  },
};
const OLD_GUIDES = ['guias/como-cobrar-en-dolares-desde-venezuela/', 'guias/tasa-bcv-que-es/'];

function doBuild(t, opts = {}) {
  const outDir = join(tempDir(t), 'dist');
  const result = build({
    root: ROOT, outDir, baseUrl: BASE,
    historyPath: join(FIXTURES, 'history-fresh.json'),
    referralsPath: join(FIXTURES, 'referrals-set.json'),
    now: new Date('2026-12-21T16:00:00Z'),
    ...opts,
  });
  return { result, read: (p) => readFileSync(join(outDir, p), 'utf8') };
}

const jsonLd = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const text = (html) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ');
const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

test('both new guides build with notice, disclosure link, canonical, dated Article JSON-LD and their sources', (t) => {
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
  }
});

test('new guides publish no rate other than BCV and carry no referral link', (t) => {
  const { read } = doBuild(t);
  for (const path of Object.keys(NEW)) {
    const html = read(path + 'index.html');
    const body = text(html);
    assert.doesNotMatch(html, /paralel/i, path);
    assert.doesNotMatch(body, /tasa\s+(p2p|c2c|paralela|del mercado|binance|airtm|zinli|del cajero)/i, path);
    // No bolívar amounts or rates at all: no number followed by "Bs", "VES" or "bolívares por".
    assert.doesNotMatch(body, /\d[\d.,]*\s*(Bs\b|VES\b|bol[ií]vares por)/i, path);
    assert.doesNotMatch(html, /rel="sponsored|[?&]ref=/, path);
    assert.doesNotMatch(body, /\b(compra|vende|invierte|especula)\s+(ya|ahora|hoy)\b/i, path);
  }
});

test('new guides carry a FAQ section mirrored by a valid FAQPage JSON-LD; old guides have none', (t) => {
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
    for (const [i, q] of page.mainEntity.entries()) {
      assert.equal(q['@type'], 'Question');
      assert.ok(q.name.endsWith('?') && q.name.length > 5, q.name);
      assert.equal(q.acceptedAnswer['@type'], 'Answer');
      assert.ok(q.acceptedAnswer.text.length > 10, q.name);
      assert.equal(q.name, visibleQ[i], path + ' question ' + i);
      assert.equal(q.acceptedAnswer.text, visibleA[i], path + ' answer ' + i);
    }
    assert.equal(visibleQ.length, 5);
    assert.ok(html.indexOf('<section class="faq"') < html.indexOf('<h2>Fuentes</h2>'), path + ' FAQ before sources');
  }
  for (const path of OLD_GUIDES) {
    const html = read(path + 'index.html');
    assert.ok(!jsonLd(html).some((x) => x['@type'] === 'FAQPage'), path);
    assert.doesNotMatch(html, /class="faq"/, path);
  }
});

test('a guide with FAQ entries but no {{faq}} token fails the build before writing it', (t) => {
  const root = tempDir(t);
  for (const d of ['content', 'config', 'src', 'data']) cpSync(join(ROOT, d), join(root, d), { recursive: true });
  const file = join(root, 'content', 'guides', 'zinli-venezuela.html');
  writeFileSync(file, readFileSync(file, 'utf8').replace('{{faq}}', ''));
  assert.throws(() => build({ root, outDir: join(root, 'dist'), baseUrl: BASE, now: new Date('2026-12-21T16:00:00Z') }), /zinli-venezuela\.html: .*\{\{faq\}\}/);
});

test('sitemap lists the 14 indexable pages including both new guides; the build writes 15 pages', (t) => {
  const { result, read } = doBuild(t);
  assert.equal(result.pages.length, 15); // 13 before T21 added the PayPal and Payoneer guides
  const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal(locs.length, 14);
  assert.equal(new Set(locs).size, 14);
  for (const path of Object.keys(NEW)) assert.ok(locs.includes(BASE + path), path);
  assert.ok(!locs.some((l) => l.endsWith('404.html')));
  assert.match(read('sitemap.xml'), /<loc>https:\/\/thebroje\.github\.io\/cobro-claro\/guias\/zinli-venezuela\/<\/loc><lastmod>2026-12-21<\/lastmod>/);
});

test('/guias/ and the related routes on /comparar/ link the new guides', (t) => {
  const { read } = doBuild(t);
  const list = read('guias/index.html');
  for (const [path, g] of Object.entries(NEW)) {
    assert.ok(list.includes(`<a href="/cobro-claro/${path}">${g.title}</a>`), path);
  }
  const cmp = read('comparar/index.html');
  const section = (id) => cmp.match(new RegExp(`<section class="ruta" id="ruta-${id}"[\\s\\S]*?</section>`))[0];
  assert.match(section('zinli'), /Guía relacionada: <a href="\/cobro-claro\/guias\/zinli-venezuela\/">/);
  assert.match(section('airtm'), /Guía relacionada: <a href="\/cobro-claro\/guias\/airtm-venezuela\/">/);
  assert.match(section('paypal-airtm'), /Guía relacionada: <a href="\/cobro-claro\/guias\/airtm-venezuela\/">/);
  assert.doesNotMatch(section('contra-binance'), /guia-relacionada/);
});

test('/comparar/ shows the research 05 values with source, date label and "verificado el"', (t) => {
  const { read } = doBuild(t);
  const cmp = read('comparar/index.html');
  const zinli = cmp.match(/<section class="ruta" id="ruta-zinli"[\s\S]*?<\/section>/)[0];
  for (const s of ['3,75 %', '1,50 USD por debajo de 30 USD y 5 % por encima', '2,5 % (mínimo 2 USD)', 'Mercantil', '4 %', '0,99 USD al mes', '500 USD al mes con cédula']) {
    assert.ok(zinli.includes(s), 'zinli: ' + s);
  }
  assert.match(zinli, /href="https:\/\/www\.zinli\.com\/preguntas-frecuentes"[^>]*>Zinli: preguntas frecuentes<\/a> \(sin fecha publicada\) · verificado el <time datetime="2026-12-21">/);
  assert.match(zinli, /fuente secundaria/);
  const airtm = cmp.match(/<section class="ruta" id="ruta-airtm"[\s\S]*?<\/section>/)[0];
  for (const s of ['1 % a 5 %', '4.000 USD por mes', '3.000 USD por mes', '1 % desde el cuarto envío']) assert.ok(airtm.includes(s), 'airtm: ' + s);
  const ppa = cmp.match(/<section class="ruta" id="ruta-paypal-airtm"[\s\S]*?<\/section>/)[0];
  assert.match(ppa, /0,70 USDC \+ 0,50 %/);
  assert.match(ppa, /href="https:\/\/help\.airtm\.com\/es-LA\/support\/solutions\/articles\/47001265604"/);
  assert.match(ppa, /de 1 a 5 días hábiles/);
  const sources = (cmp.match(/class="fuente"/g) || []).length;
  assert.equal((cmp.match(/verificado el <time datetime="2026-12-21">/g) || []).length, sources);
});

test('calculator data carries the Zinli variants and the minimums', (t) => {
  const { read } = doBuild(t);
  const page = read('calculadora-cobro/index.html');
  const data = JSON.parse(page.match(/<script type="application\/json" id="cc-data">([\s\S]*?)<\/script>/)[1]);
  const zinli = data.routes.find((r) => r.id === 'zinli');
  assert.equal(zinli.variantLabel, 'Cómo sacas el saldo de Zinli');
  const tarjeta = zinli.variants.find((v) => v.id === 'tarjeta');
  assert.deepEqual(tarjeta.steps.map((s) => [s.percent, s.fixed, s.min ?? null]), [[3.75, 0, null], [2.5, 0, 2]]);
  assert.match(page, /3,75 %/);
});
