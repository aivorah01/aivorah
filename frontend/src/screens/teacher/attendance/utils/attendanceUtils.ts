import type { AttendanceCounts, AttendanceRecord, AttendanceStatus, RosterStudent } from '../../../../services/attendanceClient';

export const attendanceStatuses = ['present', 'absent', 'late', 'excused'] as const;
export const statusLabels = { present: 'Present', absent: 'Absent', late: 'Late', excused: 'Excused', unmarked: 'Unmarked' } as const;

// The teacher's local calendar day (toISOString is UTC, which is still "yesterday" in India before 5:30 am).
export function todayISO(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

export function attendanceStats(students: RosterStudent[]) {
  const stats = { present: 0, absent: 0, late: 0, excused: 0, unmarked: 0, total: students.length };
  for (const student of students) stats[student.status ?? 'unmarked'] += 1;
  return stats;
}

// Tapping the current status again clears it.
export function toggleStatus(students: RosterStudent[], id: string, status: AttendanceStatus): RosterStudent[] {
  return students.map((s) => (s.id === id ? { ...s, status: s.status === status ? null : status } : s));
}

export function classKey(c: { grade: string; section: string }) {
  return JSON.stringify([c.grade, c.section]);
}

const asDate = (day: string) => new Date(`${day}T12:00:00Z`);

export function shiftDay(day: string, delta: number) {
  const date = asDate(day);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function monthRange(day: string, delta = 0) {
  const date = asDate(day);
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + delta);
  const from = date.toISOString().slice(0, 10);
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  return { from, to: date.toISOString().slice(0, 10) };
}

export function dateLabel(day: string, options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) {
  return asDate(day).toLocaleDateString(undefined, { ...options, timeZone: 'UTC' });
}

export function calendarDays(month: string): (string | null)[] {
  const { from, to } = monthRange(month);
  const days = Array.from({ length: Number(to.slice(-2)) }, (_, i) => shiftDay(from, i));
  return [...Array<null>(asDate(from).getUTCDay()).fill(null), ...days];
}

export function validRange(from: string, to: string) {
  return isValidISODate(from) && isValidISODate(to) && from <= to && Date.parse(to) - Date.parse(from) < 366 * 86400000;
}

export function countAttendance(records: { status: AttendanceStatus }[]): AttendanceCounts {
  const counts = { present: 0, absent: 0, late: 0, excused: 0 };
  for (const record of records) counts[record.status] += 1;
  return counts;
}

export function attendanceRate({ present, absent, late }: AttendanceCounts) {
  const eligible = present + absent + late;
  return eligible ? (present + late / 2) / eligible * 100 : null;
}

export const formatRate = (rate: number | null) => rate === null ? '—' : `${Number(rate.toFixed(1))}%`;

export function totals(records: AttendanceRecord[], key: (record: AttendanceRecord) => string) {
  const groups = new Map<string, AttendanceRecord[]>();
  for (const record of records) {
    const group = key(record);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(record);
  }
  return [...groups].map(([id, rows]) => {
    const counts = countAttendance(rows);
    return { id, counts, rate: attendanceRate(counts), name: rows[0].name, identifier: rows[0].identifier };
  });
}

export type TrendPeriod = 'daily' | 'weekly' | 'monthly';
export function groupDate(day: string, period: TrendPeriod) {
  if (period === 'monthly') return monthRange(day).from;
  if (period === 'weekly') return shiftDay(day, -((asDate(day).getUTCDay() + 6) % 7));
  return day;
}
