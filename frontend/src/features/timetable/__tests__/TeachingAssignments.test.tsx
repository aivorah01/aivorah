import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import CellEditor from '../components/CellEditor';
import TeachingAssignmentsPanel from '../components/TeachingAssignmentsPanel';
import { stubFetch } from '../testUtils';

jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => require('../testUtils').lightTheme }));
jest.mock('../../../services/authHeader', () => ({ authHeader: async () => ({ Authorization: 'Bearer t' }) }));

const OPTIONS: any = {
  teachers: [{ id: 'a', name: 'Anil', email: 'a@s' }, { id: 'm', name: 'Meera', email: 'm@s' }, { id: 'p', name: 'Priya', email: 'p@s' }],
  classes: [], subjects: ['Mathematics'], rooms: [], sessionTypes: [], periodTypes: [],
  assignments: [{ teacherId: 'p', grade: 'Grade 5', section: 'B', subject: 'Mathematics' }, { teacherId: 'm', grade: 'Grade 5', section: 'B', subject: 'Science' }],
};

test('the teacher picker lists the eligible teacher first, then teachers of the class, then others', async () => {
  await render(<CellEditor visible kind="class" day="TUE" classOf={{ grade: 'Grade 5', section: 'B' }}
    period={{ id: 'p2', code: 'P2', name: '', start: '08:45', end: '09:30', type: 'class' }}
    entries={[{ id: 'e', day: 'TUE', periodId: 'p2', periodCode: 'P2', type: 'class', subject: 'Mathematics', teacherId: null, grade: 'Grade 5', section: 'B', room: '' }]}
    options={OPTIONS} issues={[]} onApply={jest.fn()} onClose={jest.fn()} />);
  await fireEvent.press(screen.getByTestId('tt-cell-teacher'));
  const labels = (await screen.findAllByText(/^(Priya|Meera|Anil)$/)).map((n: any) => n.props.children);
  expect(labels).toEqual(['Priya', 'Meera', 'Anil']);
  expect(screen.getByText('Eligible: assigned Mathematics in this class')).toBeTruthy();
  expect(screen.getByText('Teaches Science here; not Mathematics')).toBeTruthy();
});

test('Teaching Assignments shows each class with its Home Class teacher and assignments', async () => {
  stubFetch(() => ({ body: { classes: [{ grade: 'Grade 5', section: 'B', label: 'Grade 5 B', programme: 'PYP', students: 32,
    homeClassTeacher: { id: 'r', name: 'Ananya Rao' }, published: true, periodsPerWeek: 30, subjects: ['Mathematics'],
    assignments: [{ id: 'x', teacherId: 'p', teacherName: 'Priya', subject: 'Mathematics', periodsPerWeek: 0 }], teachers: 1, lessonsWithoutTeacher: 2, lessonsNotAssigned: 0 }] } }));
  const open = jest.fn();
  await render(<TeachingAssignmentsPanel refreshKey={0} onOpenClass={open} />);
  expect(await screen.findByText('Grade 5 B')).toBeTruthy();
  expect(screen.getByText('Ananya Rao')).toBeTruthy();
  expect(screen.getByText('No periods yet')).toBeTruthy();
  expect(screen.getByText(/2 lessons without a teacher/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Open timetable'));
  expect(open).toHaveBeenCalledWith('Grade 5', 'B');
});
