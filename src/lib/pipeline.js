// Fetch -> validate -> append pipeline for data/bcv-history.json.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { RATE_JUMP_BOUNDS, appendEntry, caracasDate, latestEntry, markFailure, normalizeHistory, validateCandidate } from './bcv.js';

export const EXIT_OK = 0;
export const EXIT_NO_VALUE = 2;

export function readHistory(path) {
  if (!existsSync(path)) return null;
  return normalizeHistory(JSON.parse(readFileSync(path, 'utf8')));
}

function writeHistory(path, history) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(history, null, 2) + '\n');
}

/**
 * Tries each source in order and stores the first valid value.
 * Returns 0 when a value (new or last good) exists, 2 when there is none.
 * annotate: also print a GitHub Actions ::warning:: line when every source fails or is rejected.
 */
export async function run({ historyPath, sources, now = new Date(), allowJump = false, bounds = RATE_JUMP_BOUNDS, annotate = false, log = console.log }) {
  const existing = readHistory(historyPath);
  const last = latestEntry(existing);
  const errors = [];

  for (const source of sources) {
    let candidate;
    try {
      candidate = await source.load();
    } catch (err) {
      errors.push(`${source.name}: ${err.message}`);
      continue;
    }
    const check = validateCandidate(candidate, last, { allowJump, bounds });
    if (!check.ok) {
      errors.push(`${source.name}: ${check.reason}`);
      continue;
    }
    const entry = {
      date: caracasDate(now),
      value_date: candidate.value_date,
      rate: candidate.rate,
      source: source.name,
      fetched_at: now.toISOString(),
    };
    const { history, changed } = appendEntry(existing, entry);
    if (changed) writeHistory(historyPath, history);
    for (const e of errors) log('warning: ' + e);
    log(`ok rate=${entry.rate} value_date=${entry.value_date} source=${entry.source}${changed ? '' : ' (unchanged)'}`);
    return EXIT_OK;
  }

  const message = errors.join(' | ') || 'no sources configured';
  if (annotate) log(`::warning title=BCV rate::every source failed or was rejected; ${last ? 'kept the last good value' : 'no value available'}: ${message.replace(/[\r\n]+/g, ' ')}`);
  if (!last) {
    log('error: no BCV value available and no history: ' + message);
    return EXIT_NO_VALUE;
  }
  const { history, changed } = markFailure(existing, message, now.toISOString());
  if (changed) writeHistory(historyPath, history);
  log(`stale: kept last good value rate=${last.rate} value_date=${last.value_date}: ${message}`);
  return EXIT_OK;
}
