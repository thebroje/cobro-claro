// Network access for the BCV rate. Only two sources exist, both for the official rate:
// the bcv.org.ve home page (primary) and ve.dolarapi.com (fallback).
import http from 'node:http';
import https from 'node:https';
import { parseBcvHtml, parseDolarApi } from './bcv.js';

export const BCV_URL = 'https://www.bcv.org.ve/';
export const DOLARAPI_URL = 'https://ve.dolarapi.com/v1/dolares/oficial';

const USER_AGENT = 'cobro-claro-bot/0.1 (+https://github.com/thebroje/cobro-claro)';

export const DEFAULT_DEADLINE_MS = 20000; // total time per getText call (redirects and retry included)
export const DEFAULT_SOCKET_TIMEOUT_MS = 15000; // idle socket timeout
export const DEFAULT_MAX_BYTES = 2 * 1024 * 1024; // response body cap

// bcv.org.ve serves an incomplete certificate chain: the intermediate CA is not sent, so
// strict verification fails with UNABLE_TO_GET_ISSUER_CERT_LOCALLY (curl reports
// ssl_verify_result=20). Every request starts with strict verification. Only for this host,
// and only for the two incomplete-chain codes below, one retry without verification is made.
// Expired, self-signed, wrong-name and any other certificate errors fail, and the pipeline
// falls back to ve.dolarapi.com (strict TLS). We read a public number, send no credentials
// and validate the value against the history.
const INSECURE_TLS_HOSTS = new Set(['bcv.org.ve', 'www.bcv.org.ve']);

export const RETRY_INSECURE_CODES = new Set(['UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE']);

export function allowsInsecureTls(hostname) {
  return INSECURE_TLS_HOSTS.has(String(hostname).toLowerCase());
}

/**
 * Default transport: one GET without following redirects.
 * Resolves { status, location, body (async iterable of Buffers), close() }.
 */
export function nodeTransport(url, { insecure = false, socketTimeoutMs = DEFAULT_SOCKET_TIMEOUT_MS, signal } = {}) {
  const u = new URL(url);
  const lib = u.protocol === 'http:' ? http : https;
  const options = { headers: { 'user-agent': USER_AGENT, accept: '*/*' }, timeout: socketTimeoutMs, signal };
  if (insecure) options.rejectUnauthorized = false;
  return new Promise((resolve, reject) => {
    const req = lib.get(u, options, (res) => {
      resolve({ status: res.statusCode ?? 0, location: res.headers.location, body: res, close: () => res.destroy() });
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error(`socket timeout after ${socketTimeoutMs} ms`), { code: 'ETIMEDOUT' })));
    req.on('error', reject);
  });
}

async function readCapped(res, maxBytes, host) {
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > maxBytes) {
      res.close?.();
      throw Object.assign(new Error(`response from ${host} exceeds ${maxBytes} bytes`), { code: 'ETOOLARGE' });
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Returns getText(url): strict TLS first, one narrow retry for the BCV host on an
 * incomplete chain, at most maxRedirects redirects, a total deadline and a body size cap.
 */
export function createGetText({
  transport = nodeTransport,
  deadlineMs = DEFAULT_DEADLINE_MS,
  socketTimeoutMs = DEFAULT_SOCKET_TIMEOUT_MS,
  maxBytes = DEFAULT_MAX_BYTES,
  maxRedirects = 3,
  log = () => {},
} = {}) {
  async function fetchFollowing(url, insecure, signal) {
    let current = url;
    for (let hops = 0; ; hops += 1) {
      const u = new URL(current);
      // The no-verification mode never leaves the BCV hosts, even across redirects.
      const useInsecure = insecure && allowsInsecureTls(u.hostname);
      const res = await transport(current, { insecure: useInsecure, socketTimeoutMs, signal });
      if (res.status >= 300 && res.status < 400 && res.location) {
        res.close?.();
        if (hops >= maxRedirects) throw new Error(`too many redirects from ${u.hostname}`);
        current = new URL(res.location, u).href;
        continue;
      }
      if (res.status !== 200) {
        res.close?.();
        throw new Error(`HTTP ${res.status} from ${u.hostname}`);
      }
      return readCapped(res, maxBytes, u.hostname);
    }
  }

  async function attempt(url, signal) {
    try {
      return await fetchFollowing(url, false, signal);
    } catch (err) {
      const host = new URL(url).hostname;
      if (RETRY_INSECURE_CODES.has(err.code) && allowsInsecureTls(host)) {
        log(`warning: ${host}: strict TLS failed (${err.code}); retried once without certificate verification`);
        return fetchFollowing(url, true, signal);
      }
      throw err;
    }
  }

  async function getText(url) {
    const controller = new AbortController();
    let timer;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = Object.assign(new Error(`deadline of ${deadlineMs} ms exceeded for ${new URL(url).hostname}`), { code: 'EDEADLINE' });
        controller.abort(err);
        reject(err);
      }, deadlineMs);
    });
    const work = attempt(url, controller.signal);
    work.catch(() => {}); // a late failure after the deadline must not be unhandled
    try {
      return await Promise.race([work, deadline]);
    } finally {
      clearTimeout(timer);
    }
  }

  getText.deadlineMs = deadlineMs;
  getText.maxBytes = maxBytes;
  return getText;
}

export const getText = createGetText();

export function defaultSources({ bcvUrl = BCV_URL, dolarapiUrl = DOLARAPI_URL, getText: get = getText } = {}) {
  return [
    { name: 'bcv.org.ve', load: async () => parseBcvHtml(await get(bcvUrl)) },
    { name: 've.dolarapi.com', load: async () => parseDolarApi(await get(dolarapiUrl)) },
  ];
}
