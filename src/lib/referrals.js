// Referral links from config/referrals.json. A link renders only when its value is set,
// always next to a disclosure line and with rel="sponsored noopener".
import { escapeHtml } from './html.js';

export const PLATFORMS = [
  { key: 'binance', label: 'Binance' },
  { key: 'okx', label: 'OKX' },
  { key: 'bybit', label: 'Bybit' },
  { key: 'bitget', label: 'Bitget' },
  { key: 'airtm', label: 'Airtm' },
  { key: 'contra', label: 'Contra' },
];

const KEYS = new Set(PLATFORMS.map((p) => p.key));

/** Returns { key: url | '' } for every platform; throws on unknown keys or non-https values. */
export function validateReferrals(config) {
  const out = Object.fromEntries(PLATFORMS.map((p) => [p.key, '']));
  for (const [key, value] of Object.entries(config ?? {})) {
    if (!KEYS.has(key)) throw new Error(`referrals: unknown platform "${key}" (allowed: ${[...KEYS].join(', ')})`);
    const v = typeof value === 'string' ? value.trim() : value;
    if (v === '' || v === null || v === undefined) continue;
    let url;
    try {
      url = new URL(v);
    } catch {
      throw new Error(`referrals: "${key}" is not a valid URL`);
    }
    if (url.protocol !== 'https:') throw new Error(`referrals: "${key}" must be an https:// URL`);
    out[key] = url.href;
  }
  return out;
}

export function activeReferrals(referrals) {
  return PLATFORMS.filter((p) => referrals[p.key]);
}

export const DISCLOSURE =
  'Enlace de referido: si te registras con él, Cobro Claro puede recibir una recompensa de la plataforma, sin costo extra para ti. Verifica antes que la plataforma esté disponible para ti.';

/** "Programas de referido activos: Binance y Bybit." or the no-links sentence. */
export function renderActivePrograms(referrals) {
  const labels = activeReferrals(referrals).map((p) => p.label);
  if (!labels.length) return '<p class="activos">Hoy el sitio no tiene enlaces de referido activos.</p>';
  const list = labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(', ')} y ${labels[labels.length - 1]}`;
  return `<p class="activos">Programas de referido activos: ${escapeHtml(list)}.</p>`;
}

/** Empty string when no link is configured. */
export function renderReferrals(referrals, { base = '/' } = {}) {
  const active = activeReferrals(referrals);
  if (!active.length) return '';
  const items = active
    .map(
      (p) =>
        `<li><a href="${escapeHtml(referrals[p.key])}" rel="sponsored noopener" target="_blank">${escapeHtml(p.label)}</a> <span class="divulga">${escapeHtml(DISCLOSURE)}</span></li>`,
    )
    .join('\n');
  return `<section class="referidos" aria-labelledby="referidos-titulo">
<h2 id="referidos-titulo">Enlaces de referido</h2>
<p>Estos enlaces no cambian los datos de esta página. <a href="${escapeHtml(base)}divulgacion/">Cómo se financia el sitio</a>.</p>
<ul>
${items}
</ul>
</section>`;
}
