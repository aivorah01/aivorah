import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import ClassDetailScreen from '../ClassDetailScreen';

let mockRole = 'teacher';
jest.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: mockRole, email: 'teacher@school.test' } }) }));
jest.mock('../../../../context/ThemeContext', () => ({ useTheme: () => ({ colors: { bgDark: '#fff', accentYellow: '#B8860B' } }) }));
jest.mock('../../../../components/common/Header', () => function MockHeader() { return null; });
jest.mock('../../../../components/common/ScreenLayout', () => ({ __esModule: true, default: ({ children }: any) => children }));
jest.mock('../../../class-portfolio/components/PortfolioFeed', () => ({
  __esModule: true,
  default: () => null,
  ClassPortfolioFeed: ({ studentId }: { studentId?: string }) => {
    const { Text } = require('react-native');
    return <Text>{studentId ? `Portfolio for ${studentId}` : 'Class portfolio'}</Text>;
  },
}));
jest.mock('../../../class-portfolio/hooks/usePortfolioPosts', () => ({
  usePortfolioPosts: () => ({ posts: [], loading: false, error: '' }),
}));
jest.mock('../../../class-portfolio/api/classPortfolioApi', () => ({
  fetchClassWorkspace: async () => ({
    students: [{ id: 's1', name: 'Asha', curriculum: 'CBSE' }],
    academicYear: '2026-27', assignmentCount: 4, completedAssignments: 2, learningOutcomes: [],
    skills: [], upcoming: [],
  }),
}));
jest.mock('../ClassResources', () => () => null);
jest.mock('../../../week-at-a-glance/components/WeekAtAGlanceCard', () => () => null);
jest.mock('../../../../screens/teacher/student-progress/hooks/useStudentRoster', () => ({ useStudentRoster: () => ({ students: [], loading: false }) }));
jest.mock('../../../../screens/teacher/student-progress/hooks/useStudentProgress', () => ({
  useStudentProgress: () => ({ summaryStudents: [], summaryTopics: [] }),
}));
jest.mock('../../../../screens/teacher/student-report/StudentReportScreen', () => ({ route, embedded }: any) => {
  const { Text } = require('react-native');
  return <Text>{embedded ? `Reports for ${route.params.grade} ${route.params.section}` : 'Standalone reports'}</Text>;
});
jest.mock('../../../../screens/teacher/student-progress/TeacherStudentProgressScreen', () => ({ route, embedded }: any) => {
  const { Text } = require('react-native');
  return <Text>{embedded ? `Progress for ${route.params.grade} ${route.params.section} ${route.params.studentId || ''}` : 'Standalone progress'}</Text>;
});

const route = { params: { grade: 'Grade 6', section: 'B', label: 'Grade 6 B' } };

test('teacher: My Classes → class → Student Reports opens that class’s student reports', async () => {
  mockRole = 'teacher';
  const navigation = { navigate: jest.fn() };
  await render(<ClassDetailScreen navigation={navigation} route={route} />);
  await fireEvent.press(screen.getByTestId('class-student-reports'));
  expect(screen.getByText('Reports for Grade 6 B')).toBeTruthy();
  expect(navigation.navigate).not.toHaveBeenCalled();
});

test('students and parents do not see it', async () => {
  mockRole = 'parent';
  await render(<ClassDetailScreen navigation={{ navigate: jest.fn() }} route={route} />);
  expect(screen.queryByTestId('class-student-reports')).toBeNull();
});

test('only the requested class tabs are visible and progress deep links retain the student ID', async () => {
  mockRole = 'teacher';
  const navigation = { navigate: jest.fn() };
  await render(<ClassDetailScreen navigation={navigation} route={{ params: { ...route.params, tab: 'progress', studentId: 's1' } }} />);
  expect(screen.getAllByRole('tab')).toHaveLength(4);
  expect(screen.queryByRole('tab', { name: 'Students' })).toBeNull();
  expect(screen.getByText('Progress for Grade 6 B s1')).toBeTruthy();
  await fireEvent.press(screen.getByRole('tab', { name: 'Class Feed' }));
  expect(screen.getByText('Class portfolio')).toBeTruthy();
});
