import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ClassTimetableView, TeacherTimetableView } from '../components/PortalTimetable';
import { stubFetch, lightTheme } from '../testUtils';

jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => require('../testUtils').lightTheme }));
jest.mock('../../../services/authHeader', () => ({ authHeader: async () => ({ Authorization: 'Bearer t' }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: (cb: any) => require('react').useEffect(() => { cb(); }, [cb]) }));
void lightTheme;

const PERIODS = [
  { id: 'p1', code: 'P1', name: '', start: '08:00', end: '08:45', type: 'class' },
  { id: 'l', code: 'LUNCH', name: 'Lunch', start: '08:45', end: '09:15', type: 'lunch' },
];
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const published = (label: string, subject: string, child: any = null) => ({
  empty: false, grade: 'Grade 3', section: 'A', label, child, upcoming: null,
  version: { id: 'v', versionNo: 2, publishedAt: '2026-12-01T10:00:00Z', effectiveFrom: null, updatedAt: '' },
  periodDefs: PERIODS, workingDays: DAYS,
  entries: DAYS.map((d) => ({ id: d, day: d, periodId: 'p1', periodCode: 'P1', type: 'class', subject, room: 'R-101', teacherId: 't', teacherName: 'Ravi Kumar', grade: '', section: '' })),
});

test('student: only the published class timetable, with teacher, room and lunch', async () => {
  const fetch = stubFetch((url) => (url.includes('/timetable/view/class') ? { body: published('Grade 3 A', 'Mathematics') } : undefined));
  await render(<ClassTimetableView role="student" />);
  expect(await screen.findByText('Grade 3 A timetable')).toBeTruthy();
  expect(screen.getAllByText('Mathematics').length).toBeGreaterThan(0);
  expect(screen.getAllByText(/Ravi Kumar/).length).toBeGreaterThan(0);
  expect(screen.getAllByText('Lunch').length).toBeGreaterThan(0);
  expect(fetch.mock.calls[0][0]).toMatch(/\/timetable\/view\/class\?$/);
});

test('student: nothing published is an empty state, not an error', async () => {
  stubFetch(() => ({ body: { empty: true, reason: 'not_published', grade: 'Grade 3', section: 'A', label: 'Grade 3 A', child: null, upcoming: { effectiveFrom: '2027-01-04' } } }));
  await render(<ClassTimetableView role="student" />);
  expect(await screen.findByText('No timetable published yet')).toBeTruthy();
  expect(screen.getByText(/A new timetable starts on/)).toBeTruthy();
});

test('network failure shows a retry, and retry loads the timetable', async () => {
  let fail = true;
  (global as any).fetch = jest.fn(async () => {
    if (fail) throw new TypeError('Failed to fetch');
    return { ok: true, status: 200, json: async () => published('Grade 3 A', 'Science') };
  });
  await render(<ClassTimetableView role="student" />);
  expect(await screen.findByText(/Could not reach the timetable service/)).toBeTruthy();
  fail = false;
  await fireEvent.press(screen.getByText('Try again'));
  expect(await screen.findByText('Grade 3 A timetable')).toBeTruthy();
});

test('parent: linked children only, with a child selector; asks for the chosen child', async () => {
  const fetch = stubFetch(
    (url) => (url.includes('/view/children') ? { body: { children: [{ id: 'k1', name: 'Asha', grade: 'Grade 3', section: 'A', label: 'Grade 3 A' }, { id: 'k2', name: 'Bala', grade: 'Grade 5', section: 'B', label: 'Grade 5 B' }] } } : undefined),
    (url) => (url.includes('childId=k1') ? { body: published('Grade 3 A', 'Mathematics', { id: 'k1', name: 'Asha' }) } : undefined),
  );
  await render(<ClassTimetableView role="parent" />);
  expect(await screen.findByText('Asha · Grade 3 A')).toBeTruthy();
  expect(screen.getByTestId('tt-child-select')).toBeTruthy();
  expect(fetch.mock.calls.some(([u]: any) => /childId=k1/.test(u))).toBe(true);
});

test('parent without linked children sees how to add one', async () => {
  stubFetch(() => ({ body: { children: [] } }));
  const add = jest.fn();
  await render(<ClassTimetableView role="parent" onAddChild={add} />);
  await fireEvent.press(await screen.findByText('Add child'));
  expect(add).toHaveBeenCalled();
});

test('teacher: own week with the class of each lesson, free periods and a clash warning', async () => {
  stubFetch(() => ({ body: {
    empty: false, reason: null, source: 'teacher', version: { publishedAt: '2026-12-01T10:00:00Z' }, periodDefs: PERIODS, workingDays: DAYS,
    entries: [{ id: 'a', day: 'MON', periodId: 'p1', periodCode: 'P1', type: 'class', subject: 'Maths', classLabel: 'Grade 3 A', room: 'R-101', grade: 'Grade 3', section: 'A', teacherId: null },
      { id: 'b', day: 'TUE', periodId: 'p1', periodCode: 'P1', type: 'meeting', subject: 'Staff meeting', classLabel: '', room: '', grade: '', section: '', teacherId: null }],
    clashes: [{ day: 'MON', periodCode: 'P1', classes: ['Grade 3 A', 'Grade 4 B'] }], homerooms: [], teacherName: 'Ravi',
  } }));
  await render(<TeacherTimetableView />);
  expect(await screen.findByText('My Timetable')).toBeTruthy();
  expect(screen.getByText('Your published teacher timetable · updated ' + new Date('2026-12-01T10:00:00Z').toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }))).toBeTruthy();
  expect(screen.getByText('You are in two classes at once')).toBeTruthy();
});
