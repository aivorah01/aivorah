import { attendanceRate, attendanceStats, classKey, groupDate, isValidISODate, monthRange, toggleStatus, todayISO } from '../../utils/attendanceUtils';
import { csvCell } from '../../utils/attendanceExport';

const roster: any[] = [
  { id: 'a', name: 'A', status: 'present' },
  { id: 'b', name: 'B', status: 'absent' },
  { id: 'c', name: 'C', status: 'late' },
  { id: 'd', name: 'D', status: null },
];

describe('attendanceUtils', () => {
  test('stats count each status and the unmarked ones', () => {
    expect(attendanceStats(roster)).toEqual({ present: 1, absent: 1, late: 1, excused: 0, unmarked: 1, total: 4 });
  });

  test('tapping a new status sets it; tapping the same status again clears it', () => {
    expect(toggleStatus(roster, 'd', 'late').find((s) => s.id === 'd')!.status).toBe('late');
    expect(toggleStatus(roster, 'a', 'present').find((s) => s.id === 'a')!.status).toBeNull();
  });

  test('reports exclude excused days from the rate and keep late as half', () => {
    expect(attendanceRate({ present: 1, absent: 1, late: 1, excused: 4 })).toBe(50);
    expect(attendanceRate({ present: 0, absent: 0, late: 0, excused: 4 })).toBeNull();
  });

  test('dates must be real YYYY-MM-DD days', () => {
    expect(isValidISODate('2026-09-15')).toBe(true);
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate('2026-9-15')).toBe(false);
    expect(isValidISODate('')).toBe(false);
  });

  test('class keys distinguish grade and section boundaries', () => {
    expect(classKey({ grade: 'Grade 5', section: 'E2E-ATT' })).not.toBe(classKey({ grade: 'Grade 5-E2E', section: 'ATT' }));
  });
  test('month and week boundaries work across years', () => {
    expect(monthRange('2026-12-03', 1)).toEqual({ from: '2027-01-01', to: '2027-01-31' });
    expect(groupDate('2027-01-01', 'weekly')).toBe('2026-12-28');
  });
  test('CSV escapes quotes and prevents formula interpretation', () => {
    expect(csvCell('=1+1')).toBe('"\'=1+1"');
    expect(csvCell('A, "B"')).toBe('"A, ""B"""');
  });
});

describe('todayISO', () => {
  test('uses the local calendar day, not UTC (India before 5:30 am is still the same day locally)', () => {
    const early = new Date(2026, 9, 6, 2, 15); // 6 Oct 2026, 02:15 local
    expect(todayISO(early)).toBe('2026-10-06');
  });
  test('pads month and day', () => {
    expect(todayISO(new Date(2026, 0, 5, 12))).toBe('2026-01-05');
  });
});
