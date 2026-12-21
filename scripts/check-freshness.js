#!/usr/bin/env node
// Fails (exit 1) when the newest BCV value is more than 2 business days old, or missing,
// printing a GitHub Actions ::warning:: annotation. Exit 0 when the data is fresh.
// Env: HISTORY_PATH (default data/bcv-history.json), NOW (ISO instant, for tests).
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { businessDaysSince, caracasDate, isStale, latestEntry, MAX_BUSINESS_DAYS } from '../src/lib/bcv.js';
import { readHistory } from '../src/lib/pipeline.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const historyPath = process.env.HISTORY_PATH || join(root, 'data', 'bcv-history.json');
const today = caracasDate(process.env.NOW ? new Date(process.env.NOW) : new Date());
const latest = latestEntry(readHistory(historyPath));

if (!latest) {
  console.log(`::warning title=BCV data stale::no BCV value in ${historyPath}`);
  process.exitCode = 1;
} else if (isStale(latest.value_date, today)) {
  const days = businessDaysSince(latest.value_date, today);
  console.log(`::warning title=BCV data stale::latest value date ${latest.value_date} is ${days} business days old (limit ${MAX_BUSINESS_DAYS}) as of ${today}; check bcv.org.ve and the fetch step`);
  process.exitCode = 1;
} else {
  console.log(`fresh: value date ${latest.value_date}, rate ${latest.rate}, as of ${today}`);
}
