// Date helpers shared by the build and the browser (copied to dist/assets/dates.js). No imports.

/** Calendar date (YYYY-MM-DD) in Venezuela, which is UTC-4 all year. */
export function caracasDate(date) {
  return new Date(date.getTime() - 4 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Weekdays (Mon-Fri) strictly after valueDate up to and including today. Holidays are not excluded. */
export function businessDaysSince(valueDate, today) {
  const end = new Date(today + 'T00:00:00Z');
  let count = 0;
  for (let d = new Date(valueDate + 'T00:00:00Z'); ; ) {
    d = new Date(d.getTime() + 86400000);
    if (d > end) break;
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
  }
  return count;
}

export const MAX_BUSINESS_DAYS = 2;

/** True when there is no value or it is older than MAX_BUSINESS_DAYS business days. */
export function isStale(valueDate, today, maxBusinessDays = MAX_BUSINESS_DAYS) {
  if (!valueDate) return true;
  return businessDaysSince(valueDate, today) > maxBusinessDays;
}
