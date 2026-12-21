// HTML and formatting helpers for the build (Node only).

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** JSON safe to embed inside a <script> element. */
export function jsonForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function formatNumber(n, minDecimals = 2, maxDecimals = minDecimals) {
  return new Intl.NumberFormat('es-VE', { minimumFractionDigits: minDecimals, maximumFractionDigits: maxDecimals }).format(n);
}

/** "2026-12-21" -> "lunes, 21 de diciembre de 2026" */
export function formatDateLong(isoDate) {
  return new Intl.DateTimeFormat('es-VE', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(isoDate + 'T00:00:00Z'));
}

/** "2026-12-21" -> "21 de diciembre de 2026" */
export function formatDate(isoDate) {
  return new Intl.DateTimeFormat('es-VE', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(isoDate + 'T00:00:00Z'));
}

/** ISO instant -> "19 de diciembre de 2026 a las 5:30 p. m." in Venezuelan time. */
export function formatDateTimeCaracas(iso) {
  return new Intl.DateTimeFormat('es-VE', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Caracas' }).format(new Date(iso));
}

export function timeTag(isoDate, text = formatDate(isoDate)) {
  return `<time datetime="${escapeHtml(isoDate)}">${escapeHtml(text)}</time>`;
}
