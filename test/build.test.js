import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, FIXTURES, tempDir } from './helpers.js';
import { build } from '../src/build.js';

const BASE = 'https://thebroje.github.io/cobro-claro/';
const PAGES = [
  '', 'tasa-bcv/', 'calculadora-cobro/', 'comparar/', 'guias/',
  'guias/como-cobrar-en-dolares-desde-venezuela/', 'guias/tasa-bcv-que-es/',
  'guias/zinli-venezuela/', 'guias/airtm-venezuela/',
  'guias/paypal-venezuela/', 'guias/payoneer-venezuela/',
  'metodologia/', 'divulgacion/', 'sobre/', '404.html',
];
const fileFor = (p) => (p.endsWith('.html') ? p : p + 'index.html');

function doBuild(t, opts = {}) {
  const outDir = join(tempDir(t), 'dist');
  const result = build({
    root: ROOT, outDir, baseUrl: BASE,
    historyPath: join(FIXTURES, 'history-fresh.json'),
    referralsPath: join(FIXTURES, 'referrals-empty.json'),
    now: new Date('2026-12-21T16:00:00Z'),
    ...opts,
  });
  const read = (p) => readFileSync(join(outDir, p), 'utf8');
  return { outDir, result, read };
}

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

test('build writes every page plus sitemap, robots and datos.json', (t) => {
  const { outDir, result } = doBuild(t);
  assert.deepEqual(result.pages.map((p) => p.path).sort(), [...PAGES].sort());
  for (const p of PAGES) assert.ok(existsSync(join(outDir, fileFor(p))), p);
  for (const f of ['sitemap.xml', 'robots.txt', 'datos.json', 'assets/calc.js', 'assets/app.js']) {
    assert.ok(existsSync(join(outDir, f)), f);
  }
});

test('every page has lang, notice, disclosure link, canonical, description, Open Graph and WebSite JSON-LD', (t) => {
  const { read } = doBuild(t);
  for (const p of PAGES) {
    const html = read(fileFor(p));
    assert.match(html, /<html lang="es">/, p);
    assert.match(html, /No es asesoría financiera/, p);
    assert.match(html, /href="\/cobro-claro\/divulgacion\/"/, p);
    assert.ok(html.includes('<link rel="canonical" href="' + BASE + p + '">'), p + ' canonical');
    assert.match(html, /<meta name="description" content="[^"]{30,}">/, p);
    assert.match(html, /<meta property="og:title" content="[^"]+">/, p);
    assert.ok(html.includes('<meta property="og:url" content="' + BASE + p + '">'), p + ' og:url');
    assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1">/, p);
    const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    assert.ok(ld.some((x) => x['@type'] === 'WebSite' && x.url === BASE), p + ' WebSite');
  }
  assert.match(read('404.html'), /<meta name="robots" content="noindex">/);
});

test('guides carry Article JSON-LD with dateModified and visible dates', (t) => {
  const { read } = doBuild(t);
  for (const p of ['guias/como-cobrar-en-dolares-desde-venezuela/', 'guias/tasa-bcv-que-es/']) {
    const html = read(fileFor(p));
    const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    const art = ld.find((x) => x['@type'] === 'Article');
    assert.ok(art, p);
    assert.equal(art.dateModified, '2026-12-21');
    assert.equal(art.author['@type'], 'Organization');
    assert.match(html, /<time datetime="2026-12-21">/);
  }
  const titles = read('guias/index.html');
  assert.match(titles, /Cómo cobrar en dólares desde Venezuela siendo freelancer \(2026\)/);
  assert.match(titles, /Tasa BCV: qué es, de dónde sale y cómo usarla/);
});

test('sitemap lists every indexable page and robots points to it', (t) => {
  const { read } = doBuild(t);
  const sitemap = read('sitemap.xml');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort();
  assert.deepEqual(locs, PAGES.filter((p) => p !== '404.html').map((p) => BASE + p).sort());
  assert.match(read('robots.txt'), new RegExp('Sitemap: ' + BASE.replace(/[.\/]/g, '\\$&') + 'sitemap\\.xml'));
});

test('home shows the BCV rate, value date and updated time; no stale banner when fresh', (t) => {
  const { read } = doBuild(t);
  const home = read('index.html');
  assert.match(home, /947,40/);
  assert.match(home, /<time datetime="2026-12-21">/);
  assert.match(home, /[Aa]ctualizado/);
  assert.match(home, /id="stale-banner"[^>]*hidden/);
  assert.match(home, /id="calculadora"/);
});

test('stale banner is visible when the data is older than 2 business days', (t) => {
  const { read } = doBuild(t, { now: new Date('2026-12-24T16:00:00Z') });
  const home = read('index.html');
  const tag = home.match(/<div[^>]*id="stale-banner"[^>]*>/)[0];
  assert.doesNotMatch(tag, /hidden/);
});

test('empty history still builds with an honest message', (t) => {
  const dir = tempDir(t);
  const hp = join(dir, 'h.json');
  writeFileSync(hp, JSON.stringify({ stale: false, stale_since: null, last_error: null, entries: [] }));
  const { read } = doBuild(t, { historyPath: hp });
  assert.match(read('index.html'), /Aún no hay datos/);
});

test('datos.json contains only the BCV history', (t) => {
  const { read } = doBuild(t);
  const data = JSON.parse(read('datos.json'));
  assert.equal(data.entries.length, 2);
  for (const e of data.entries) assert.deepEqual(Object.keys(e).sort(), ['date', 'rate', 'source', 'value_date']);
  assert.doesNotMatch(JSON.stringify(data), /paralel|binance|airtm/i);
});

test('comparison lists every route with sources, "verificado el" dates and "sin confirmar" for unknowns', (t) => {
  const { read } = doBuild(t);
  const html = read('comparar/index.html');
  const { routes } = JSON.parse(readFileSync(join(ROOT, 'content', 'routes.json'), 'utf8'));
  for (const r of routes) assert.ok(html.includes(r.name.replace('→', '→')), r.id);
  assert.match(html, /sin confirmar/);
  const sources = (html.match(/class="fuente"/g) || []).length;
  const verified = (html.match(/verificado el <time datetime="2026-12-21">/g) || []).length;
  assert.ok(sources > 0);
  assert.equal(verified, sources);
});

test('referral links are hidden when empty and rendered with disclosure when configured', (t) => {
  const dir = tempDir(t);
  const ep = join(dir, 'empty.json');
  writeFileSync(ep, JSON.stringify({ binance: '', okx: '', bybit: '', bitget: '', airtm: '', contra: '' }));
  const emptyBuild = doBuild(t, { referralsPath: ep });
  assert.doesNotMatch(emptyBuild.read('comparar/index.html'), /rel="sponsored/);
  assert.match(emptyBuild.read('divulgacion/index.html'), /no tiene enlaces de referido activos/);
  const rp = join(dir, 'referrals.json');
  writeFileSync(rp, JSON.stringify({ binance: '', okx: 'https://www.okx.com/join/TEST', bybit: '', bitget: '', airtm: '', contra: '' }));
  const html = doBuild(t, { referralsPath: rp }).read('comparar/index.html');
  assert.match(html, /<a [^>]*href="https:\/\/www\.okx\.com\/join\/TEST"[^>]*rel="sponsored noopener"/);
  assert.match(html, /Enlace de referido/);
});

test('fixture referral config: Binance and Bybit render with rel and disclosure; /divulgacion/ lists the active programs', (t) => {
  const { read } = doBuild(t, { referralsPath: join(FIXTURES, 'referrals-set.json') });
  for (const page of ['comparar/index.html', 'divulgacion/index.html']) {
    const html = read(page);
    const section = html.match(/<section class="referidos"[\s\S]*?<\/section>/)[0];
    const items = section.match(/<li[\s\S]*?<\/li>/g);
    assert.equal(items.length, 2, page);
    assert.match(items[0], /<a href="https:\/\/www\.binance\.example\/register\?ref=TESTBIN" rel="sponsored noopener"/);
    assert.match(items[1], /<a href="https:\/\/www\.bybit\.example\/invite\?ref=TESTBYB" rel="sponsored noopener"/);
    for (const li of items) assert.match(li, /Enlace de referido/);
    assert.doesNotMatch(section.replace(/<[^>]*>/g, ' '), /\d/, page + ': no reward amounts');
    assert.doesNotMatch(section, /okx\.com|bitget|airtm\.com|contra\.com/i);
  }
  assert.match(read('divulgacion/index.html'), /<p class="activos">Programas de referido activos: Binance y Bybit\.<\/p>/);
  for (const page of ['index.html', 'guias/tasa-bcv-que-es/index.html']) {
    assert.doesNotMatch(read(page), /rel="sponsored/, page);
  }
});

test('comparison shows the sourced fees and the payout fees of Contra and Deel', (t) => {
  const { read } = doBuild(t);
  const html = read('comparar/index.html');
  assert.match(html, /5,40 % \+ 0,30 USD/);
  assert.match(html, /href="https:\/\/vivirdefreelance\.com\/"[^>]*>Vivir de Freelance \(artículo del 2026-10-28\)<\/a> \(fecha de la fuente: 2026-10-28\) · verificado el <time datetime="2026-12-21">/);
  assert.match(html, /href="https:\/\/client-help\.contra\.com\/en\/articles\/9708244-payout-options-for-contractors"/);
  assert.match(html, /href="https:\/\/www\.deel\.com\/es\/blog\/stablecoin-cobrar-en-dolares-desde-venezuela\/"/);
  const payouts = html.match(/<section class="retiros"[\s\S]*?<\/section>/)[0];
  for (const text of ['Retiro en USDC, plan gratis', '2 %', 'plan Pro', '1 %', 'hasta 3 USD (tope)', 'Retiro a banco de EE. UU.', '5 USD', '2,5 %', '1,5 %']) {
    assert.ok(payouts.includes(text), text);
  }
  assert.match(html, /sin confirmar/);
});

test('base path is configurable for a custom domain', (t) => {
  const { read } = doBuild(t, { baseUrl: 'https://cobroclaro.example' });
  const html = read('comparar/index.html');
  assert.ok(html.includes('<link rel="canonical" href="https://cobroclaro.example/comparar/">'));
  assert.match(html, /href="\/divulgacion\/"/);
  assert.doesNotMatch(html, /cobro-claro\//);
  assert.match(read('robots.txt'), /Sitemap: https:\/\/cobroclaro\.example\/sitemap\.xml/);
});

test('no external scripts, fonts, stylesheets or trackers; pages stay small', (t) => {
  const { outDir, result } = doBuild(t);
  let total = 0;
  for (const f of walk(outDir)) {
    const size = statSync(f).size;
    total += size;
    if (!/\.(html|js|xml|txt|json)$/.test(f)) continue;
    const text = readFileSync(f, 'utf8');
    assert.doesNotMatch(text, /<script[^>]+src="https?:/i, f);
    assert.doesNotMatch(text, /<link[^>]+href="https?:\/\/[^"]+\.(css|woff2?)/i, f);
    assert.doesNotMatch(text, /fonts\.googleapis|googletagmanager|google-analytics|gtag\(|facebook\.net|hotjar|plausible/i, f);
    if (f.endsWith('.html')) assert.ok(size < 40_000, f + ' is ' + size + ' bytes');
  }
  // Budget scales with the site: on average under 24 KB of dist/ per built page.
  const budget = 24_000 * result.pages.length;
  assert.ok(total < budget, `dist is ${total} bytes for ${result.pages.length} pages (budget ${budget})`);
});

test('calculator ships its math as a module and embeds route data without network calls', (t) => {
  const { read } = doBuild(t);
  const page = read('calculadora-cobro/index.html');
  assert.match(page, /<script type="module" src="\/cobro-claro\/assets\/app\.js"><\/script>/);
  const data = JSON.parse(page.match(/<script type="application\/json" id="cc-data">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data.bcvRate, 947.4028);
  assert.equal(data.routes.length, 5);
  const contra = data.routes.find((r) => r.id === 'contra-binance');
  assert.equal(contra.variantLabel, 'Origen y plan');
  assert.deepEqual(contra.variants.map((v) => [v.id, v.steps[0].percent]), [['contra-gratis', 2], ['contra-pro', 1], ['deel', 1.5]]);
  const fx = data.routes.find((r) => r.id === 'paypal-airtm').variants[0].steps.find((s) => s.optional);
  assert.deepEqual([fx.percent, fx.enabled], [3.5, false]);
  assert.equal(fx.source.url, 'https://vivirdefreelance.com/');
  assert.match(read('assets/app.js'), /from '\.\/calc\.js'/);
  assert.match(page, /id="variante"/);
  assert.match(page, /<p id="tasa-eco" class="ayuda" aria-live="polite"><\/p>/);
});
