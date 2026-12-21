import test from 'node:test';
import assert from 'node:assert/strict';
import { comparison, payoutsTable, faqSection, faqJsonLd, validateFaq } from '../src/lib/widgets.js';

const route = (extra = {}) => ({
  id: 'r1', name: 'Ruta', summary: 'Resumen', rateLabel: 'Tasa', steps: [],
  facts: { fees: { value: 'sin confirmar' }, limits: { value: 'sin confirmar' }, payout: { value: 'sin confirmar' }, venezuela: { value: 'sin confirmar' } },
  ...extra,
});

test('a route without notes builds', () => {
  const html = comparison({ data: { sources: {}, routes: [route()] }, verified: '2026-12-21', base: '/' });
  assert.match(html, /<h2 id="h-r1">Ruta<\/h2>/);
  assert.doesNotMatch(html, /class="notas"/);
});

test('a note without a source renders "sin confirmar" instead of crashing', () => {
  const html = comparison({ data: { sources: {}, routes: [route({ notes: [{ text: 'Dato sin fuente.' }] })] }, verified: '2026-12-21', base: '/' });
  assert.match(html, /<li>Dato sin fuente\. <span class="sin-confirmar">\(fuente: sin confirmar\)<\/span><\/li>/);
  assert.doesNotMatch(html, /class="fuente"/);
});

test('a route with related guides links each one by title; an unknown guide slug fails loudly', () => {
  const guides = [{ slug: 'g1', title: 'Guía <uno>' }];
  const html = comparison({ data: { sources: {}, routes: [route({ guides: ['g1'] })] }, verified: '2026-12-21', base: '/cc/', guides });
  assert.match(html, /<p class="guia-relacionada">Guía relacionada: <a href="\/cc\/guias\/g1\/">Guía &lt;uno&gt;<\/a><\/p>/);
  const none = comparison({ data: { sources: {}, routes: [route()] }, verified: '2026-12-21', base: '/cc/', guides });
  assert.doesNotMatch(none, /guia-relacionada/);
  assert.throws(() => comparison({ data: { sources: {}, routes: [route({ guides: ['nope'] })] }, verified: '2026-12-21', base: '/', guides }), /nope/);
});

const FAQ = [
  { q: '¿Pregunta <uno>?', a: 'Respuesta "uno".', source: { label: 'Fuente A', url: 'https://a.example/x' } },
  { q: '¿Pregunta dos?', a: 'Respuesta dos.' },
];

test('faqSection renders every question and answer escaped, with its source link', () => {
  const html = faqSection(FAQ);
  assert.match(html, /<section class="faq" aria-labelledby="faq-titulo">\n<h2 id="faq-titulo">Preguntas frecuentes<\/h2>/);
  assert.match(html, /<h3>¿Pregunta &lt;uno&gt;\?<\/h3>\n<p>Respuesta &quot;uno&quot;\. <span class="fuente">Fuente: <a href="https:\/\/a\.example\/x" rel="noopener">Fuente A<\/a><\/span><\/p>/);
  assert.match(html, /<h3>¿Pregunta dos\?<\/h3>\n<p>Respuesta dos\.<\/p>/);
  assert.equal(faqSection([]), '');
});

test('faqJsonLd builds a FAQPage with one Question/Answer per entry, plain text', () => {
  assert.deepEqual(faqJsonLd(FAQ), {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: 'es',
    mainEntity: [
      { '@type': 'Question', name: '¿Pregunta <uno>?', acceptedAnswer: { '@type': 'Answer', text: 'Respuesta "uno".' } },
      { '@type': 'Question', name: '¿Pregunta dos?', acceptedAnswer: { '@type': 'Answer', text: 'Respuesta dos.' } },
    ],
  });
});

test('validateFaq rejects malformed entries with the guide name', () => {
  assert.doesNotThrow(() => validateFaq(FAQ, 'g.html'));
  assert.doesNotThrow(() => validateFaq(undefined, 'g.html'));
  for (const bad of [{}, [{ q: '', a: 'x' }], [{ q: 'x' }], [{ q: 'x', a: 'y', source: { label: 'L', url: 'http://insecure.example' } }], [{ q: 'x', a: 'y', source: { url: 'https://a.example' } }]]) {
    assert.throws(() => validateFaq(bad, 'g.html'), /g\.html/, JSON.stringify(bad));
  }
});

test('a payout platform without a source renders "sin confirmar"', () => {
  const html = payoutsTable({ data: { sources: {}, payouts: [{ platform: 'X', items: [{ id: 'x1', label: 'Retiro', percent: 1, fixed: 0, display: '1 %' }] }] }, verified: '2026-12-21' });
  assert.match(html, /<h3>X<\/h3>/);
  assert.match(html, /<span class="sin-confirmar">Fuente: sin confirmar<\/span>/);
  assert.doesNotMatch(html, /class="fuente"/);
});
