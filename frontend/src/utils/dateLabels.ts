// Dates people read: "30 Dec 2026, 3:36 pm". A date without a time ("2026-12-30") shows no time.
export function dateTimeLabel(value?: string | null, missing = '—'): string {
  if (!value) return missing;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return missing;
  return /T|\d \d{1,2}:/.test(value)
    ? date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : date.toLocaleString('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });
}
