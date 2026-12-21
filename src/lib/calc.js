// Cash-out math shared by the build (tests) and the browser (copied to dist/assets/calc.js).
// No imports and no network: it only turns visitor inputs into numbers.

// "1.000.000": a first group of 1-3 digits (not starting with 0), then groups of exactly 3.
function validGroups(text, sep) {
  const parts = text.split(sep);
  if (parts.length === 1) return /^\d+$/.test(text);
  return /^[1-9]\d{0,2}$/.test(parts[0]) && parts.slice(1).every((p) => /^\d{3}$/.test(p));
}

/**
 * Parses numbers typed by Venezuelan visitors.
 * - Both separators: the last one is the decimal one ("1.050,25", "1,050.25").
 * - One separator, repeated: thousands ("1.000.000").
 * - One separator, once, followed by exactly three digits and nothing else, after 1-3
 *   leading digits that do not start with 0: thousands ("1.050", "1,050").
 * - Otherwise one separator is the decimal one ("947,40", "1.5", "0,99", "0.500").
 */
export function parseDecimal(input) {
  const s = String(input ?? '').trim().replace(/\s/g, '');
  if (!/^-?[\d.,]+$/.test(s) || !/\d/.test(s)) return NaN;
  const negative = s.startsWith('-');
  const body = negative ? s.slice(1) : s;
  if (body.includes('-')) return NaN;
  const lastComma = body.lastIndexOf(',');
  const lastDot = body.lastIndexOf('.');
  let intPart;
  let decPart = '';
  if (lastComma !== -1 && lastDot !== -1) {
    const decSep = lastComma > lastDot ? ',' : '.';
    const thouSep = decSep === ',' ? '.' : ',';
    const idx = body.lastIndexOf(decSep);
    intPart = body.slice(0, idx);
    decPart = body.slice(idx + 1);
    if (!/^\d+$/.test(decPart) || !validGroups(intPart, thouSep)) return NaN;
    intPart = intPart.split(thouSep).join('');
  } else if (lastComma === -1 && lastDot === -1) {
    intPart = body;
  } else {
    const sep = lastComma !== -1 ? ',' : '.';
    const parts = body.split(sep);
    if (parts.length > 2) {
      if (!validGroups(body, sep)) return NaN;
      intPart = parts.join('');
    } else if (parts[1].length === 3 && /^[1-9]\d{0,2}$/.test(parts[0])) {
      intPart = parts[0] + parts[1];
    } else {
      intPart = parts[0] || '0';
      decPart = parts[1];
    }
  }
  const value = Number(decPart ? `${intPart}.${decPart}` : intPart);
  return negative ? -value : value;
}

const echoFormat = new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 4 });

/** Text shown next to the rate input so the visitor can check how the rate was read. */
export function describeRate(text) {
  if (!String(text ?? '').trim()) return '';
  const n = parseDecimal(text);
  if (Number.isNaN(n)) return 'No se entiende la tasa escrita: usa solo números, con punto o coma.';
  if (n <= 0) return 'La tasa debe ser mayor que cero.';
  return `Se interpreta como ${echoFormat.format(n)} Bs por USD`;
}

/** Rounds to 2 decimals, half away from zero, without binary float surprises (1.005 -> 1.01). */
export function round2(x) {
  if (!Number.isFinite(x)) return x;
  const sign = x < 0 ? -1 : 1;
  const abs = Math.abs(x);
  const str = String(abs);
  const rounded = str.includes('e') ? Math.round(abs * 100) / 100 : Number(Math.round(Number(str + 'e2')) + 'e-2');
  return sign * rounded || 0;
}

const valid = (n) => typeof n === 'number' && Number.isFinite(n);

/**
 * steps: [{ label, percent, fixed, min?, enabled? }] applied in order to the remaining USD.
 * min (USD, optional): the fee is the larger of percent + fixed and this minimum.
 * A step with enabled === false (an optional step left off) charges nothing and is marked skipped.
 * userRate: bolívares per USD typed by the visitor. bcvRate: official rate or null.
 */
export function computeCashout({ amountUsd, steps = [], userRate, bcvRate = null }) {
  if (!valid(amountUsd) || amountUsd <= 0) return { ok: false, error: 'Escribe un monto en dólares mayor que cero.' };
  if (!valid(userRate) || userRate <= 0) return { ok: false, error: 'Escribe la tasa que te ofrecen, en bolívares por dólar.' };
  for (const s of steps) {
    if (!valid(s.percent) || s.percent < 0 || s.percent > 100) {
      return { ok: false, error: `La comisión porcentual de “${s.label}” debe estar entre 0 y 100.` };
    }
    if (!valid(s.fixed) || s.fixed < 0) return { ok: false, error: `La comisión fija de “${s.label}” no puede ser negativa.` };
    if (s.min !== undefined && (!valid(s.min) || s.min < 0)) {
      return { ok: false, error: `La comisión mínima de “${s.label}” no puede ser negativa.` };
    }
  }

  const gross = round2(amountUsd);
  let net = gross;
  const outSteps = steps.map((s) => {
    const skipped = s.enabled === false;
    let fee = skipped ? 0 : round2((net * s.percent) / 100 + s.fixed);
    if (!skipped && s.min !== undefined && fee < s.min) fee = round2(s.min);
    if (fee > net) fee = net;
    net = round2(net - fee);
    return { label: s.label, percent: s.percent, fixed: s.fixed, fee, net, skipped };
  });

  const bolivares = round2(net * userRate);
  const rawEffective = bolivares / gross;
  const hasBcv = valid(bcvRate) && bcvRate > 0;
  const bolivaresAtBcv = hasBcv ? round2(gross * bcvRate) : null;

  return {
    ok: true,
    gross,
    steps: outSteps,
    netUsd: net,
    totalFees: round2(gross - net),
    userRate,
    bolivares,
    effectiveRate: round2(rawEffective),
    bcvRate: hasBcv ? bcvRate : null,
    bolivaresAtBcv,
    diffBolivares: hasBcv ? round2(bolivares - bolivaresAtBcv) : null,
    diffRate: hasBcv ? round2(rawEffective - bcvRate) : null,
    diffPercent: hasBcv ? round2((rawEffective / bcvRate - 1) * 100) : null,
  };
}
