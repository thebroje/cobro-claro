import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ROOT, tempDir } from './helpers.js';

// cwd is the system temp dir so a broken argument parser never writes into the repository.
const cli = (args) => spawnSync(process.execPath, [join(ROOT, 'scripts', 'build.js'), ...args], { encoding: 'utf8', cwd: tmpdir(), env: { PATH: process.env.PATH } });

test('--out without a value exits 1 with a clear message and builds nothing', () => {
  const r = cli(['--out']);
  assert.equal(r.status, 1);
  assert.equal(r.stdout, '');
  assert.equal(r.stderr, 'error: --out needs a directory path, for example --out /tmp/cobro-claro\n');
});

test('--out followed by another flag exits 1', () => {
  const r = cli(['--out', '--verbose']);
  assert.equal(r.status, 1);
  assert.equal(r.stderr, 'error: --out needs a directory path, for example --out /tmp/cobro-claro\n');
});

test('--out <dir> still builds there', (t) => {
  const out = join(tempDir(t), 'dist');
  const r = cli(['--out', out]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^built 11 pages for /);
  assert.ok(existsSync(join(out, 'index.html')));
});
