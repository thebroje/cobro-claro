import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { join } from 'node:path';
import {
  allowsInsecureTls, BCV_URL, DOLARAPI_URL, RETRY_INSECURE_CODES, createGetText, defaultSources,
} from '../src/lib/sources.js';
import { run } from '../src/lib/pipeline.js';
import { fixture, tempDir } from './helpers.js';

test('certificate tolerance applies only to the BCV host', () => {
  assert.equal(allowsInsecureTls('bcv.org.ve'), true);
  assert.equal(allowsInsecureTls('www.bcv.org.ve'), true);
  for (const host of ['ve.dolarapi.com', 'evilbcv.org.ve', 'bcv.org.ve.evil.com', 'xbcv.org.ve', 'localhost', '']) {
    assert.equal(allowsInsecureTls(host), false, host);
  }
});

test('default source URLs', () => {
  assert.equal(BCV_URL, 'https://www.bcv.org.ve/');
  assert.equal(DOLARAPI_URL, 'https://ve.dolarapi.com/v1/dolares/oficial');
});

test('only the two incomplete-chain codes allow the narrow retry', () => {
  assert.deepEqual([...RETRY_INSECURE_CODES].sort(), ['UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE']);
});

// Fake transport: a list of scripted answers; records every call.
function scripted(answers) {
  const calls = [];
  const transport = async (url, opts) => {
    calls.push({ url, insecure: opts.insecure });
    const next = answers.shift();
    if (!next) throw new Error('unexpected call to ' + url);
    if (next.error) throw Object.assign(new Error(next.error), { code: next.error });
    if (next.hang) return new Promise(() => {});
    return {
      status: next.status ?? 200,
      location: next.location,
      body: next.body ?? (async function* () { yield Buffer.from(next.text ?? 'ok'); })(),
      close: () => { calls.push({ closed: url }); },
    };
  };
  return { transport, calls };
}
const tlsError = (code) => ({ error: code });

test('strict TLS first: a successful strict request is not retried', async () => {
  const { transport, calls } = scripted([{ text: 'hola' }]);
  const body = await createGetText({ transport })('https://www.bcv.org.ve/');
  assert.equal(body, 'hola');
  assert.deepEqual(calls, [{ url: 'https://www.bcv.org.ve/', insecure: false }]);
});

for (const code of ['UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE']) {
  test(`incomplete chain (${code}) on the BCV host: one narrow retry without verification`, async () => {
    const { transport, calls } = scripted([tlsError(code), { text: 'tasa' }]);
    const body = await createGetText({ transport })('https://www.bcv.org.ve/');
    assert.equal(body, 'tasa');
    assert.deepEqual(calls, [
      { url: 'https://www.bcv.org.ve/', insecure: false },
      { url: 'https://www.bcv.org.ve/', insecure: true },
    ]);
  });
}

for (const code of ['CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'ERR_TLS_CERT_ALTNAME_INVALID', 'UNABLE_TO_GET_ISSUER_CERT', 'CERT_UNTRUSTED', 'ECONNRESET']) {
  test(`${code} on the BCV host fails without any retry`, async () => {
    const { transport, calls } = scripted([tlsError(code)]);
    await assert.rejects(createGetText({ transport })('https://www.bcv.org.ve/'), (err) => err.code === code);
    assert.equal(calls.length, 1);
  });
}

test('the narrow retry is reported through the log option', async () => {
  const { transport } = scripted([tlsError('UNABLE_TO_GET_ISSUER_CERT_LOCALLY'), { text: 'x' }]);
  const logs = [];
  await createGetText({ transport, log: (l) => logs.push(l) })('https://www.bcv.org.ve/');
  assert.deepEqual(logs, ['warning: www.bcv.org.ve: strict TLS failed (UNABLE_TO_GET_ISSUER_CERT_LOCALLY); retried once without certificate verification']);
});

test('an allowed code on another host fails without retry', async () => {
  const { transport, calls } = scripted([tlsError('UNABLE_TO_GET_ISSUER_CERT_LOCALLY')]);
  await assert.rejects(createGetText({ transport })('https://ve.dolarapi.com/v1/dolares/oficial'), /UNABLE_TO_GET_ISSUER_CERT_LOCALLY/);
  assert.equal(calls.length, 1);
});

test('redirects keep the host allowlist: insecure stays on BCV hosts, other hosts are strict', async () => {
  const { transport, calls } = scripted([
    tlsError('UNABLE_TO_GET_ISSUER_CERT_LOCALLY'),
    { status: 301, location: 'https://bcv.org.ve/home' },
    { status: 302, location: 'https://evil.example/x' },
    { text: 'final' },
  ]);
  const body = await createGetText({ transport })('https://www.bcv.org.ve/');
  assert.equal(body, 'final');
  assert.deepEqual(calls.filter((c) => !c.closed), [
    { url: 'https://www.bcv.org.ve/', insecure: false },
    { url: 'https://www.bcv.org.ve/', insecure: true },
    { url: 'https://bcv.org.ve/home', insecure: true },
    { url: 'https://evil.example/x', insecure: false },
  ]);
});

test('too many redirects fail', async () => {
  const loop = Array.from({ length: 5 }, () => ({ status: 302, location: 'https://www.bcv.org.ve/' }));
  const { transport } = scripted(loop);
  await assert.rejects(createGetText({ transport, maxRedirects: 3 })('https://www.bcv.org.ve/'), /redirect/);
});

test('non-200 responses fail', async () => {
  const { transport } = scripted([{ status: 503 }]);
  await assert.rejects(createGetText({ transport })('https://ve.dolarapi.com/v1/dolares/oficial'), /HTTP 503/);
});

test('total deadline: a request that never answers fails after deadlineMs', async () => {
  const { transport } = scripted([{ hang: true }]);
  const started = Date.now();
  await assert.rejects(createGetText({ transport, deadlineMs: 60 })('https://www.bcv.org.ve/'), (err) => err.code === 'EDEADLINE' && /deadline/.test(err.message));
  assert.ok(Date.now() - started < 1000);
});

test('total deadline also covers a slow body', async () => {
  const slow = (async function* () { yield Buffer.from('a'); await new Promise((r) => setTimeout(r, 500)); yield Buffer.from('b'); })();
  const { transport } = scripted([{ body: slow }]);
  await assert.rejects(createGetText({ transport, deadlineMs: 60 })('https://www.bcv.org.ve/'), /deadline/);
});

test('response body size cap', async () => {
  const big = (async function* () { for (let i = 0; i < 5; i += 1) yield Buffer.alloc(1024, 97); })();
  const { transport, calls } = scripted([{ body: big }]);
  await assert.rejects(createGetText({ transport, maxBytes: 2048 })('https://www.bcv.org.ve/'), (err) => err.code === 'ETOOLARGE');
  assert.ok(calls.some((c) => c.closed));
});

test('defaults: 20 s deadline and 2 MB cap', () => {
  const g = createGetText();
  assert.equal(g.deadlineMs, 20000);
  assert.equal(g.maxBytes, 2 * 1024 * 1024);
});

// Real node transport against a local HTTP server (no TLS, no network).
function serve(t, handler) {
  return new Promise((resolve) => {
    const server = createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      t.after(() => { server.closeAllConnections?.(); return new Promise((r) => server.close(r)); });
      resolve('http://127.0.0.1:' + server.address().port);
    });
  });
}

test('node transport: size cap and deadline on a real socket', async (t) => {
  const base = await serve(t, (req, res) => {
    if (req.url === '/big') { res.writeHead(200); res.end(Buffer.alloc(4096, 98)); return; }
    if (req.url === '/trickle') {
      // Never idle and never finished: one byte every 20 ms until the client gives up.
      res.writeHead(200);
      res.write('x');
      const timer = setInterval(() => res.write('x'), 20);
      res.on('close', () => clearInterval(timer));
      return;
    }
    res.writeHead(200); res.end('fine');
  });
  // Size cap: a deadline far above any scheduling delay, so only the cap can reject.
  const capped = createGetText({ maxBytes: 1024, deadlineMs: 10_000 });
  assert.equal(await capped(base + '/ok'), 'fine');
  await assert.rejects(capped(base + '/big'), (err) => err.code === 'ETOOLARGE');
  // Total deadline: the socket keeps receiving data and the idle timeout is 60 s, so only a
  // total (not idle) deadline can stop this request.
  const deadlineMs = 300;
  const bounded = createGetText({ maxBytes: 1024 * 1024, deadlineMs, socketTimeoutMs: 60_000 });
  const started = Date.now();
  await assert.rejects(bounded(base + '/trickle'), (err) => err.code === 'EDEADLINE');
  const elapsed = Date.now() - started;
  assert.ok(elapsed >= deadlineMs - 5, `rejected after ${elapsed} ms, before the ${deadlineMs} ms deadline`);
  assert.ok(elapsed < 10_000, `deadline fired only after ${elapsed} ms`);
});

test('an expired BCV certificate falls back to dolarapi in the pipeline', async (t) => {
  const getText = async (url) => {
    if (url.includes('bcv')) throw Object.assign(new Error('certificate has expired'), { code: 'CERT_HAS_EXPIRED' });
    return fixture('dolarapi-oficial.json');
  };
  const historyPath = join(tempDir(t), 'h.json');
  const logs = [];
  const code = await run({ historyPath, sources: defaultSources({ getText }), now: new Date('2026-12-21T16:00:00Z'), log: (l) => logs.push(l) });
  assert.equal(code, 0);
  assert.ok(logs.some((l) => /bcv\.org\.ve: certificate has expired/.test(l)));
  assert.ok(logs.some((l) => /source=ve\.dolarapi\.com/.test(l)));
});
