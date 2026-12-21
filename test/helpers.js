import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const FIXTURES = join(ROOT, 'test', 'fixtures');

export function fixture(name) {
  return readFileSync(join(FIXTURES, name), 'utf8');
}

/** Fresh scratch directory in the system temp dir; call the returned cleanup in teardown. */
export function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'cobro-claro-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
