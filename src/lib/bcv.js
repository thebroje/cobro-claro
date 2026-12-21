// Parsing, validation and history logic for the official BCV USD rate.
// Pure functions only: no network and no filesystem access here.
import { caracasDate } from './dates.js';

export { caracasDate, businessDaysSince, isStale, MAX_BUSINESS_DAYS } from './dates.js';

/** Default accepted ratio between a new rate and the last stored one (BCV moves slowly). */
export const RATE_JUMP_BOUNDS = Object.freeze({ min: 0.85, max: 1.15 });

/** Reads RATE_JUMP_MIN / RATE_JUMP_MAX; invalid values fall back to the defaults with a warning. */
export function parseJumpBounds(env = {}) {
  const min = env.RATE_JUMP_MIN === undefined || env.RATE_JUMP_MIN === '' ? RATE_JUMP_BOUNDS.min : Number(env.RATE_JUMP_MIN);
  const max = env.RATE_JUMP_MAX === undefined || env.RATE_JUMP_MAX === '' ? RATE_JUMP_BOUNDS.max : Number(env.RATE_JUMP_MAX);
  if (!(Number.isFinite(min) && Number.isFinite(max) && min > 0 && min < 1 && max > 1)) {
    return {
      bounds: { ...RATE_JUMP_BOUNDS },
      warning: `invalid RATE_JUMP_MIN/RATE_JUMP_MAX (${env.RATE_JUMP_MIN ?? ''}/${env.RATE_JUMP_MAX ?? ''}); need 0 < min < 1 < max; using ${RATE_JUMP_BOUNDS.min}-${RATE_JUMP_BOUNDS.max}`,
    };
  }
  return { bounds: { min, max }, warning: null };
}

/** Parses "947,40280000" or "1.011,44722928" (dot thousands, comma decimals). */
export function parseNumberEs(text) {
  const s = String(text ?? '').trim();
  if (!/^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+(,\d+)?$/.test(s)) return NaN;
  return Number(s.replace(/\./g, '').replace(',', '.'));
}

function isIsoDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * Reads the USD rate and its "Fecha Valor" from the bcv.org.ve home page.
 * The page has one block per currency (`<div id="dolar">` for USD) holding
 * `<strong class="strong-tb">947,40280000</strong>`, followed by a
 * `Fecha Valor: <span ... content="2026-12-21T00:00:00-04:00">` line.
 */
export function parseBcvHtml(html) {
  const text = String(html ?? '');
  const block = text.match(/id=["']dolar["'][\s\S]*?<strong[^>]*>\s*([^<]+?)\s*<\/strong>/i);
  if (!block) throw new Error('BCV page: USD block not found');
  const rate = parseNumberEs(block[1]);
  if (!Number.isFinite(rate)) throw new Error('BCV page: USD rate is not a number: ' + block[1]);
  const date = text.match(/Fecha\s+Valor:?[\s\S]{0,300}?content=["'](\d{4}-\d{2}-\d{2})/i);
  if (!date) throw new Error('BCV page: Fecha Valor not found');
  return { rate, value_date: date[1] };
}

/** Reads `promedio` and `fechaActualizacion` from ve.dolarapi.com/v1/dolares/oficial. */
export function parseDolarApi(input) {
  let data = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch {
      throw new Error('dolarapi: response is not JSON');
    }
  }
  const rate = data?.promedio;
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
    throw new Error('dolarapi: promedio missing or not a positive number');
  }
  const when = new Date(data?.fechaActualizacion);
  if (Number.isNaN(when.getTime())) throw new Error('dolarapi: fechaActualizacion is not a date');
  return { rate, value_date: caracasDate(when) };
}

/** Checks a candidate {rate, value_date} against the last stored entry. */
export function validateCandidate(candidate, last, { allowJump = false, bounds = RATE_JUMP_BOUNDS } = {}) {
  const rate = candidate?.rate;
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
    return { ok: false, reason: 'rate is not a positive number' };
  }
  if (!isIsoDate(candidate.value_date)) return { ok: false, reason: 'value_date is not a valid YYYY-MM-DD date' };
  if (last && !allowJump) {
    const ratio = rate / last.rate;
    if (ratio < bounds.min || ratio > bounds.max) {
      return {
        ok: false,
        reason: `rate ${rate} is not plausible against the last value ${last.rate} (allowed ratio ${bounds.min}-${bounds.max}; set ALLOW_RATE_JUMP=1 after checking it by hand)`,
      };
    }
  }
  return { ok: true };
}

export function emptyHistory() {
  return { stale: false, stale_since: null, last_error: null, entries: [] };
}

export function normalizeHistory(raw) {
  const base = emptyHistory();
  if (!raw || typeof raw !== 'object') return base;
  return {
    stale: Boolean(raw.stale),
    stale_since: raw.stale_since ?? null,
    last_error: raw.last_error ?? null,
    entries: Array.isArray(raw.entries) ? [...raw.entries].sort((a, b) => a.value_date.localeCompare(b.value_date)) : [],
  };
}

export function latestEntry(history) {
  const entries = history?.entries ?? [];
  return entries.length ? entries[entries.length - 1] : null;
}

/** Adds an entry (one per value_date, sorted); clears the stale flag. */
export function appendEntry(history, entry) {
  const h = normalizeHistory(history);
  const wasStale = h.stale || h.stale_since !== null || h.last_error !== null;
  const idx = h.entries.findIndex((e) => e.value_date === entry.value_date);
  let changed = wasStale;
  if (idx === -1) {
    h.entries.push(entry);
    h.entries.sort((a, b) => a.value_date.localeCompare(b.value_date));
    changed = true;
  } else if (h.entries[idx].rate !== entry.rate) {
    h.entries[idx] = entry;
    changed = true;
  }
  h.stale = false;
  h.stale_since = null;
  h.last_error = null;
  return { history: h, changed };
}

/** Keeps the last good value and marks the history stale (stale_since is set once). */
export function markFailure(history, message, nowIso) {
  const h = normalizeHistory(history);
  const changed = !h.stale || h.last_error !== message;
  if (!h.stale) h.stale_since = nowIso;
  h.stale = true;
  h.last_error = message;
  return { history: h, changed };
}
