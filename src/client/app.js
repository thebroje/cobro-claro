// Browser script (copied to dist/assets/app.js). No network requests and no storage:
// it reads the data embedded in the page and the numbers the visitor types.
import { parseDecimal, computeCashout, describeRate } from './calc.js';
import { caracasDate, isStale } from './dates.js';

const nf = new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt = (n) => nf.format(n);
const signed = (n) => (n > 0 ? '+' : '') + fmt(n);

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v);
  }
  for (const c of children) node.append(c);
  return node;
}

// Stale banner: the page is static, so re-check the value date against today's date.
const banner = document.getElementById('stale-banner');
if (banner && banner.dataset.valueDate && isStale(banner.dataset.valueDate, caracasDate(new Date()))) {
  banner.hidden = false;
}

const form = document.getElementById('calc-form');
const dataNode = document.getElementById('cc-data');
if (form && dataNode) {
  const data = JSON.parse(dataNode.textContent);
  const routeSelect = document.getElementById('ruta');
  const variantField = document.getElementById('variante-campo');
  const variantSelect = document.getElementById('variante');
  const variantLabel = document.getElementById('variante-label');
  const amountInput = document.getElementById('monto');
  const rateInput = document.getElementById('tasa-usuario');
  const rateLabel = document.getElementById('tasa-label');
  const rateEcho = document.getElementById('tasa-eco');
  const stepsBox = document.getElementById('pasos');
  const out = document.getElementById('resultado');

  const wanted = new URLSearchParams(location.search).get('ruta');
  if (wanted && data.routes.some((r) => r.id === wanted)) routeSelect.value = wanted;

  const currentRoute = () => data.routes.find((r) => r.id === routeSelect.value) || data.routes[0];
  const currentVariant = () => {
    const route = currentRoute();
    return route.variants.find((v) => v.id === variantSelect.value) || route.variants[0];
  };
  const decimal = (n) => String(n).replace('.', ',');

  function renderVariants() {
    const route = currentRoute();
    variantSelect.replaceChildren(...route.variants.map((v) => el('option', { value: v.id, text: v.label || '' })));
    variantSelect.value = route.variants[0].id;
    variantField.hidden = route.variants.length < 2;
    variantLabel.textContent = route.variantLabel || 'Origen del pago';
  }

  function badge(s) {
    if (!s.source) return el('span', { class: 'etiqueta', text: 'sin confirmar' });
    const when = s.source.date ? ` (${s.source.date})` : '';
    return el('span', { class: 'etiqueta' }, 'fuente: ', el('a', { href: s.source.url, rel: 'noopener', text: s.source.label }), when);
  }

  function renderSteps() {
    const route = currentRoute();
    rateLabel.textContent = route.rateLabel;
    stepsBox.replaceChildren(
      ...currentVariant().steps.map((s, i) => {
        const pctId = `paso-${i}-pct`;
        const fixId = `paso-${i}-fijo`;
        const minId = `paso-${i}-min`;
        const box = el(
          'div',
          { class: 'paso' },
          el('p', { text: `${i + 1}. ${s.label}` }, ' ', badge(s)),
        );
        if (s.optional) {
          const toggle = el('input', { id: `paso-${i}-activo`, type: 'checkbox' });
          toggle.checked = s.enabled;
          box.append(el('div', { class: 'opcional' }, toggle, el('label', { for: `paso-${i}-activo`, text: ' Aplicar este paso (opcional)' })));
        }
        if (s.note) box.append(el('p', { class: 'ayuda', text: s.note }));
        box.append(
          el(
            'div',
            { class: 'paso-campos' },
            el('div', {}, el('label', { for: pctId, text: 'Porcentaje (%)' }), el('input', { id: pctId, type: 'text', inputmode: 'decimal', autocomplete: 'off', value: decimal(s.percent) })),
            el('div', {}, el('label', { for: fixId, text: 'Fijo (USD)' }), el('input', { id: fixId, type: 'text', inputmode: 'decimal', autocomplete: 'off', value: decimal(s.fixed) })),
            ...(s.min !== undefined
              ? [el('div', {}, el('label', { for: minId, text: 'Mínimo (USD)' }), el('input', { id: minId, type: 'text', inputmode: 'decimal', autocomplete: 'off', value: decimal(s.min) }))]
              : []),
          ),
        );
        return box;
      }),
    );
  }

  function compute() {
    const route = currentRoute();
    const steps = currentVariant().steps.map((s, i) => {
      const toggle = s.optional ? document.getElementById(`paso-${i}-activo`) : null;
      const step = {
        label: s.label,
        percent: parseDecimal(document.getElementById(`paso-${i}-pct`).value || '0'),
        fixed: parseDecimal(document.getElementById(`paso-${i}-fijo`).value || '0'),
        enabled: toggle ? toggle.checked : true,
      };
      if (s.min !== undefined) step.min = parseDecimal(document.getElementById(`paso-${i}-min`).value || '0');
      return step;
    });
    if (rateEcho) rateEcho.textContent = describeRate(rateInput.value);
    if (!rateInput.value.trim()) {
      out.replaceChildren(el('p', { class: 'ayuda', text: 'Escribe la tasa que te ofrecen para ver el resultado.' }));
      return;
    }
    const r = computeCashout({ amountUsd: parseDecimal(amountInput.value), steps, userRate: parseDecimal(rateInput.value), bcvRate: data.bcvRate });
    if (!r.ok) {
      out.replaceChildren(el('p', { class: 'stale', text: r.error }));
      return;
    }
    const rows = [el('tr', {}, el('td', { text: 'Monto cobrado' }), el('td', { class: 'n', text: '—' }), el('td', { class: 'n', text: fmt(r.gross) }))];
    for (const s of r.steps) {
      rows.push(el('tr', {}, el('td', { text: s.label }), el('td', { class: 'n', text: s.skipped ? 'no aplica' : '−' + fmt(s.fee) }), el('td', { class: 'n', text: fmt(s.net) })));
    }
    const table = el(
      'div',
      { class: 'tabla' },
      el(
        'table',
        {},
        el('caption', { text: `Paso a paso: ${route.name}${currentVariant().label ? ' (' + currentVariant().label + ')' : ''}` }),
        el('thead', {}, el('tr', {}, el('th', { scope: 'col', text: 'Paso' }), el('th', { scope: 'col', text: 'Comisión (USD)' }), el('th', { scope: 'col', text: 'Te queda (USD)' }))),
        el('tbody', {}, ...rows),
      ),
    );
    const dl = el('dl', { class: 'resumen' });
    const add = (term, desc) => dl.append(el('dt', { text: term }), el('dd', { text: desc }));
    add('Neto en dólares', `${fmt(r.netUsd)} USD (comisiones: ${fmt(r.totalFees)} USD)`);
    add('Bolívares que recibes', `${fmt(r.bolivares)} Bs a ${fmt(r.userRate)} Bs por USD`);
    add('Tasa efectiva', `${fmt(r.effectiveRate)} Bs por cada USD cobrado`);
    if (r.bcvRate !== null) {
      add('Diferencia contra la tasa BCV', `${signed(r.diffRate)} Bs por USD (${signed(r.diffPercent)} %); a la tasa BCV de ${fmt(r.bcvRate)} serían ${fmt(r.bolivaresAtBcv)} Bs (${signed(r.diffBolivares)} Bs)`);
    }
    out.replaceChildren(table, dl);
  }

  renderVariants();
  renderSteps();
  routeSelect.addEventListener('change', () => { renderVariants(); renderSteps(); compute(); });
  variantSelect.addEventListener('change', () => { renderSteps(); compute(); });
  form.addEventListener('input', (e) => { if (e.target !== routeSelect && e.target !== variantSelect) compute(); });
  form.addEventListener('change', (e) => { if (e.target.type === 'checkbox') compute(); });
  form.addEventListener('submit', (e) => { e.preventDefault(); compute(); });
  compute();
}
