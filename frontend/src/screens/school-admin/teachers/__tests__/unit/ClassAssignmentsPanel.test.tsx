import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import ClassAssignmentsPanel from '../../components/ClassAssignmentsPanel';
import { stubFetch } from '../../../../../features/timetable/testUtils';

jest.mock('../../../../../context/ThemeContext', () => ({ useTheme: () => require('../../../../../features/timetable/testUtils').lightTheme }));
jest.mock('../../../../../services/authHeader', () => ({ authHeader: async () => ({ Authorization: 'Bearer t' }) }));

const base = {
  teacher: { id: 't1', name: 'Priya Menon', email: 'priya@s.test', status: 'active', phone: null, joinedAt: '2026-01-01', profileSubjects: ['Mathematics'] },
  homeClasses: [{ grade: 'Grade 3', section: 'A', label: 'Grade 3 A', studentCount: 28, timetable: { status: 'published' } }],
  teaching: [
    { id: 'a1', teacherId: 't1', grade: 'Grade 5', section: 'B', label: 'Grade 5 B', subject: 'Mathematics', curriculum: 'IB PYP', academicYear: null, source: 'admin', revision: 3,
      timetable: { status: 'scheduled', periodsPerWeek: 4, periods: [{ day: 'MON', periodCode: 'P1', start: '08:00', end: '08:45', subject: 'Mathematics', room: '' }], upcomingFrom: null, upcomingPeriods: 0, draftPeriods: 0 } },
    { id: 'a2', teacherId: 't1', grade: 'Grade 6', section: 'A', label: 'Grade 6 A', subject: 'Science', curriculum: 'IB MYP', academicYear: null, source: 'admin', revision: 1,
      timetable: { status: 'none', periodsPerWeek: 0, periods: [], upcomingFrom: null, upcomingPeriods: 0, draftPeriods: 0 } },
  ],
  classes: [{ grade: 'Grade 4', section: 'A', label: 'Grade 4 A', studentCount: 30 }, { grade: 'Grade 5', section: 'B', label: 'Grade 5 B', studentCount: 32 }],
  curriculum: 'IB', academicYear: '2026-27',
};

test('shows the Home Class and each Teaching Class with its real timetable status', async () => {
  stubFetch((u) => (u.includes('/teachers/t1/assignments?') ? { body: base } : undefined));
  await render(<ClassAssignmentsPanel adminEmail="admin@s.test" teacherId="t1" />);
  expect(await screen.findByText('Grade 3 A')).toBeTruthy();
  expect(screen.getByText('Timetable published')).toBeTruthy();
  expect(screen.getByText('Scheduled')).toBeTruthy();
  expect(screen.getByText('4 periods / week')).toBeTruthy();
  expect(screen.getByText('No periods yet')).toBeTruthy();
});

test('add a teaching class: one section, chosen subjects, already-assigned subjects disabled', async () => {
  const fetch = stubFetch(
    (u) => (u.includes('/teachers/t1/assignments?') ? { body: base } : undefined),
    (u) => (u.includes('/school-admin/subjects') ? { body: { curriculum: 'IB PYP', subjects: ['Mathematics', 'Science'] } } : undefined),
    (u, init) => (u.includes('/teachers/t1/assignments') && init.method === 'POST' ? { status: 201, body: { ok: true, ids: ['n1'] } } : undefined),
  );
  await render(<ClassAssignmentsPanel adminEmail="admin@s.test" teacherId="t1" />);
  await fireEvent.press(await screen.findByTestId('add-teaching-class'));
  await fireEvent.press(screen.getByTestId('add-teaching-class-select'));
  const options = await screen.findAllByText('Grade 5 B');
  await fireEvent.press(options[options.length - 1]);
  expect(await screen.findByText('Mathematics (assigned)')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('subject-chip-Science'));
  await fireEvent.press(screen.getByTestId('add-teaching-save'));
  await waitFor(() => expect(fetch.mock.calls.some(([u, i]: any) => i?.method === 'POST')).toBe(true));
  const [, init] = fetch.mock.calls.find(([, i]: any) => i?.method === 'POST') as any;
  expect(JSON.parse(init.body)).toEqual({ grade: 'Grade 5', section: 'B', subjects: ['Science'] });
});

test('removing a class with periods explains the impact and reassigns through the timetable service', async () => {
  const fetch = stubFetch(
    (u) => (u.includes('/teachers/t1/assignments?') ? { body: base } : undefined),
    (u) => (u.includes('/assignments/a1/impact') ? { body: { assignment: base.teaching[0], periods: base.teaching[0].timetable.periods, periodsPerWeek: 4, draftPeriods: 0,
      upcomingFrom: null, upcomingPeriods: 0, hasPeriods: true, eligibleTeachers: [{ id: 't2', name: 'Rakesh Kulkarni' }],
      accessLost: ['Mathematics marks and reports in Grade 5 B'] } } : undefined),
    (u, init) => (u.includes('/timetable/manage/assignments/a1/end') && init.method === 'POST' ? { body: { ok: true, periodsChanged: 4, published: 1 } } : undefined),
  );
  await render(<ClassAssignmentsPanel adminEmail="admin@s.test" teacherId="t1" />);
  await fireEvent.press(await screen.findByTestId('remove-a1'));
  expect(await screen.findByText(/4 scheduled periods a week: Mon P1 08:00/)).toBeTruthy();
  expect(screen.getByText(/Priya Menon loses Mathematics marks and reports in Grade 5 B/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('reassign-teacher'));
  await fireEvent.press(await screen.findByText('Rakesh Kulkarni'));
  await fireEvent.press(screen.getByTestId('remove-confirm'));
  await waitFor(() => expect(fetch.mock.calls.some(([u]: any) => u.includes('/end'))).toBe(true));
  const [, init] = fetch.mock.calls.find(([u]: any) => u.includes('/end')) as any;
  expect(JSON.parse(init.body)).toEqual({ action: 'reassign', toTeacherId: 't2', revision: 3, acknowledgeWarnings: false });
  expect(await screen.findByText(/4 periods moved to Rakesh Kulkarni and published/)).toBeTruthy();
});

test('changing the Home Class sends who the admin saw, and warns whom it replaces', async () => {
  const fetch = stubFetch(
    (u) => (u.includes('/teachers/t1/assignments?') ? { body: base } : undefined),
    (u) => (u.includes('/school-admin/classes?') ? { body: { classes: [{ grade: 'Grade 4', section: 'A', studentCount: 30, classTeacherEmail: 'ravi@s.test', classTeacherName: 'Ravi Kumar' }] } } : undefined),
    (u, init) => (u.includes('/class-teacher') && init.method === 'PATCH' ? { body: { ok: true } } : undefined),
  );
  await render(<ClassAssignmentsPanel adminEmail="admin@s.test" teacherId="t1" />);
  await fireEvent.press(await screen.findByTestId('home-class-change'));
  await fireEvent.press(await screen.findByTestId('home-class-select'));
  await fireEvent.press(await screen.findByText('Grade 4 A'));
  expect(await screen.findByText('Replaces Ravi Kumar')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('home-class-save'));
  await waitFor(() => expect(fetch.mock.calls.some(([u]: any) => u.includes('/class-teacher'))).toBe(true));
  const [, init] = fetch.mock.calls.find(([u]: any) => u.includes('/class-teacher')) as any;
  expect(JSON.parse(init.body)).toEqual({ teacherEmail: 'priya@s.test', expectedTeacherEmail: 'ravi@s.test' });
});
