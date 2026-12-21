#!/usr/bin/env node
// Fetches the official BCV USD rate and appends it to data/bcv-history.json.
// Exit 0: a value exists (new or last good, possibly marked stale). Exit 2: no value at all.
// Env: HISTORY_PATH, BCV_URL, DOLARAPI_URL, ALLOW_RATE_JUMP=1 (accept a jump checked by hand),
// RATE_JUMP_MIN / RATE_JUMP_MAX (accepted ratio to the last rate, default 0.85 / 1.15).
// In GitHub Actions (GITHUB_ACTIONS=true) failures are also printed as ::warning:: annotations.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseJumpBounds } from '../src/lib/bcv.js';
import { run } from '../src/lib/pipeline.js';
import { createGetText, defaultSources, BCV_URL, DOLARAPI_URL } from '../src/lib/sources.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const annotate = env.GITHUB_ACTIONS === 'true';
const { bounds, warning } = parseJumpBounds(env);
if (warning) console.log(annotate ? `::warning title=BCV rate::${warning}` : 'warning: ' + warning);

process.exitCode = await run({
  historyPath: env.HISTORY_PATH || join(root, 'data', 'bcv-history.json'),
  sources: defaultSources({
    bcvUrl: env.BCV_URL || BCV_URL,
    dolarapiUrl: env.DOLARAPI_URL || DOLARAPI_URL,
    getText: createGetText({ log: console.log }),
  }),
  allowJump: env.ALLOW_RATE_JUMP === '1',
  bounds,
  annotate,
});
