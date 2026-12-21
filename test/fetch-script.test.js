import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fixture, tempDir } from './helpers.js';

function runScript(env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [join(ROOT, 'scripts', 'fetch-bcv.js')], {
      env: { PATH: process.env.PATH, ...env },
    });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('close', (code) => resolve({ code, out }));
  });
}

function serve(t, routes) {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const body = routes[req.url];
      if (body === undefined) { res.writeHead(500); res.end('down'); return; }
      res.writeHead(200, { 'content-type': req.url.endsWith('.json') ? 'application/json' : 'text/html' });
      res.end(body);
    });
    server.listen(0, '127.0.0.1', () => {
      t.after(() => new Promise((r) => server.close(r)));
      resolve('http://127.0.0.1:' + server.address().port);
    });
  });
}

test('script exits 0 and writes history when a source answers (local fixture server)', async (t) => {
  const base = await serve(t, { '/bcv': fixture('bcv-home.html') });
  const historyPath = join(tempDir(t), 'bcv-history.json');
  const { code, out } = await runScript({ HISTORY_PATH: historyPath, BCV_URL: base + '/bcv', DOLARAPI_URL: base + '/missing.json' });
  assert.equal(code, 0, out);
  const h = JSON.parse(readFileSync(historyPath, 'utf8'));
  assert.equal(h.entries[0].rate, 947.4028);
  assert.equal(h.entries[0].source, 'bcv.org.ve');
});

test('script falls back to the dolarapi source', async (t) => {
  const base = await serve(t, { '/api.json': fixture('dolarapi-oficial.json') });
  const historyPath = join(tempDir(t), 'bcv-history.json');
  const { code, out } = await runScript({ HISTORY_PATH: historyPath, BCV_URL: base + '/down', DOLARAPI_URL: base + '/api.json' });
  assert.equal(code, 0, out);
  assert.equal(JSON.parse(readFileSync(historyPath, 'utf8')).entries[0].source, 've.dolarapi.com');
});

test('script exits 2 when no source answers and there is no history', async (t) => {
  const base = await serve(t, {});
  const historyPath = join(tempDir(t), 'bcv-history.json');
  const { code, out } = await runScript({ HISTORY_PATH: historyPath, BCV_URL: base + '/down', DOLARAPI_URL: base + '/down.json' });
  assert.equal(code, 2, out);
  assert.equal(existsSync(historyPath), false);
});

test('script: RATE_JUMP_MAX narrows the guard; in GitHub Actions a rejection is annotated; exit stays 0 with history', async (t) => {
  const base = await serve(t, { '/bcv': fixture('bcv-home.html') });
  const historyPath = join(tempDir(t), 'bcv-history.json');
  writeFileSync(historyPath, JSON.stringify({ stale: false, stale_since: null, last_error: null, entries: [{ date: '2026-12-18', value_date: '2026-12-18', rate: 940, source: 'bcv.org.ve' }] }));
  const { code, out } = await runScript({ HISTORY_PATH: historyPath, BCV_URL: base + '/bcv', DOLARAPI_URL: base + '/down.json', RATE_JUMP_MAX: '1.001', GITHUB_ACTIONS: 'true' });
  assert.equal(code, 0, out);
  assert.match(out, /::warning title=BCV rate::/);
  assert.equal(JSON.parse(readFileSync(historyPath, 'utf8')).stale, true);
});

test('script: ALLOW_RATE_JUMP=1 accepts the jump', async (t) => {
  const base = await serve(t, { '/bcv': fixture('bcv-home.html') });
  const historyPath = join(tempDir(t), 'bcv-history.json');
  writeFileSync(historyPath, JSON.stringify({ stale: false, stale_since: null, last_error: null, entries: [{ date: '2026-12-18', value_date: '2026-12-18', rate: 500, source: 'bcv.org.ve' }] }));
  const { code, out } = await runScript({ HISTORY_PATH: historyPath, BCV_URL: base + '/bcv', DOLARAPI_URL: base + '/down.json', ALLOW_RATE_JUMP: '1' });
  assert.equal(code, 0, out);
  assert.equal(JSON.parse(readFileSync(historyPath, 'utf8')).entries.at(-1).rate, 947.4028);
});
