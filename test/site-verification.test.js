import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ROOT, FIXTURES, tempDir } from './helpers.js';
import { build } from '../src/build.js';
import { renderPage } from '../src/lib/layout.js';

const BASE = 'https://thebroje.github.io/cobro-claro/';
const TOKEN = 'Abc_123-xyzABCDEFGHIJ_klmnop-4567890qrstuv';
const OTHER = 'EnvToken_0987654321-zyx';
const META = /<meta name="google-site-verification"[^>]*>/g;
const MESSAGE_ENV = 'error: GOOGLE_SITE_VERIFICATION is not a valid Google site verification token: use only the content value, 10-100 letters, digits, "-" or "_"\n';
const MESSAGE_CONFIG = 'config/site.json googleSiteVerification is not a valid Google site verification token: use only the content value, 10-100 letters, digits, "-" or "_"';

const shippedSite = () => JSON.parse(readFileSync(join(ROOT, 'config', 'site.json'), 'utf8'));

function htmlFiles(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return htmlFiles(p);
    return p.endsWith('.html') ? [p] : [];
  });
}

/** Builds with a site.json copy whose googleSiteVerification is `value` (undefined keeps the shipped one). */
function doBuild(t, { value, env = {} } = {}) {
  const dir = tempDir(t);
  const site = shippedSite();
  if (value !== undefined) site.googleSiteVerification = value;
  const sitePath = join(dir, 'site.json');
  writeFileSync(sitePath, JSON.stringify(site));
  const outDir = join(dir, 'dist');
  const run = () => build({
    root: ROOT, outDir, baseUrl: BASE, sitePath, env,
    historyPath: join(FIXTURES, 'history-fresh.json'),
    referralsPath: join(FIXTURES, 'referrals-empty.json'),
    now: new Date('2026-12-21T16:00:00Z'),
  });
  return { outDir, run };
}

/** Count of verification tags per built HTML file, keyed by path relative to outDir. */
function tagsByFile(outDir) {
  const counts = {};
  for (const f of htmlFiles(outDir)) counts[f.slice(outDir.length + 1)] = (readFileSync(f, 'utf8').match(META) || []).length;
  return counts;
}

const cli = (args, env) => spawnSync(process.execPath, [join(ROOT, 'scripts', 'build.js'), ...args], {
  encoding: 'utf8', cwd: tmpdir(), env: { PATH: process.env.PATH, ...env },
});

test('the shipped config has an empty googleSiteVerification string', () => {
  assert.equal(shippedSite().googleSiteVerification, '');
});

test('empty value: no verification tag on any page', (t) => {
  const { outDir, run } = doBuild(t, { value: '' });
  run();
  const counts = tagsByFile(outDir);
  assert.ok(Object.keys(counts).length >= 11);
  for (const [file, n] of Object.entries(counts)) assert.equal(n, 0, file);
});

test('valid value: exactly one tag, in the head of the home page only, escaped', (t) => {
  const { outDir, run } = doBuild(t, { value: TOKEN });
  run();
  const counts = tagsByFile(outDir);
  for (const [file, n] of Object.entries(counts)) assert.equal(n, file === 'index.html' ? 1 : 0, file);
  const home = readFileSync(join(outDir, 'index.html'), 'utf8');
  const head = home.slice(home.indexOf('<head>'), home.indexOf('</head>'));
  assert.ok(head.includes(`<meta name="google-site-verification" content="${TOKEN}">`));
});

test('the layout escapes the value it renders', () => {
  const html = renderPage({
    site: shippedSite(), baseUrl: BASE, base: '/cobro-claro/', body: '',
    page: { path: '', title: 't', description: 'd' }, googleSiteVerification: 'a"b<c>&d\'e',
  });
  assert.ok(html.includes('<meta name="google-site-verification" content="a&quot;b&lt;c&gt;&amp;d&#39;e">'));
});

test('invalid config values fail the build with a clear message and write nothing', (t) => {
  const bad = ['short', 'x'.repeat(101), 'has space here', 'quote"inside0123', '<script>alert(1)</script>', 'acentuadoñ0123456', 12345678901, null];
  for (const value of bad) {
    const { outDir, run } = doBuild(t, { value });
    assert.throws(run, (err) => err.name === 'SiteConfigError' && err.message === MESSAGE_CONFIG, String(value));
    assert.equal(existsSync(outDir), false, String(value));
  }
});

test('boundaries: 10 and 100 characters are accepted', (t) => {
  for (const value of ['a'.repeat(10), 'Z9_-'.repeat(25)]) {
    const { outDir, run } = doBuild(t, { value });
    run();
    assert.equal(tagsByFile(outDir)['index.html'], 1);
  }
});

test('GOOGLE_SITE_VERIFICATION overrides the config value', (t) => {
  const { outDir, run } = doBuild(t, { value: TOKEN, env: { GOOGLE_SITE_VERIFICATION: OTHER } });
  run();
  const home = readFileSync(join(outDir, 'index.html'), 'utf8');
  assert.equal((home.match(META) || []).length, 1);
  assert.ok(home.includes(`content="${OTHER}"`));
  assert.ok(!home.includes(TOKEN));
});

test('an empty GOOGLE_SITE_VERIFICATION keeps the config value', (t) => {
  const { outDir, run } = doBuild(t, { value: TOKEN, env: { GOOGLE_SITE_VERIFICATION: '' } });
  run();
  assert.ok(readFileSync(join(outDir, 'index.html'), 'utf8').includes(`content="${TOKEN}"`));
});

test('CLI: GOOGLE_SITE_VERIFICATION renders the tag on the home page only', (t) => {
  const out = join(tempDir(t), 'dist');
  const r = cli(['--out', out], { GOOGLE_SITE_VERIFICATION: OTHER });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^built 11 pages for /);
  const counts = tagsByFile(out);
  for (const [file, n] of Object.entries(counts)) assert.equal(n, file === 'index.html' ? 1 : 0, file);
});

test('CLI: an invalid GOOGLE_SITE_VERIFICATION exits 1 with the message and builds nothing', (t) => {
  const out = join(tempDir(t), 'dist');
  const r = cli(['--out', out], { GOOGLE_SITE_VERIFICATION: 'bad value"' });
  assert.equal(r.status, 1);
  assert.equal(r.stdout, '');
  assert.equal(r.stderr, MESSAGE_ENV);
  assert.equal(existsSync(out), false);
});
