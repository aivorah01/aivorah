import { cellMap, fmtTime, subjectTint, toLegacyTimetable, issuesByEntry, durationMin, initials } from '../utils';
import { checkPeriods } from '../components/PeriodSettingsPanel';
import { toNotifItem } from '../../../context/notifItem';

jest.mock('../../../services/authHeader', () => ({ authHeader: async () => ({ Authorization: 'Bearer t' }) }));

const P = [
  { id: 'p1', code: 'P1', name: '', start: '08:00', end: '08:45', type: 'class' as const },
  { id: 'b', code: 'BRK', name: 'Break', start: '08:45', end: '09:00', type: 'break' as const },
];

test('time and labels', () => {
  expect(fmtTime('13:05')).toBe('1:05 PM');
  expect(fmtTime('00:30')).toBe('12:30 AM');
  expect(durationMin({ start: '08:00', end: '08:45' })).toBe(45);
  expect(initials('Ravi kumar')).toBe('RK');
});

test('cells and issues are keyed by day + period and entry', () => {
  const e = [{ id: 'a', day: 'MON', periodId: 'p1' }, { id: 'b', day: 'MON', periodId: 'p1' }] as any;
  expect(cellMap(e).get('MON|p1')).toHaveLength(2);
  expect(issuesByEntry([{ entryId: 'a', severity: 'error' } as any]).get('a')).toHaveLength(1);
});

test('subject colours are stable and different in dark mode', () => {
  expect(subjectTint('Maths', false)).toEqual(subjectTint('maths', false));
  expect(subjectTint('Maths', true).bg).not.toBe(subjectTint('Maths', false).bg);
});

test('published timetable converts to the PDF shape (breaks marked, free periods left out)', () => {
  const t = toLegacyTimetable('T', P, ['MON'], [
    { id: '1', day: 'MON', periodId: 'p1', periodCode: 'P1', type: 'class', subject: 'Maths', teacherId: null, grade: '', section: '', room: 'R1' },
    { id: '2', day: 'TUE', periodId: 'p1', periodCode: 'P1', type: 'free', subject: '', teacherId: null, grade: '', section: '', room: '' },
  ]);
  expect(t.periodDefs).toEqual([{ code: 'P1', start: '08:00', end: '08:45', isBreak: false }, { code: 'BRK', start: '08:45', end: '09:00', isBreak: true }]);
  expect(t.slots.map((s) => s.subject)).toEqual(['Maths']);
});

test('Period Settings checks: order, overlap, duplicates, times, days', () => {
  expect(checkPeriods(['MON'], P)).toEqual({});
  const errs = checkPeriods([], [
    { ...P[0] }, { ...P[0], id: 'x', start: '08:30', end: '08:20' }, { ...P[1], code: '', start: '7:00' },
  ]);
  expect(errs.days).toMatch(/working day/);
  expect(errs['1.code']).toBe('Used twice');
  expect(errs['1.end']).toBe('After start');
  expect(errs['1.start']).toMatch(/Overlaps P1/);
  expect(errs['2.code']).toBe('Required');
  expect(errs['2.start']).toBe('Out of order');
});

test('timetable_updated notifications become timetable items', () => {
  const item = toNotifItem({ id: 'n', type: 'timetable_updated', title: 'Your class timetable was updated', body: 'Grade 3 A', createdAt: 'x', readAt: null, data: {} } as any);
  expect(item.type).toBe('timetable');
});
