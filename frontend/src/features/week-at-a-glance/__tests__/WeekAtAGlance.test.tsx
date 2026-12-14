import React from 'react';
import { Text } from 'react-native';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import WeekAtAGlanceCard from '../components/WeekAtAGlanceCard';
import WeekAtAGlanceView from '../components/WeekAtAGlanceView';
import { useScheduleTab } from '../components/ScheduleTabs';
import { fetchWeekAtAGlance } from '../api/weekAtAGlanceApi';

jest.mock('../../../context/ThemeContext', () => {
  const { studentLightColors } = jest.requireActual('../../../theme');
  return { useTheme: () => ({ colors: studentLightColors, isDark: false }) };
});
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
jest.mock('../api/weekAtAGlanceApi', () => ({ fetchWeekAtAGlance: jest.fn() }));

const mockFetch = fetchWeekAtAGlance as jest.Mock;

const days = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']
  .map((date) => ({ date, isToday: date === '2026-11-26', total: 0, completed: 0, due: 0, overdue: 0, events: 0 }));

function studentWeek(over: any = {}) {
  return {
    role: 'student',
    week: { start: '2026-11-23', end: '2026-11-29', today: '2026-11-26' },
    student: { id: 's1', name: 'Asha', grade: 'Grade 6', section: 'A' },
    items: [
      { id: 'assignment:a1', kind: 'assignment', sourceType: 'assignment', sourceId: 'a1', title: 'Fractions worksheet', subtitle: 'Mathematics', subject: 'Mathematics', date: '2026-11-26', time: null, status: 'due_today' },
      { id: 'event:e1', kind: 'event', sourceType: 'schedule_event', sourceId: 'e1', title: 'Science lesson', subtitle: null, subject: null, date: '2026-11-25', time: '09:00', status: 'scheduled' },
      { id: 'topic:x', kind: 'practice', sourceType: 'topic', sourceId: 'Decimals', title: 'Decimals', subtitle: 'best 40%', subject: 'Mathematics', date: '2026-11-24', time: null, status: 'recommended' },
    ],
    days,
    filters: [
      { key: 'all', label: 'All', count: 3 },
      { key: 'event', label: 'Events', count: 1 },
      { key: 'assignment', label: 'Assignments', count: 1 },
      { key: 'practice', label: 'Practice', count: 1 },
    ],
    summary: { total: 3, tasks: 1, completed: 0, dueToday: 1, upcoming: 0, overdue: 0, assignments: 1, assessments: 0, events: 1, topicsPractised: 1, recommendedPractice: 1, averageScore: 40 },
    ...over,
  };
}

function teacherWeek(over: any = {}) {
  return {
    role: 'teacher',
    week: { start: '2026-11-23', end: '2026-11-29', today: '2026-11-26' },
    classes: [
      { key: 'Grade 6|A', grade: 'Grade 6', section: 'A', label: 'Grade 6 A', homeroom: true },
      { key: 'Grade 7|B', grade: 'Grade 7', section: 'B', label: 'Grade 7 B', homeroom: false },
    ],
    class: { key: 'Grade 6|A', grade: 'Grade 6', section: 'A', label: 'Grade 6 A', homeroom: true, studentCount: 2 },
    items: [],
    days,
    filters: [{ key: 'all', label: 'All', count: 0 }],
    summary: { studentCount: 2, sessions: 0, assignments: 4, assessments: 2, submissions: 12, toReview: 3, needSupport: 1, dueToday: 0 },
    support: [{ studentId: 's2', name: 'Ben', reasons: ['1 overdue'] }],
    ...over,
  };
}

beforeEach(() => mockFetch.mockReset());

describe('dashboard card', () => {
  test('shows a loading state, then today and the weekly summary from the server', async () => {
    let resolve: (v: any) => void = () => {};
    mockFetch.mockReturnValue(new Promise((r) => { resolve = r; }));
    await render(<WeekAtAGlanceCard role="student" navigation={{ navigate: jest.fn() }} />);
    expect(screen.getByTestId('wag-loading')).toBeTruthy();
    await act(async () => { resolve(studentWeek()); });
    expect(await screen.findByText('Fractions worksheet')).toBeTruthy();
    expect(screen.getByText('Today · Thu, 26 Nov')).toBeTruthy();
    expect(screen.getByText(/recommended practice/)).toBeTruthy();
    // Only today's items on the card — not Wednesday's lesson
    expect(screen.queryByText('Science lesson')).toBeNull();
  });

  test('error shows Retry, which loads again', async () => {
    mockFetch.mockRejectedValueOnce(new Error('Could not reach the schedule service.'));
    mockFetch.mockResolvedValueOnce(studentWeek());
    await render(<WeekAtAGlanceCard role="student" navigation={{ navigate: jest.fn() }} />);
    expect(await screen.findByText('Could not reach the schedule service.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('wag-retry'));
    expect(await screen.findByText('Fractions worksheet')).toBeTruthy();
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  test('"View Full Week" opens Schedule on the Week at a Glance tab (parent keeps the child)', async () => {
    mockFetch.mockResolvedValue(studentWeek({ role: 'parent', children: [{ id: 's1', name: 'Asha', grade: 'Grade 6', section: 'A' }] }));
    const navigation = { navigate: jest.fn() };
    await render(<WeekAtAGlanceCard role="parent" childId="s1" navigation={navigation} />);
    await screen.findByText('Fractions worksheet');
    expect(mockFetch).toHaveBeenCalledWith(expect.objectContaining({ childId: 's1' }));
    await fireEvent.press(screen.getByTestId('wag-view-full-week'));
    expect(navigation.navigate).toHaveBeenCalledWith('ParentSchedule', expect.objectContaining({ tab: 'week', childId: 's1' }));
  });

  test('teacher card shows the class counts from the server', async () => {
    mockFetch.mockResolvedValue(teacherWeek());
    await render(<WeekAtAGlanceCard role="teacher" navigation={{ navigate: jest.fn() }} />);
    expect(await screen.findByText('Submissions to review')).toBeTruthy();
    expect(screen.getByLabelText('3 Submissions to review')).toBeTruthy();
    expect(screen.getByLabelText('1 Students need support')).toBeTruthy();
  });
});

describe('full view (Schedule tab)', () => {
  test('filters only offer what the week has, and filter the list', async () => {
    mockFetch.mockResolvedValue(studentWeek());
    await render(<WeekAtAGlanceView role="student" navigation={{ navigate: jest.fn() }} />);
    await screen.findByText('Science lesson');
    expect(screen.queryByTestId('wag-filter-assessment')).toBeNull();
    await fireEvent.press(screen.getByTestId('wag-filter-practice'));
    expect(screen.queryByText('Science lesson')).toBeNull();
    expect(screen.getByText('Decimals')).toBeTruthy();
  });

  test('selecting a day shows only that day; tapping it again shows the week', async () => {
    mockFetch.mockResolvedValue(studentWeek());
    await render(<WeekAtAGlanceView role="student" navigation={{ navigate: jest.fn() }} />);
    await screen.findByText('Science lesson');
    await fireEvent.press(screen.getByTestId('wag-day-2026-11-26'));
    expect(screen.queryByText('Science lesson')).toBeNull();
    expect(screen.getByText('Fractions worksheet')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('wag-day-2026-11-26'));
    expect(screen.getByText('Science lesson')).toBeTruthy();
  });

  test('next week asks the server for the next Monday', async () => {
    mockFetch.mockResolvedValue(studentWeek());
    await render(<WeekAtAGlanceView role="student" navigation={{ navigate: jest.fn() }} />);
    await screen.findByText('Science lesson');
    const first = mockFetch.mock.calls[0][0].weekStart;
    await fireEvent.press(screen.getByTestId('wag-next'));
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    const next = mockFetch.mock.calls[1][0].weekStart;
    expect(new Date(next).getTime() - new Date(first).getTime()).toBe(7 * 86400000);
  });

  test('items open the existing screens; events switch to the Calendar tab', async () => {
    mockFetch.mockResolvedValue(studentWeek());
    const navigation = { navigate: jest.fn() };
    const onShowCalendar = jest.fn();
    await render(<WeekAtAGlanceView role="student" navigation={navigation} onShowCalendar={onShowCalendar} />);
    await fireEvent.press(await screen.findByTestId('wag-item-assignment:a1'));
    expect(navigation.navigate).toHaveBeenCalledWith('Assignments');
    await fireEvent.press(screen.getByTestId('wag-item-event:e1'));
    expect(onShowCalendar).toHaveBeenCalled();
  });

  test('teacher picks one of their classes; the server is asked for that class', async () => {
    mockFetch.mockResolvedValue(teacherWeek());
    await render(<WeekAtAGlanceView role="teacher" navigation={{ navigate: jest.fn() }} />);
    await screen.findByTestId('wag-pick-Grade 7|B');
    expect(screen.getByText('Nothing scheduled for this week.')).toBeTruthy();
    expect(screen.getByText('Ben')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('wag-pick-Grade 7|B'));
    await waitFor(() => expect(mockFetch).toHaveBeenLastCalledWith(expect.objectContaining({ classKey: 'Grade 7|B' })));
  });

  test('teacher with no classes gets an empty state, not fake data', async () => {
    mockFetch.mockResolvedValueOnce(teacherWeek({ classes: [], class: null, support: [] }));
    await render(<WeekAtAGlanceView role="teacher" navigation={{ navigate: jest.fn() }} />);
    expect(await screen.findByText(/You have no classes yet/)).toBeTruthy();
  });

  test('parent with no linked child gets the Add Child empty state', async () => {
    mockFetch.mockResolvedValueOnce(studentWeek({ role: 'parent', children: [], student: null, items: [] }));
    await render(<WeekAtAGlanceView role="parent" navigation={{ navigate: jest.fn() }} />);
    expect(await screen.findByText('Add your child to see their week.')).toBeTruthy();
  });
});

describe('useScheduleTab', () => {
  function Probe({ route }: { route: any }) {
    const [tab] = useScheduleTab(route);
    return <Text testID="tab">{tab}</Text>;
  }

  test('sidebar → Calendar; View Full Week → Week at a Glance; a notification → Calendar', async () => {
    const { rerender } = await render(<Probe route={{ params: undefined }} />);
    expect(screen.getByTestId('tab').props.children).toBe('calendar');
    await rerender(<Probe route={{ params: { tab: 'week', openedAt: 1 } }} />);
    expect(screen.getByTestId('tab').props.children).toBe('week');
    await rerender(<Probe route={{ params: { tab: 'week', openedAt: 1, highlightId: 'ev1' } }} />);
    expect(screen.getByTestId('tab').props.children).toBe('calendar');
  });
});
