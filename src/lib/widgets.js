// HTML blocks generated from data (BCV history, routes, guides).
import { isStale, MAX_BUSINESS_DAYS } from './dates.js';
import { resolvePayouts, sourceOf } from './routes.js';
import { escapeHtml, formatDate, formatDateLong, formatDateTimeCaracas, formatNumber, jsonForScript, timeTag } from './html.js';

export const NOTICE = 'No es asesoría financiera.';

export function rateCard({ latest, history, today }) {
  if (!latest) {
    return `<section class="tasa" aria-labelledby="tasa-titulo">
<h2 id="tasa-titulo">Tasa oficial BCV</h2>
<p>Aún no hay datos de la tasa BCV en este sitio. Consulta el valor vigente en <a href="https://www.bcv.org.ve/">bcv.org.ve</a>.</p>
</section>`;
  }
  const stale = isStale(latest.value_date, today);
  const failure = history.stale
    ? '<p class="meta">La última consulta automática no obtuvo un valor válido; se muestra el último valor verificado.</p>'
    : '';
  return `<section class="tasa" aria-labelledby="tasa-titulo">
<h2 id="tasa-titulo">Tasa oficial BCV del dólar</h2>
<p class="tasa-valor"><span class="num">${formatNumber(latest.rate)}</span> <span class="unidad">Bs por USD</span></p>
<p>Fecha valor: ${timeTag(latest.value_date, formatDateLong(latest.value_date))}</p>
<p class="meta">Valor publicado: ${formatNumber(latest.rate, 2, 8)} · Fuente: ${escapeHtml(latest.source)} · Actualizado: ${latest.fetched_at ? `<time datetime="${escapeHtml(latest.fetched_at)}">${escapeHtml(formatDateTimeCaracas(latest.fetched_at))}</time> (hora de Venezuela)` : timeTag(latest.date)}</p>
<div class="stale" id="stale-banner" role="status" data-value-date="${escapeHtml(latest.value_date)}"${stale ? '' : ' hidden'}>Atención: este valor tiene más de ${MAX_BUSINESS_DAYS} días hábiles. Confirma la tasa vigente en <a href="https://www.bcv.org.ve/">bcv.org.ve</a> antes de usarla.</div>
${failure}</section>`;
}

/** Resolved route data embedded for the browser calculator (labels, default fees, sources). */
export function calculatorData({ latest, routes }) {
  return {
    bcvRate: latest ? latest.rate : null,
    bcvValueDate: latest ? latest.value_date : null,
    routes: routes.map((r) => ({
      id: r.id,
      name: r.name,
      rateLabel: r.rateLabel,
      variantLabel: r.variantLabel,
      variants: r.variants.map((v) => ({
        id: v.id,
        label: v.label,
        steps: v.steps.map((s) => {
          const out = { label: s.label, percent: s.percent, fixed: s.fixed, status: s.status, source: s.source, optional: s.optional, enabled: s.enabled };
          if (s.min !== undefined) out.min = s.min;
          if (s.note) out.note = s.note;
          return out;
        }),
      })),
    })),
  };
}

/** routes: output of resolveRoutes(). */
export function calculator({ latest, routes }) {
  const options = routes.map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.name)}</option>`).join('');
  const first = routes[0];
  const variantOptions = first.variants.map((v) => `<option value="${escapeHtml(v.id)}">${escapeHtml(v.label ?? '')}</option>`).join('');
  const bcvLine = latest
    ? `Se compara contra la tasa BCV de ${formatNumber(latest.rate)} Bs por USD (fecha valor ${escapeHtml(formatDate(latest.value_date))}).`
    : 'Sin tasa BCV disponible: no se mostrará la diferencia contra la tasa oficial.';
  return `<section class="calc" id="calculadora" aria-labelledby="calc-titulo">
<h2 id="calc-titulo">¿Cuánto te llega en bolívares?</h2>
<form id="calc-form" novalidate>
<div class="campo"><label for="monto">Monto que te pagan (USD)</label><input id="monto" name="monto" type="text" inputmode="decimal" autocomplete="off" value="100"></div>
<div class="campo"><label for="ruta">Ruta de cobro</label><select id="ruta" name="ruta">${options}</select></div>
<div class="campo" id="variante-campo"${first.variants.length > 1 ? '' : ' hidden'}><label for="variante" id="variante-label">${escapeHtml(first.variantLabel ?? 'Origen del pago')}</label><select id="variante" name="variante">${variantOptions}</select></div>
<div class="campo"><label for="tasa-usuario" id="tasa-label">${escapeHtml(first.rateLabel)}</label><input id="tasa-usuario" name="tasa" type="text" inputmode="decimal" autocomplete="off" placeholder="Ej.: 1000,00" aria-describedby="tasa-ayuda tasa-eco"><p id="tasa-eco" class="ayuda" aria-live="polite"></p><p id="tasa-ayuda" class="ayuda">Escríbela tú: es la tasa que te ofrece la otra persona o la plataforma. Cobro Claro no publica ni consulta tasas entre particulares. Puedes usar punto o coma: “1.050” se lee como mil cincuenta y “947,40” como novecientos cuarenta y siete con cuarenta.</p></div>
<fieldset><legend>Comisiones de la ruta</legend><p class="ayuda">Las comisiones con fuente vienen precargadas y enlazan a ella. Las demás vienen en 0 y dicen “sin confirmar”. Puedes cambiar cualquier valor por el que te muestre tu cuenta: porcentaje sobre lo que queda y monto fijo en USD.</p><div id="pasos"></div></fieldset>
</form>
<div id="resultado" aria-live="polite"></div>
<p class="ayuda">${bcvLine} El cálculo se hace en tu navegador: no se envía ni se guarda nada.</p>
<noscript><p>La calculadora necesita JavaScript. Fórmula: neto = monto − comisiones (en orden); bolívares = neto × tasa; tasa efectiva = bolívares ÷ monto.</p></noscript>
<script type="application/json" id="cc-data">${jsonForScript(calculatorData({ latest, routes }))}</script>
</section>`;
}

export function historyTable(history, limit = 30) {
  const rows = [...history.entries].reverse().slice(0, limit);
  if (!rows.length) return '<p>Todavía no hay historial.</p>';
  const body = rows
    .map((e) => `<tr><td>${timeTag(e.value_date)}</td><td class="n">${formatNumber(e.rate, 2, 8)}</td><td>${escapeHtml(e.source)}</td></tr>`)
    .join('\n');
  return `<div class="tabla"><table>
<caption>Últimos ${rows.length} valores (más reciente primero)</caption>
<thead><tr><th scope="col">Fecha valor</th><th scope="col">Bs por USD</th><th scope="col">Fuente</th></tr></thead>
<tbody>
${body}
</tbody>
</table></div>`;
}

export function historyChart(history, limit = 60) {
  const pts = history.entries.slice(-limit);
  if (pts.length < 2) return '';
  const w = 600;
  const h = 160;
  const pad = 8;
  const rates = pts.map((p) => p.rate);
  const min = Math.min(...rates);
  const max = Math.max(...rates);
  const span = max - min || 1;
  const coords = pts
    .map((p, i) => {
      const x = pad + (i * (w - 2 * pad)) / (pts.length - 1);
      const y = h - pad - ((p.rate - min) * (h - 2 * pad)) / span;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const first = pts[0];
  const last = pts[pts.length - 1];
  const label = `Evolución de la tasa BCV: de ${formatNumber(first.rate)} Bs (${formatDate(first.value_date)}) a ${formatNumber(last.rate)} Bs (${formatDate(last.value_date)}).`;
  return `<figure class="grafico"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${escapeHtml(label)}" preserveAspectRatio="none"><polyline fill="none" stroke="currentColor" stroke-width="2" points="${coords}"/></svg><figcaption>${escapeHtml(label)}</figcaption></figure>`;
}

function sourceLine(source, verified, unknown = '(fuente: sin confirmar)') {
  if (!source) return `<span class="sin-confirmar">${escapeHtml(unknown)}</span>`;
  const date = source.date ? `fecha de la fuente: ${escapeHtml(source.date)}` : 'sin fecha publicada';
  return `<span class="fuente">Fuente: <a href="${escapeHtml(source.url)}" rel="noopener">${escapeHtml(source.label)}</a> (${date}) · verificado el ${timeTag(verified)}</span>`;
}

/** item: { value, source? } or a list of them; source is an object or a key of data.sources. */
function fact(item, verified, data) {
  const items = Array.isArray(item) ? item : [item];
  const lines = items.map((it) => {
    const source = it?.source ? sourceOf(it.source, data) : null;
    if (!source) {
      const v = it?.value && it.value !== 'sin confirmar' ? it.value : 'sin confirmar';
      return `<span class="sin-confirmar">${escapeHtml(v)}</span>`;
    }
    return `${escapeHtml(it.value)} ${sourceLine(source, verified)}`;
  });
  return lines.length > 1 ? `<ul class="datos">${lines.map((l) => `<li>${l}</li>`).join('')}</ul>` : lines[0];
}

/**
 * routes: raw routes from content/routes.json; data: the whole file (for source keys).
 * guides: content/guides.json, used to link the slugs listed in a route's "guides".
 */
export function comparison({ data, verified, base, guides = [] }) {
  return data.routes
    .map((r) => {
      const routeNotes = r.notes ?? [];
      const notes = routeNotes.length
        ? `<ul class="notas">${routeNotes.map((n) => `<li>${escapeHtml(n.text)} ${sourceLine(sourceOf(n.source, data), verified)}</li>`).join('')}</ul>`
        : '';
      const related = (r.guides ?? [])
        .map((slug) => {
          const g = guides.find((x) => x.slug === slug);
          if (!g) throw new Error(`routes.json: unknown guide "${slug}" in route ${r.id}`);
          return `<p class="guia-relacionada">Guía relacionada: <a href="${escapeHtml(base)}guias/${escapeHtml(g.slug)}/">${escapeHtml(g.title)}</a></p>\n`;
        })
        .join('');
      return `<section class="ruta" id="ruta-${escapeHtml(r.id)}" aria-labelledby="h-${escapeHtml(r.id)}">
<h2 id="h-${escapeHtml(r.id)}">${escapeHtml(r.name)}</h2>
<p>${escapeHtml(r.summary)}</p>
<div class="tabla"><table>
<caption class="sr">Datos de la ruta ${escapeHtml(r.name)}</caption>
<tbody>
<tr><th scope="row">Comisiones</th><td>${fact(r.facts.fees, verified, data)}</td></tr>
<tr><th scope="row">Límites</th><td>${fact(r.facts.limits, verified, data)}</td></tr>
<tr><th scope="row">Tiempo de acreditación</th><td>${fact(r.facts.payout, verified, data)}</td></tr>
<tr><th scope="row">Venezuela</th><td>${fact(r.facts.venezuela, verified, data)}</td></tr>
</tbody>
</table></div>
${notes}
${related}<p><a href="${escapeHtml(base)}calculadora-cobro/?ruta=${escapeHtml(r.id)}">Calcular esta ruta con tus comisiones</a></p>
</section>`;
    })
    .join('\n');
}

/** Payout fees of the origin platforms (Contra, Deel), one table per platform. */
export function payoutsTable({ data, verified }) {
  const blocks = resolvePayouts(data)
    .map((p) => {
      const rows = p.items
        .map((i) => `<tr><td>${escapeHtml(i.label)}</td><td class="n">${escapeHtml(i.display)}</td></tr>`)
        .join('\n');
      const notes = p.items.filter((i) => i.note).map((i) => `<p class="meta">${escapeHtml(i.label)}: ${escapeHtml(i.note)}</p>`).join('');
      return `<h3>${escapeHtml(p.platform)}</h3>
<div class="tabla"><table>
<caption>Comisiones de retiro de ${escapeHtml(p.platform)}</caption>
<thead><tr><th scope="col">Retiro</th><th scope="col">Comisión</th></tr></thead>
<tbody>
${rows}
</tbody>
</table></div>
${notes}<p>${sourceLine(p.source, verified, 'Fuente: sin confirmar')}</p>`;
    })
    .join('\n');
  return `<section class="retiros" aria-labelledby="retiros-titulo">
<h2 id="retiros-titulo">Comisiones de retiro de las plataformas de origen</h2>
<p>Si cobras por una plataforma para freelancers, su retiro es el primer paso de la ruta. La calculadora usa estos valores cuando eliges Contra o Deel como origen.</p>
${blocks}
</section>`;
}

const isText = (v) => typeof v === 'string' && v.trim() !== '';

/** Checks the optional "faq" list of a guide: [{ q, a, source?: { label, url } }]. */
export function validateFaq(faq, where) {
  if (faq === undefined) return;
  if (!Array.isArray(faq)) throw new Error(`${where}: faq must be a list`);
  faq.forEach((item, i) => {
    if (!item || !isText(item.q) || !isText(item.a)) throw new Error(`${where}: faq entry ${i + 1} needs a question (q) and an answer (a)`);
    if (item.source !== undefined && (!item.source || !isText(item.source.label) || !/^https:\/\//.test(item.source.url ?? ''))) {
      throw new Error(`${where}: faq entry ${i + 1} source needs a label and an https:// url`);
    }
  });
}

/** Visible FAQ block of a guide; the same text feeds faqJsonLd so both always match. */
export function faqSection(faq = []) {
  if (!faq.length) return '';
  const items = faq
    .map((f) => {
      const src = f.source ? ` <span class="fuente">Fuente: <a href="${escapeHtml(f.source.url)}" rel="noopener">${escapeHtml(f.source.label)}</a></span>` : '';
      return `<h3>${escapeHtml(f.q)}</h3>\n<p>${escapeHtml(f.a)}${src}</p>`;
    })
    .join('\n');
  return `<section class="faq" aria-labelledby="faq-titulo">\n<h2 id="faq-titulo">Preguntas frecuentes</h2>\n${items}\n</section>`;
}

/** schema.org FAQPage for the same entries (plain text, as shown on the page). */
export function faqJsonLd(faq) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: 'es',
    mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
}

export function guideList(guides, base) {
  return `<ul class="lista-guias">
${guides
  .map(
    (g) =>
      `<li><h2><a href="${escapeHtml(base)}guias/${escapeHtml(g.slug)}/">${escapeHtml(g.title)}</a></h2><p>${escapeHtml(g.description)}</p><p class="meta">Actualizada: ${timeTag(g.dateModified)}</p></li>`,
  )
  .join('\n')}
</ul>`;
}
