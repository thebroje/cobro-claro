import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT, tempDir } from './helpers.js';
import { build, BROWSER_ASSETS } from '../src/build.js';

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const files = ['src', 'scripts'].flatMap((d) => walk(join(ROOT, d)));

test('src/ and scripts/ exist and contain code', () => {
  assert.ok(files.some((f) => f.endsWith('.js')));
});

test('no source file references a peer-to-peer market endpoint (p2p, c2c, bapi)', () => {
  const hits = [];
  for (const f of files) {
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      if (/p2p|c2c|bapi/i.test(line)) hits.push(relative(ROOT, f) + ':' + (i + 1) + ': ' + line.trim());
    });
  }
  assert.deepEqual(hits, []);
});

const NETWORK = /fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|\bimport\s*\(|navigator\.connection|new\s+Image\s*\(/;

test('every source file shipped to the browser is listed and makes no network calls', () => {
  assert.deepEqual(BROWSER_ASSETS.map(([src]) => src).sort(), ['src/client/app.js', 'src/lib/calc.js', 'src/lib/dates.js']);
  for (const [src] of BROWSER_ASSETS) assert.doesNotMatch(readFileSync(join(ROOT, src), 'utf8'), NETWORK, src);
});

test('every built browser file (assets and inline scripts) makes no network calls', (t) => {
  const out = join(tempDir(t), 'dist');
  build({ root: ROOT, outDir: out, baseUrl: 'https://example.com/', now: new Date('2026-12-21T16:00:00Z') });
  const assets = walk(join(out, 'assets'));
  assert.deepEqual(assets.map((f) => relative(out, f)).sort(), BROWSER_ASSETS.map(([, name]) => 'assets/' + name).sort());
  for (const f of assets) assert.doesNotMatch(readFileSync(f, 'utf8'), NETWORK, f);
  for (const f of walk(out).filter((x) => x.endsWith('.html'))) {
    const html = readFileSync(f, 'utf8');
    for (const m of html.matchAll(/<script(?![^>]*type="application\/(?:ld\+)?json")[^>]*>([\s\S]*?)<\/script>/g)) {
      assert.doesNotMatch(m[1], NETWORK, f);
    }
    assert.doesNotMatch(html, /<script[^>]+src="(?!\/assets\/)/, f);
  }
});
