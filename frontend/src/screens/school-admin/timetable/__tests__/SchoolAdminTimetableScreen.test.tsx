import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import SchoolAdminTimetableScreen from '../SchoolAdminTimetableScreen';
import { stubFetch } from '../../../../features/timetable/testUtils';

jest.mock('../../../../context/ThemeContext', () => ({ useTheme: () => require('../../../../features/timetable/testUtils').lightTheme }));
jest.mock('../../../../services/authHeader', () => ({ authHeader: async () => ({ Authorization: 'Bearer t' }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: (cb: any) => require('react').useEffect(() => { cb(); }, [cb]) }));
jest.mock('../../../../components/common/Header', () => {
  const { Text } = require('react-native');
  return function MockHeader({ title }: any) { return <Text>{title}</Text>; };
});
jest.mock('../../../../components/common/ScreenLayout', () => ({ children }: any) => children);

const tally = (p: number, d: number, total: number) => ({ published: p, drafts: d, scheduled: 0, notCreated: total - p, needsAttention: 0, total });
const OVERVIEW = {
  school: { name: 'Alpha', curriculum: 'IB', academicYear: '2026-2027' },
  counts: { teachers: 7, classes: 5, grades: 3, sections: 5, programmes: ['PYP'], lessons: 123, teacherTimetables: tally(2, 1, 7), classTimetables: tally(4, 0, 5) },
  periodSettings: { configured: true, workingDays: ['MON', 'TUE', 'WED', 'THU', 'FRI'], periods: 6, scopes: [''] },
  sync: { status: 'conflicts', errors: 1, warnings: 0, mismatches: 1, conflicts: 0, issues: [{ message: "Ravi Kumar's timetable has Grade 3 A Maths at Monday P1, but the class timetable has nothing then." }] },
  lastUpdated: { at: '2026-12-01T10:00:00Z', by: 'admin@alpha.test', label: 'Grade 3 A', kind: 'class', status: 'published' },
  recent: [{ id: 'v1', versionNo: 2, status: 'published', source: 'upload', effectiveFrom: null, publishedAt: null, publishedBy: null, updatedAt: '2026-12-01T10:00:00Z', updatedBy: 'admin@alpha.test', revision: 2, lessons: 30, validation: null, sourceFileName: null, kind: 'class', label: 'Grade 3 A', grade: 'Grade 3', section: 'A', teacherId: null }],
  today: '2026-12-04',
};
const OPTIONS = { teachers: [{ id: 't1', name: 'Ravi Kumar', email: 'ravi@alpha.test', subjects: ['Maths'] }], classes: [{ grade: 'Grade 3', section: 'A', label: 'Grade 3 A', programme: 'PYP' }], subjects: ['Maths'], rooms: ['R-101'], sessionTypes: [], periodTypes: [] };

beforeEach(() => {
  stubFetch(
    (u) => (u.includes('/manage/overview') ? { body: OVERVIEW } : undefined),
    (u) => (u.includes('/manage/options') ? { body: OPTIONS } : undefined),
    (u) => (u.includes('/manage/teachers') ? { body: { total: 1, page: 1, pageSize: 10, counts: { teachers: 7, published: 2, drafts: 1, needsAttention: 0 },
      teachers: [{ id: 't1', name: 'Ravi Kumar', email: 'ravi@alpha.test', subjects: ['Maths'], status: 'draft', lessons: 12, live: null, draft: null, scheduled: [], lastUpdated: null }] } } : undefined),
  );
});

test('overview shows the school\'s real counts and the sync problems', async () => {
  await render(<SchoolAdminTimetableScreen navigation={{}} route={{}} />);
  expect(await screen.findByText('123')).toBeTruthy(); // lessons a week
  expect(screen.getByText('7')).toBeTruthy();
  expect(screen.getByText('1 to fix')).toBeTruthy();
  expect(screen.getByText(/Ravi Kumar's timetable has Grade 3 A/)).toBeTruthy();
  expect(screen.getByText('4 of 5 classes published')).toBeTruthy();
});

test('Teacher Timetables tab lists teachers with status and subjects', async () => {
  await render(<SchoolAdminTimetableScreen navigation={{}} route={{}} />);
  await fireEvent.press(await screen.findByTestId('tt-tab-teachers'));
  expect(await screen.findByText('ravi@alpha.test')).toBeTruthy();
  expect(screen.getAllByText('Draft').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Maths').length).toBeGreaterThan(0);
});
