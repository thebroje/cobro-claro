// Tiny DOM stand-in (no dependencies) for exercising dist/assets/app.js in Node.
// It models only what app.js uses: getElementById, createElement, attributes, children,
// textContent, value, checked, hidden, dataset and event listeners.
export class StubNode {
  constructor(doc, tag, id) {
    this.doc = doc;
    this.tagName = tag;
    this.id = id;
    this.children = [];
    this.attrs = {};
    this.listeners = {};
    this.dataset = {};
    this.value = '';
    this.hidden = false;
    this.checked = false;
    this._text = '';
  }
  get type() { return this.attrs.type; }
  setAttribute(k, v) {
    this.attrs[k] = v;
    if (k === 'id') { this.id = v; this.doc.ids.set(v, this); }
    if (k === 'value') this.value = v;
  }
  append(...nodes) { for (const n of nodes) this.children.push(typeof n === 'string' ? { text: n } : n); }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text; }
  get innerText() {
    const walk = (n) => (n.text ?? n._text ?? '') + ' ' + (n.children || []).map(walk).join(' ');
    return walk(this).replace(/\s+/g, ' ').trim();
  }
  find(pred) {
    for (const c of this.children) {
      if (c instanceof StubNode) {
        if (pred(c)) return c;
        const deep = c.find(pred);
        if (deep) return deep;
      }
    }
    return null;
  }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatch(type, target = this) { for (const fn of this.listeners[type] || []) fn({ target, preventDefault() {} }); }
}

/** Builds stub elements for every id in the page; copies value, hidden and data-value-date. */
export function stubDocument(html) {
  const doc = { ids: new Map() };
  doc.getElementById = (id) => doc.ids.get(id) || null;
  doc.createElement = (tag) => new StubNode(doc, tag);
  for (const m of html.matchAll(/<([a-z]+)\b([^>]*)\sid="([^"]+)"([^>]*)>/g)) {
    const [, tag, before, id, after] = m;
    const attrs = before + ' ' + after;
    const node = new StubNode(doc, tag, id);
    node.value = (attrs.match(/\svalue="([^"]*)"/) || [])[1] ?? '';
    node.hidden = /\shidden(\s|$|>)/.test(attrs + ' ');
    const vd = attrs.match(/data-value-date="([^"]+)"/);
    if (vd) node.dataset.valueDate = vd[1];
    if (tag === 'select') {
      const rest = html.slice(m.index);
      node.value = (rest.match(/<option value="([^"]*)"/) || [])[1] ?? '';
    }
    if (tag === 'script') node._text = html.slice(m.index + m[0].length, html.indexOf('</script>', m.index));
    doc.ids.set(id, node);
  }
  return doc;
}
