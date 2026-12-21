// Page shell: head metadata (canonical, Open Graph, JSON-LD), header, notice and footer.
import { escapeHtml } from './html.js';
import { NOTICE } from './widgets.js';

const CSS = `:root{--fg:#1b1f24;--muted:#56606b;--bg:#fff;--soft:#f3f5f7;--line:#d5dbe1;--acc:#0b5cad;--warn:#fff4d6;--warnline:#c98a00}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,Ubuntu,sans-serif;color:var(--fg);background:var(--bg)}
a{color:var(--acc)}a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #f0a400;outline-offset:2px}
.salto{position:absolute;left:-999px}.salto:focus{left:8px;top:8px;background:#fff;padding:8px;z-index:9}
header,main,footer{max-width:46rem;margin:0 auto;padding:0 1rem}
header{padding-top:.75rem;border-bottom:1px solid var(--line)}
.marca{font-weight:700;font-size:1.25rem;text-decoration:none;color:var(--fg)}.lema{color:var(--muted);margin:0 0 .5rem;font-size:.9rem}
nav ul{list-style:none;margin:0;padding:0 0 .5rem;display:flex;flex-wrap:wrap;gap:.25rem 1rem}
h1{font-size:1.6rem;line-height:1.25;margin:1.25rem 0 .5rem}h2{font-size:1.25rem;margin:1.75rem 0 .5rem}h3{font-size:1.05rem}
.lead{font-size:1.05rem;color:var(--muted)}.meta,.ayuda{color:var(--muted);font-size:.9rem}
.tasa,.calc,.aviso,.referidos,.ruta{background:var(--soft);border:1px solid var(--line);border-radius:8px;padding:1rem;margin:1rem 0}
.tasa-valor{margin:.25rem 0}.tasa-valor .num{font-size:2.4rem;font-weight:700}.unidad{color:var(--muted)}
.stale{background:var(--warn);border-left:4px solid var(--warnline);padding:.5rem .75rem}
.campo{margin:0 0 .75rem}label{display:block;font-weight:600}
input,select{font:inherit;width:100%;max-width:22rem;padding:.5rem;border:1px solid #8a949e;border-radius:6px;background:#fff}
fieldset{border:1px solid var(--line);border-radius:6px;padding:.5rem .75rem}
.paso{border-top:1px solid var(--line);padding:.5rem 0}.paso-campos{display:flex;gap:.75rem;flex-wrap:wrap}.paso-campos input{max-width:9rem}
.etiqueta{font-size:.8rem;background:#e7ebef;border-radius:4px;padding:0 .35rem;margin-left:.25rem}
.tabla{overflow-x:auto}table{border-collapse:collapse;width:100%;margin:.5rem 0}
th,td{border-bottom:1px solid var(--line);padding:.4rem;text-align:left;vertical-align:top}.n{text-align:right;font-variant-numeric:tabular-nums}
caption{text-align:left;color:var(--muted);font-size:.9rem}.sr{position:absolute;left:-999px}
.resumen dt{font-weight:600}.resumen dd{margin:0 0 .5rem}
.fuente{display:block;color:var(--muted);font-size:.85rem}.sin-confirmar{font-style:italic}
.divulga{display:block;font-size:.85rem;color:var(--muted)}
.grafico svg{width:100%;height:160px;color:var(--acc)}.grafico figcaption{font-size:.85rem;color:var(--muted)}
.lista-guias{list-style:none;padding:0}.lista-guias h2{font-size:1.1rem;margin-bottom:.25rem}
.aviso{font-size:.9rem}
footer{border-top:1px solid var(--line);margin-top:2rem;padding-bottom:2rem;font-size:.9rem;color:var(--muted)}
footer ul{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:.25rem 1rem}
@media (prefers-color-scheme:dark){:root{--fg:#e6e9ec;--muted:#a7b0b9;--bg:#121417;--soft:#1b1f24;--line:#323941;--acc:#6cb2ff;--warn:#3a2f10}input,select{background:#0f1113;color:var(--fg)}.marca{color:var(--fg)}.salto:focus{background:#000}.etiqueta{background:#2a3037}}`;

const NAV = [
  ['', 'Inicio'],
  ['tasa-bcv/', 'Tasa BCV'],
  ['calculadora-cobro/', 'Calculadora'],
  ['comparar/', 'Comparar'],
  ['guias/', 'Guías'],
  ['metodologia/', 'Metodología'],
];

function jsonLd(obj) {
  return `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;
}

export function renderPage({ site, baseUrl, base, page, body, scripts = [], extraJsonLd = [], googleSiteVerification = '' }) {
  const url = baseUrl + page.path;
  const fullTitle = page.path === '' ? `${site.name}: ${page.title}` : `${page.title} | ${site.name}`;
  const website = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: site.name,
    url: baseUrl,
    inLanguage: 'es',
    description: site.tagline,
    publisher: { '@type': 'Organization', name: site.name, url: baseUrl },
  };
  const nav = NAV.map(([p, label]) => {
    const current = p === page.path ? ' aria-current="page"' : '';
    return `<li><a href="${base}${p}"${current}>${label}</a></li>`;
  }).join('');
  const scriptTags = scripts.map((s) => `<script type="module" src="${base}assets/${s}"></script>`).join('\n');
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(fullTitle)}</title>
<meta name="description" content="${escapeHtml(page.description)}">
${googleSiteVerification ? `<meta name="google-site-verification" content="${escapeHtml(googleSiteVerification)}">\n` : ''}<link rel="canonical" href="${escapeHtml(url)}">
${page.noindex ? '<meta name="robots" content="noindex">\n' : ''}<meta name="theme-color" content="#0b5cad">
<meta property="og:type" content="${page.ogType || 'website'}">
<meta property="og:site_name" content="${escapeHtml(site.name)}">
<meta property="og:locale" content="es_VE">
<meta property="og:title" content="${escapeHtml(page.title)}">
<meta property="og:description" content="${escapeHtml(page.description)}">
<meta property="og:url" content="${escapeHtml(url)}">
<meta name="twitter:card" content="summary">
<link rel="icon" href="data:,">
<style>${CSS}</style>
${[website, ...extraJsonLd].map(jsonLd).join('\n')}
</head>
<body>
<a class="salto" href="#contenido">Saltar al contenido</a>
<header>
<a class="marca" href="${base}">${escapeHtml(site.name)}</a>
<p class="lema">${escapeHtml(site.tagline)}</p>
<nav aria-label="Principal"><ul>${nav}</ul></nav>
</header>
<main id="contenido">
${body}
<aside class="aviso" role="note"><strong>${NOTICE}</strong> La información es educativa, puede cambiar y no es una invitación a comprar, vender ni especular con divisas. Verifica cada dato en su fuente. <a href="${base}divulgacion/">Divulgación y enlaces de referido</a>.</aside>
</main>
<footer>
<ul>
<li><a href="${base}divulgacion/">Divulgación</a></li>
<li><a href="${base}metodologia/">Metodología</a></li>
<li><a href="${base}sobre/">Sobre Cobro Claro</a></li>
<li><a href="${base}datos.json">Datos (JSON)</a></li>
<li><a href="${escapeHtml(site.repoUrl)}">Código fuente</a></li>
</ul>
<p>Tasa oficial tomada de <a href="https://www.bcv.org.ve/">bcv.org.ve</a>. Cobro Claro no está afiliado al BCV ni a ninguna plataforma mencionada. Sin cookies ni rastreadores.</p>
</footer>
${scriptTags}
</body>
</html>
`;
}
