#!/usr/bin/env node
// Builds the site into dist/ (or --out <dir>). BASE_URL sets the public URL, for example
// BASE_URL=https://thebroje.github.io/cobro-claro/ or BASE_URL=https://example.com/
// The build overwrites files in the output directory; it does not delete stale ones.
import { build } from '../src/build.js';

const args = process.argv.slice(2);
let outDir;
const outIdx = args.indexOf('--out');
if (outIdx >= 0) {
  outDir = args[outIdx + 1];
  if (!outDir || outDir.startsWith('-')) {
    process.stderr.write('error: --out needs a directory path, for example --out /tmp/cobro-claro\n');
    process.exit(1);
  }
}
let result;
try {
  result = build({ outDir });
} catch (err) {
  if (err?.name !== 'SiteConfigError') throw err;
  process.stderr.write(`error: ${err.message}\n`);
  process.exit(1);
}

console.log(`built ${result.pages.length} pages for ${result.baseUrl}`);
console.log(result.latest
  ? `BCV rate ${result.latest.rate} (value date ${result.latest.value_date}, source ${result.latest.source})`
  : 'no BCV data yet: pages show the "Aún no hay datos" message');
