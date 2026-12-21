// Static site generator: content/ + data/ + config/ -> outDir (default dist/).
// It only reads local files; it never contacts the network.
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { caracasDate, latestEntry, normalizeHistory } from './lib/bcv.js';
import { escapeHtml, formatDate, timeTag } from './lib/html.js';
import { renderPage } from './lib/layout.js';
import { renderActivePrograms, renderReferrals, validateReferrals } from './lib/referrals.js';
import { resolveRoutes } from './lib/routes.js';
import { resolveSiteVerification } from './lib/verification.js';
import { calculator, comparison, faqJsonLd, faqSection, guideList, historyChart, historyTable, payoutsTable, rateCard, validateFaq } from './lib/widgets.js';

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Every file shipped to the browser: [source path, name under dist/assets/]. */
export const BROWSER_ASSETS = Object.freeze([
  ['src/lib/calc.js', 'calc.js'],
  ['src/lib/dates.js', 'dates.js'],
  ['src/client/app.js', 'app.js'],
]);
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

/** "https://x.github.io/repo" -> "https://x.github.io/repo/" */
export function normalizeBaseUrl(value) {
  const url = new URL(value);
  if (!/^https?:$/.test(url.protocol)) throw new Error('BASE_URL must be http(s): ' + value);
  url.search = '';
  url.hash = '';
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url.href;
}

function fillTokens(template, tokens, file) {
  return template.replace(/\{\{([a-z_]+)\}\}/g, (match, name) => {
    if (!(name in tokens)) throw new Error(`${file}: unknown token ${match}`);
    return tokens[name];
  });
}

function writeOut(outDir, rel, content) {
  const p = join(outDir, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
}

export function build({
  root = DEFAULT_ROOT,
  outDir = join(root, 'dist'),
  baseUrl,
  now = new Date(),
  historyPath = join(root, 'data', 'bcv-history.json'),
  referralsPath = join(root, 'config', 'referrals.json'),
  sitePath = join(root, 'config', 'site.json'),
  env = process.env,
} = {}) {
  const site = readJson(sitePath);
  // Validated before anything is written, so an invalid value builds nothing.
  const googleSiteVerification = resolveSiteVerification(site.googleSiteVerification, env.GOOGLE_SITE_VERIFICATION);
  const base_url = normalizeBaseUrl(baseUrl || process.env.BASE_URL || site.baseUrl);
  const base = new URL(base_url).pathname;
  const history = normalizeHistory(existsSync(historyPath) ? readJson(historyPath) : null);
  const latest = latestEntry(history);
  const referrals = validateReferrals(readJson(referralsPath));
  const routesData = readJson(join(root, 'content', 'routes.json'));
  const { verified } = routesData;
  const routes = resolveRoutes(routesData);
  const pagesMeta = readJson(join(root, 'content', 'pages.json'));
  const guides = readJson(join(root, 'content', 'guides.json'));
  // A FAQ needs its visible block: the JSON-LD must never describe text the page does not show.
  const guideFragments = guides.map((g) => {
    validateFaq(g.faq, g.file);
    const fragment = readFileSync(join(root, 'content', 'guides', g.file), 'utf8');
    if (g.faq?.length && !fragment.includes('{{faq}}')) throw new Error(`${g.file}: has faq entries but no {{faq}} token`);
    return fragment;
  });
  const today = caracasDate(now);
  const referralsHtml = renderReferrals(referrals, { base });

  const tokens = {
    base,
    rate_card: rateCard({ latest, history, today }),
    calculator: calculator({ latest, routes }),
    history_table: historyTable(history),
    history_chart: historyChart(history),
    comparison: comparison({ data: routesData, verified, base, guides }),
    payouts: payoutsTable({ data: routesData, verified }),
    referrals: referralsHtml,
    referrals_status: renderActivePrograms(referrals) + (referralsHtml ? '\n' + referralsHtml : ''),
    guide_list: guideList(guides, base),
    repo_url: escapeHtml(site.repoUrl),
    verified: timeTag(verified),
  };

  const rateLastmod = latest?.fetched_at ? caracasDate(new Date(latest.fetched_at)) : site.contentDate;
  const pages = [];

  for (const meta of pagesMeta) {
    const file = join(root, 'content', 'pages', meta.file);
    const body = fillTokens(readFileSync(file, 'utf8'), tokens, meta.file);
    const html = renderPage({
      site, baseUrl: base_url, base, page: meta, body, scripts: meta.scripts || [],
      googleSiteVerification: meta.path === '' ? googleSiteVerification : '',
    });
    const outFile = meta.path.endsWith('.html') ? meta.path : meta.path + 'index.html';
    writeOut(outDir, outFile, html);
    pages.push({ path: meta.path, file: outFile, noindex: Boolean(meta.noindex), lastmod: meta.dynamic ? rateLastmod : site.contentDate });
  }

  for (const [i, g] of guides.entries()) {
    const path = `guias/${g.slug}/`;
    const fragment = fillTokens(guideFragments[i], { ...tokens, faq: faqSection(g.faq) }, g.file);
    const body = `<article>
<h1>${escapeHtml(g.title)}</h1>
<p class="meta">Publicada: ${timeTag(g.datePublished)} · Actualizada: ${timeTag(g.dateModified)} · Por ${escapeHtml(site.name)}</p>
${fragment}
</article>`;
    const article = {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: g.title,
      description: g.description,
      inLanguage: 'es',
      datePublished: g.datePublished,
      dateModified: g.dateModified,
      mainEntityOfPage: base_url + path,
      author: { '@type': 'Organization', name: site.name, url: base_url },
      publisher: { '@type': 'Organization', name: site.name, url: base_url },
    };
    const page = { path, title: g.title, description: g.description, ogType: 'article' };
    const extraJsonLd = g.faq?.length ? [article, faqJsonLd(g.faq)] : [article];
    writeOut(outDir, path + 'index.html', renderPage({ site, baseUrl: base_url, base, page, body, extraJsonLd }));
    pages.push({ path, file: path + 'index.html', noindex: false, lastmod: g.dateModified });
  }

  // Browser modules: shared math and dates plus the UI script.
  mkdirSync(join(outDir, 'assets'), { recursive: true });
  for (const [src, name] of BROWSER_ASSETS) copyFileSync(join(root, src), join(outDir, 'assets', name));

  const datos = {
    descripcion: 'Historial de la tasa oficial del dólar (USD) publicada por el Banco Central de Venezuela, en bolívares por dólar.',
    fuente_oficial: 'https://www.bcv.org.ve/',
    metodologia: base_url + 'metodologia/',
    unidad: 'VES por USD',
    desactualizado: history.stale,
    entries: history.entries.map((e) => ({ date: e.date, value_date: e.value_date, rate: e.rate, source: e.source })),
  };
  writeOut(outDir, 'datos.json', JSON.stringify(datos, null, 2) + '\n');

  const urls = pages
    .filter((p) => !p.noindex)
    .map((p) => `  <url><loc>${escapeHtml(base_url + p.path)}</loc><lastmod>${p.lastmod}</lastmod></url>`)
    .join('\n');
  writeOut(outDir, 'sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  writeOut(outDir, 'robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${base_url}sitemap.xml\n`);

  return { baseUrl: base_url, base, pages, today, latest, builtOn: formatDate(today) };
}
