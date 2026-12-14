import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import TeacherMyClasses from '../TeacherMyClasses';
import { stubFetch } from '../../../timetable/testUtils';

jest.mock('../../../../context/ThemeContext', () => ({ useTheme: () => require('../../../timetable/testUtils').lightTheme }));
jest.mock('../../../../services/authHeader', () => ({ authHeader: async () => ({ Authorization: 'Bearer t' }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: (cb: any) => require('react').useEffect(() => { cb(); }, [cb]) }));

const card = (over: any) => ({ grade: 'Grade 4', section: 'A', label: 'Grade 4 A', kind: 'teaching', subjects: ['Mathematics'], studentCount: 30,
  classTeacherEmail: 'x@s.test', timetable: { status: 'not_scheduled', periodsPerWeek: 0 }, nextPeriod: null, ...over });

test('Home Classes and Teaching Classes are separate; a class without periods still shows; Open Class keeps the ClassDetail params', async () => {
  stubFetch(() => ({ body: {
    classes: [],
    homeClasses: [card({ grade: 'Grade 3', label: 'Grade 3 A', kind: 'home', subjects: [], studentCount: 28, timetable: { status: 'active', periodsPerWeek: 0 } })],
    teachingClasses: [
      card({}),
      card({ grade: 'Grade 5', section: 'B', label: 'Grade 5 B', subjects: ['Mathematics', 'Science'], timetable: { status: 'active', periodsPerWeek: 4 },
        nextPeriod: { day: 'MON', periodCode: 'P2', start: '08:45', end: '09:30', subject: 'Mathematics', room: 'R-201', isToday: true, inDays: 0 } }),
    ],
  } }));
  const navigate = jest.fn();
  await render(<TeacherMyClasses navigation={{ navigate }} />);
  expect(await screen.findByText('Home Classes')).toBeTruthy();
  expect(screen.getByText('Teaching Classes')).toBeTruthy();
  expect(screen.getByText('2 Classes')).toBeTruthy();
  expect(screen.getByText('No periods scheduled yet')).toBeTruthy();
  expect(screen.getByText('Timetable: 4 periods / week')).toBeTruthy();
  expect(screen.getByText(/Next: Today P2 · 08:45 · Mathematics · R-201/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('class-card-Grade 5 B'));
  expect(navigate).toHaveBeenCalledWith('ClassDetail', expect.objectContaining({ grade: 'Grade 5', section: 'B', label: 'Grade 5 B', classTeacherEmail: 'x@s.test' }));
});

test('a teacher with no Home Class but teaching classes still works', async () => {
  stubFetch(() => ({ body: { classes: [], homeClasses: [], teachingClasses: [card({})] } }));
  await render(<TeacherMyClasses navigation={{ navigate: jest.fn() }} />);
  expect(await screen.findByText(/You are not a Home Class teacher/)).toBeTruthy();
  expect(screen.getByText('Grade 4 A')).toBeTruthy();
});
