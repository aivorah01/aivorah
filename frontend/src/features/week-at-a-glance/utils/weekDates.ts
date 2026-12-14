// Date helpers for Week at a Glance. Everything is a local calendar date
// "YYYY-MM-DD" (no time zone surprises); weeks start on Monday, as on the server.

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysISO(iso: string, n: number): string {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

export function mondayOf(iso: string): string {
  const d = fromISODate(iso);
  const dow = (d.getDay() + 6) % 7; // Mon=0 … Sun=6
  return addDaysISO(iso, -dow);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function dayShort(iso: string): string {
  return DAYS[fromISODate(iso).getDay()];
}

export function dayNumber(iso: string): number {
  return fromISODate(iso).getDate();
}

// "Mon 23 – Sun 29 Nov 2026" / "Mon 30 Nov – Sun 6 Dec 2026"
export function weekRangeLabel(start: string, end: string): string {
  const s = fromISODate(start);
  const e = fromISODate(end);
  const sameMonth = s.getMonth() === e.getMonth();
  const left = `Mon ${s.getDate()}${sameMonth ? '' : ` ${MONTHS[s.getMonth()]}`}`;
  return `${left} – Sun ${e.getDate()} ${MONTHS[e.getMonth()]} ${e.getFullYear()}`;
}

// "Today · Thu, 26 Nov" / "Wed, 25 Nov"
export function dayHeading(iso: string, today: string): string {
  const d = fromISODate(iso);
  const label = `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return iso === today ? `Today · ${label}` : label;
}

export function shortDate(iso: string): string {
  const d = fromISODate(iso);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
