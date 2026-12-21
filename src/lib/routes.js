// Resolves content/routes.json into calculator-ready routes: one list of steps per
// origin/plan variant, with source references and payout fees looked up.

function resolveSource(ref, data, where) {
  if (!ref) return null;
  if (typeof ref === 'object') return { label: ref.label, url: ref.url, date: ref.date ?? null };
  const s = data.sources?.[ref];
  if (!s) throw new Error(`routes.json: unknown source "${ref}" in ${where}`);
  return { label: s.label, url: s.url, date: s.date ?? null };
}

function findPayout(id, data) {
  for (const platform of data.payouts ?? []) {
    const item = platform.items.find((i) => i.id === id);
    if (item) return { platform, item };
  }
  return null;
}

function resolveStep(step, data, where) {
  let { label, percent, fixed, note } = step;
  let source = resolveSource(step.source, data, where + '/' + step.id);
  if (step.payout) {
    const found = findPayout(step.payout, data);
    if (!found) throw new Error(`routes.json: unknown payout "${step.payout}" in ${where}/${step.id}`);
    label = label ?? `${found.platform.platform}: ${found.item.label}`;
    percent = found.item.percent ?? 0;
    fixed = found.item.fixed ?? 0;
    note = note ?? found.item.note;
    source = resolveSource(found.item.source ?? found.platform.source, data, where + '/' + step.id);
  }
  const out = {
    id: step.id,
    label,
    percent: percent ?? 0,
    fixed: fixed ?? 0,
    status: source ? 'según la fuente' : 'sin confirmar',
    source,
    optional: Boolean(step.optional),
    enabled: step.optional ? step.enabled === true : true,
  };
  if (step.min !== undefined) {
    if (typeof step.min !== 'number' || !Number.isFinite(step.min) || step.min < 0) {
      throw new Error(`routes.json: invalid min in ${where}/${step.id}`);
    }
    out.min = step.min;
  }
  if (note) out.note = note;
  return out;
}

export function resolveRoutes(data) {
  return data.routes.map((r) => {
    const variants = r.variants?.length ? r.variants : [{ id: 'base', label: null, steps: [] }];
    return {
      id: r.id,
      name: r.name,
      summary: r.summary,
      rateLabel: r.rateLabel,
      variantLabel: r.variantLabel ?? null,
      variants: variants.map((v) => ({
        id: v.id,
        label: v.label ?? null,
        steps: [...(v.steps ?? []), ...r.steps].map((s) => resolveStep(s, data, `${r.id}/${v.id}`)),
      })),
    };
  });
}

/** Source objects for facts/notes that may use a key from data.sources. */
export function sourceOf(ref, data) {
  return resolveSource(ref, data, 'facts');
}

/** Payout tables (Contra, Deel) with resolved sources. */
export function resolvePayouts(data) {
  return (data.payouts ?? []).map((p) => ({
    platform: p.platform,
    source: resolveSource(p.source, data, 'payouts/' + p.platform),
    items: p.items,
  }));
}
