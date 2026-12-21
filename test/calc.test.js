import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.js';
import { parseDecimal, round2, computeCashout, describeRate } from '../src/lib/calc.js';
import { resolveRoutes } from '../src/lib/routes.js';

const data = JSON.parse(readFileSync(join(ROOT, 'content', 'routes.json'), 'utf8'));
const routes = resolveRoutes(data);
const BCV = 947.4028;
const asInput = (steps) => steps.map((s) => ({ label: s.label, percent: s.percent, fixed: s.fixed, enabled: s.enabled, ...(s.min !== undefined ? { min: s.min } : {}) }));
const variant = (routeId, variantId) => routes.find((r) => r.id === routeId).variants.find((v) => v.id === variantId);

// Fee values below are arbitrary test inputs, not claims about any platform (all steps enabled).
const cases = {
  'paypal-airtm': {
    amount: 100, rate: 1100, fees: [[5.4, 0.3], [0, 0], [2, 0], [1, 0], [0.5, 0.2], [0, 0.1]],
    fee: [5.7, 0, 1.89, 0.92, 0.66, 0.1], net: [94.3, 94.3, 92.41, 91.49, 90.83, 90.73],
    bolivares: 99803, effective: 998.03, atBcv: 94740.28, diffBs: 5062.72, diffRate: 50.63, diffPct: 5.34,
  },
  'contra-binance': {
    amount: 500, rate: 1000, fees: [[3, 0], [0, 1], [0.5, 0]],
    fee: [15, 1, 2.42], net: [485, 484, 481.58],
    bolivares: 481580, effective: 963.16, atBcv: 473701.4, diffBs: 7878.6, diffRate: 15.76, diffPct: 1.66,
  },
  payoneer: {
    amount: 250, rate: 900, fees: [[1, 0], [2, 3], [0, 0], [0, 0]],
    fee: [2.5, 7.95, 0, 0], net: [247.5, 239.55, 239.55, 239.55],
    bolivares: 215595, effective: 862.38, atBcv: 236850.7, diffBs: -21255.7, diffRate: -85.02, diffPct: -8.97,
  },
  zinli: {
    amount: 50, rate: 980, fees: [[0, 0.99], [1.5, 0]],
    fee: [0.99, 0.74], net: [49.01, 48.27],
    bolivares: 47304.6, effective: 946.09, atBcv: 47370.14, diffBs: -65.54, diffRate: -1.31, diffPct: -0.14,
  },
  airtm: {
    amount: 200, rate: 1000, fees: [[2.5, 0], [1, 0.5], [0.5, 0]],
    fee: [5, 2.45, 0.96], net: [195, 192.55, 191.59],
    bolivares: 191590, effective: 957.95, atBcv: 189480.56, diffBs: 2109.44, diffRate: 10.55, diffPct: 1.11,
  },
};

// Sourced defaults (research 03, 05 and 07), USD 100 at a typed rate of 1000 Bs per USD, optional
// steps at their default state (PayPal FX off, Zinli card top-up on).
const defaults = {
  'paypal-airtm/directo': { net: 92.2, bs: 92200, eff: 922, diffRate: -25.4, diffPct: -2.68 },
  'paypal-airtm/contra': { net: 95.84, bs: 95840, eff: 958.4, diffRate: 11, diffPct: 1.16 },
  'paypal-airtm/deel': { net: 95.35, bs: 95350, eff: 953.5, diffRate: 6.1, diffPct: 0.64 },
  'contra-binance/contra-gratis': { net: 98, bs: 98000, eff: 980, diffRate: 32.6, diffPct: 3.44 },
  'contra-binance/contra-pro': { net: 99, bs: 99000, eff: 990, diffRate: 42.6, diffPct: 4.5 },
  'contra-binance/deel': { net: 98.5, bs: 98500, eff: 985, diffRate: 37.6, diffPct: 3.97 },
  'payoneer/directo': { net: 94.09, bs: 94090, eff: 940.9, diffRate: -6.5, diffPct: -0.69 },
  'payoneer/contra': { net: 92.19, bs: 92190, eff: 921.9, diffRate: -25.5, diffPct: -2.69 },
  'payoneer/deel': { net: 94.09, bs: 94090, eff: 940.9, diffRate: -6.5, diffPct: -0.69 },
  'zinli/zinli-a-zinli': { net: 96.25, bs: 96250, eff: 962.5, diffRate: 15.1, diffPct: 1.59 },
  'zinli/mercantil': { net: 92.4, bs: 92400, eff: 924, diffRate: -23.4, diffPct: -2.47 },
  'zinli/cajero': { net: 91.44, bs: 91440, eff: 914.4, diffRate: -33, diffPct: -3.48 },
  'zinli/tarjeta': { net: 93.84, bs: 93840, eff: 938.4, diffRate: -9, diffPct: -0.95 },
  'airtm/base': { net: 99, bs: 99000, eff: 990, diffRate: 42.6, diffPct: 4.5 },
};

test('every route has a calculator test case', () => {
  assert.deepEqual(routes.map((r) => r.id).sort(), Object.keys(cases).sort());
});

for (const route of routes) {
  test('calculator math for route ' + route.id, () => {
    const c = cases[route.id];
    const base = route.variants[0].steps;
    assert.equal(c.fees.length, base.length, 'one fee pair per step');
    const steps = base.map((s, i) => ({ label: s.label, percent: c.fees[i][0], fixed: c.fees[i][1], enabled: true }));
    const r = computeCashout({ amountUsd: c.amount, steps, userRate: c.rate, bcvRate: BCV });
    assert.equal(r.ok, true);
    assert.equal(r.gross, c.amount);
    assert.deepEqual(r.steps.map((s) => s.fee), c.fee);
    assert.deepEqual(r.steps.map((s) => s.net), c.net);
    assert.deepEqual(r.steps.map((s) => s.label), base.map((s) => s.label));
    assert.equal(r.netUsd, c.net[c.net.length - 1]);
    assert.equal(r.totalFees, round2(c.amount - r.netUsd));
    assert.equal(r.bolivares, c.bolivares);
    assert.equal(r.effectiveRate, c.effective);
    assert.equal(r.bolivaresAtBcv, c.atBcv);
    assert.equal(r.diffBolivares, c.diffBs);
    assert.equal(r.diffRate, c.diffRate);
    assert.equal(r.diffPercent, c.diffPct);
  });
}

test('every route and origin/plan has a default-fee case', () => {
  const combos = routes.flatMap((r) => r.variants.map((v) => r.id + '/' + v.id)).sort();
  assert.deepEqual(combos, Object.keys(defaults).sort());
});

for (const [key, d] of Object.entries(defaults)) {
  test('default sourced fees for ' + key, () => {
    const [routeId, variantId] = key.split('/');
    const r = computeCashout({ amountUsd: 100, steps: asInput(variant(routeId, variantId).steps), userRate: 1000, bcvRate: BCV });
    assert.equal(r.ok, true);
    assert.equal(r.netUsd, d.net);
    assert.equal(r.bolivares, d.bs);
    assert.equal(r.effectiveRate, d.eff);
    assert.equal(r.diffRate, d.diffRate);
    assert.equal(r.diffPercent, d.diffPct);
    assert.equal(r.bolivaresAtBcv, 94740.28);
    assert.equal(r.diffBolivares, round2(d.bs - 94740.28));
  });
}

test('PayPal direct: 5,40 % + 0,30 by default; the 3,5 % FX step is optional and starts off', () => {
  const v = variant('paypal-airtm', 'directo');
  const off = computeCashout({ amountUsd: 100, steps: asInput(v.steps), userRate: 1000, bcvRate: BCV });
  assert.deepEqual(off.steps.map((s) => s.fee), [5.7, 0, 0, 1.17, 0.93, 0]);
  assert.equal(off.steps[1].skipped, true);
  assert.equal(off.steps[0].skipped, false);
  const on = computeCashout({
    amountUsd: 100,
    steps: asInput(v.steps).map((s, i) => (i === 1 ? { ...s, enabled: true } : s)),
    userRate: 1000, bcvRate: BCV,
  });
  assert.deepEqual(on.steps.map((s) => s.fee), [5.7, 3.3, 0, 1.16, 0.9, 0]);
  assert.equal(on.netUsd, 88.94);
  assert.equal(on.bolivares, 88940);
  assert.equal(on.effectiveRate, 889.4);
  assert.equal(on.diffRate, -58);
  assert.equal(on.diffPercent, -6.12);
});

test('a step minimum charges the larger of the computed fee and the minimum', () => {
  const run = (amountUsd, step) => computeCashout({ amountUsd, steps: [{ label: 'a', ...step }], userRate: 1000, bcvRate: BCV });
  // 2,5 % of 50 = 1,25 < 2 -> 2; 2,5 % of 100 = 2,50 > 2 -> 2,50
  assert.equal(run(50, { percent: 2.5, fixed: 0, min: 2 }).steps[0].fee, 2);
  assert.equal(run(100, { percent: 2.5, fixed: 0, min: 2 }).steps[0].fee, 2.5);
  // 5 % with a 1,50 minimum equals "1,50 below 30 USD, 5 % above"
  assert.equal(run(20, { percent: 5, fixed: 0, min: 1.5 }).steps[0].fee, 1.5);
  assert.equal(run(30, { percent: 5, fixed: 0, min: 1.5 }).steps[0].fee, 1.5);
  assert.equal(run(40, { percent: 5, fixed: 0, min: 1.5 }).steps[0].fee, 2);
  // the minimum never exceeds what is left
  const small = run(1, { percent: 5, fixed: 0, min: 1.5 });
  assert.deepEqual([small.steps[0].fee, small.netUsd], [1, 0]);
  // a skipped optional step charges nothing, minimum included
  assert.equal(run(50, { percent: 2.5, fixed: 0, min: 2, enabled: false }).steps[0].fee, 0);
  // no minimum: unchanged behavior
  assert.equal(run(50, { percent: 2.5, fixed: 0 }).steps[0].fee, 1.25);
});

test('a negative or invalid step minimum returns ok:false', () => {
  for (const min of [-1, NaN]) {
    const r = computeCashout({ amountUsd: 10, steps: [{ label: 'a', percent: 1, fixed: 0, min }], userRate: 1000, bcvRate: BCV });
    assert.equal(r.ok, false, String(min));
    assert.match(r.error, /mínim/);
  }
});

test('Zinli defaults: card top-up 3,75 % then the exit fee, with the source minimums', () => {
  const steps = (id) => asInput(variant('zinli', id).steps);
  const card50 = computeCashout({ amountUsd: 50, steps: steps('tarjeta'), userRate: 1000, bcvRate: BCV });
  assert.deepEqual(card50.steps.map((s) => s.fee), [1.88, 2]);
  assert.equal(card50.netUsd, 46.12);
  const atm20 = computeCashout({ amountUsd: 20, steps: steps('cajero'), userRate: 1000, bcvRate: BCV });
  assert.deepEqual(atm20.steps.map((s) => s.fee), [0.75, 1.5]);
  assert.equal(atm20.netUsd, 17.75);
  const noTopUp = computeCashout({ amountUsd: 100, steps: steps('mercantil').map((s, i) => (i === 0 ? { ...s, enabled: false } : s)), userRate: 1000, bcvRate: BCV });
  assert.deepEqual(noTopUp.steps.map((s) => s.fee), [0, 4]);
  assert.equal(noTopUp.netUsd, 96);
});

test('Airtm default: cashier margin starts at 1 %, the low end of the 1-5 % range', () => {
  const r = computeCashout({ amountUsd: 300, steps: asInput(variant('airtm', 'base').steps), userRate: 1000, bcvRate: BCV });
  assert.deepEqual(r.steps.map((s) => s.fee), [0, 3, 0]);
  assert.equal(r.netUsd, 297);
  assert.equal(r.bolivares, 297000);
});

test('switching the Contra plan changes the payout fee (free 2 %, Pro 1 %), Deel is 1,5 %', () => {
  const first = (id) => variant('contra-binance', id).steps[0];
  assert.equal(first('contra-gratis').percent, 2);
  assert.equal(first('contra-pro').percent, 1);
  assert.equal(first('deel').percent, 1.5);
  for (const id of ['contra-gratis', 'contra-pro']) {
    assert.equal(first(id).source.url, 'https://client-help.contra.com/en/articles/9708244-payout-options-for-contractors');
    assert.equal(first(id).source.date, '2026-08-06');
  }
  assert.equal(first('deel').source.url, 'https://www.deel.com/es/blog/stablecoin-cobrar-en-dolares-desde-venezuela/');
  const free = computeCashout({ amountUsd: 500, steps: asInput(variant('contra-binance', 'contra-gratis').steps), userRate: 1000, bcvRate: BCV });
  const pro = computeCashout({ amountUsd: 500, steps: asInput(variant('contra-binance', 'contra-pro').steps), userRate: 1000, bcvRate: BCV });
  assert.equal(free.netUsd, 490);
  assert.equal(pro.netUsd, 495);
  assert.equal(round2(pro.bolivares - free.bolivares), 5000);
});

test('round2 rounds half away from zero despite binary floats', () => {
  assert.equal(round2(1.005), 1.01);
  assert.equal(round2(2.675), 2.68);
  assert.equal(round2(-1.005), -1.01);
  assert.equal(round2(0.73515), 0.74);
  assert.equal(round2(10), 10);
});

test('a fee larger than the remaining amount is capped at zero net', () => {
  const r = computeCashout({ amountUsd: 5, steps: [{ label: 'a', percent: 0, fixed: 10 }], userRate: 1000, bcvRate: BCV });
  assert.equal(r.ok, true);
  assert.equal(r.steps[0].fee, 5);
  assert.equal(r.netUsd, 0);
  assert.equal(r.bolivares, 0);
});

test('without a BCV rate the difference fields are null', () => {
  const r = computeCashout({ amountUsd: 10, steps: [], userRate: 1000, bcvRate: null });
  assert.equal(r.ok, true);
  assert.equal(r.bolivares, 10000);
  assert.equal(r.diffRate, null);
  assert.equal(r.diffPercent, null);
  assert.equal(r.bolivaresAtBcv, null);
});

test('invalid inputs return ok:false with a Spanish message', () => {
  const bad = [
    { amountUsd: 0, steps: [], userRate: 1000 },
    { amountUsd: NaN, steps: [], userRate: 1000 },
    { amountUsd: 10, steps: [], userRate: 0 },
    { amountUsd: 10, steps: [], userRate: NaN },
    { amountUsd: 10, steps: [{ label: 'a', percent: 101, fixed: 0 }], userRate: 1000 },
    { amountUsd: 10, steps: [{ label: 'a', percent: 0, fixed: -1 }], userRate: 1000 },
  ];
  for (const input of bad) {
    const r = computeCashout({ bcvRate: BCV, ...input });
    assert.equal(r.ok, false, JSON.stringify(input));
    assert.match(r.error, /[a-záéíóú]/);
  }
});

test('parseDecimal accepts comma or dot decimals and thousands separators', () => {
  assert.equal(parseDecimal('947,40'), 947.4);
  assert.equal(parseDecimal('1.011,45'), 1011.45);
  assert.equal(parseDecimal('1,011.45'), 1011.45);
  assert.equal(parseDecimal(' 100 '), 100);
  assert.equal(parseDecimal('12.5'), 12.5);
  assert.ok(Number.isNaN(parseDecimal('')));
  assert.ok(Number.isNaN(parseDecimal('abc')));
});

test('parseDecimal: a single separator followed by exactly three digits is a thousands separator', () => {
  assert.equal(parseDecimal('1.000'), 1000);
  assert.equal(parseDecimal('1,050'), 1050);
  assert.equal(parseDecimal('1.050'), 1050);
  assert.equal(parseDecimal('12.345'), 12345);
  assert.equal(parseDecimal('999,999'), 999999);
});

test('parseDecimal: decimals stay decimals', () => {
  assert.equal(parseDecimal('947,40'), 947.4);
  assert.equal(parseDecimal('1.5'), 1.5);
  assert.equal(parseDecimal('0,99'), 0.99);
  assert.equal(parseDecimal('0.500'), 0.5); // a leading zero is never a thousands group
  assert.equal(parseDecimal('1234.567'), 1234.567); // more than three leading digits: decimal
  assert.equal(parseDecimal('5,40'), 5.4);
  assert.equal(parseDecimal('3,5'), 3.5);
  assert.equal(parseDecimal('1,0505'), 1.0505);
});

test('parseDecimal: both separators and repeated thousands groups', () => {
  assert.equal(parseDecimal('1.050,25'), 1050.25);
  assert.equal(parseDecimal('1,050.25'), 1050.25);
  assert.equal(parseDecimal('1.000.000'), 1000000);
  assert.equal(parseDecimal('1,000,000'), 1000000);
  assert.equal(parseDecimal('1.000.000,5'), 1000000.5);
  assert.ok(Number.isNaN(parseDecimal('1.00.0')));
  assert.ok(Number.isNaN(parseDecimal('1,2,3')));
  assert.ok(Number.isNaN(parseDecimal('1.000,000.5')));
});

test('describeRate echoes the interpreted rate', () => {
  assert.equal(describeRate('1.050'), 'Se interpreta como 1.050,00 Bs por USD');
  assert.equal(describeRate('947,40'), 'Se interpreta como 947,40 Bs por USD');
  assert.equal(describeRate(''), '');
  assert.match(describeRate('abc'), /^No se entiende/);
  assert.match(describeRate('0'), /mayor que cero/);
});
