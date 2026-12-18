import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import TeacherScheduleScreen from '../../TeacherScheduleScreen.web';

jest.mock('@react-navigation/native', () => ({ useFocusEffect: jest.fn() }));
jest.mock('../../../../../context/AuthContext', () => ({ useAuth: () => ({ user: { email: 'teacher@school.test' } }) }));
jest.mock('../../../../../context/ThemeContext', () => ({ useTheme: () => ({ colors: jest.requireActual('../../../../../theme').lightColors, isDark: false }) }));
jest.mock('../../../../../components/common/Header', () => () => null);
jest.mock('../../../../../components/common/ScreenLayout', () => ({ __esModule: true, default: ({ children }: any) => children }));
jest.mock('../../../../../services/authHeader', () => ({ authHeader: async () => ({ Authorization: 'Bearer teacher' }) }));

const DATE = '2026-12-03';

test('Week at a Glance lists the week; Calendar opens the hourly calendar', async () => {
  let items: any[] = [];
  global.fetch = jest.fn(async (input, options) => {
    const url = new URL(String(input));
    if (url.pathname === '/schedule/teacher/events' && options?.method === 'POST') {
      const event = { id: 'e1', ...JSON.parse(String(options.body)) };
      items = [{ id: 'event:e1', sourceId: 'e1', sourceType: 'schedule_event', kind: 'event',
        status: 'scheduled', eventType: 'lesson', title: event.title, date: event.date, time: event.startTime, endTime: event.endTime, event }];
      return { ok: true, json: async () => event } as Response;
    }
    // The hourly calendar loads one day at a time.
    if (url.pathname === '/schedule/teacher') {
      const date = url.searchParams.get('date');
      return { ok: true, json: async () => (date === DATE ? [{ id: 'e1', title: 'Maths review', date: DATE, startTime: '10:00', endTime: '11:00', tag: 'lesson' }] : []) } as Response;
    }
    expect(url.searchParams.get('view')).toBe('teacher-calendar');
    return { ok: true, json: async () => ({ week: { start: '2026-11-29', end: '2026-12-05', today: DATE }, items }) } as Response;
  });
  await render(<TeacherScheduleScreen navigation={{ navigate: jest.fn() }} route={{ params: { date: DATE } }} />);
  expect(await screen.findByText('No activities scheduled for this week.')).toBeTruthy();
  expect(screen.queryByTestId('schedule-tab-timetable')).toBeNull();
  expect(screen.getAllByTestId(/^schedule-day-/)).toHaveLength(7);
  await fireEvent.press(screen.getByTestId(`schedule-day-${DATE}`));
  await fireEvent.press(screen.getByTestId('teacher-schedule-add-event-button'));
  await fireEvent.changeText(screen.getByTestId('teacher-schedule-modal-title-input'), 'Maths review');
  await fireEvent.press(screen.getByTestId('teacher-schedule-modal-confirm-button'));
  expect(await screen.findByRole('button', { name: 'Maths review' })).toBeTruthy();
  await fireEvent.press(screen.getByTestId('schedule-tab-calendar'));
  // Not the week list: the calendar with its own agenda and New Event button.
  expect(screen.queryAllByTestId(/^schedule-day-/)).toHaveLength(0);
  expect(await screen.findByTestId('teacher-schedule-agenda')).toBeTruthy();
  expect(screen.getByText('Events you create here are visible to students and parents in their Schedule screen.')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('schedule-tab-week'));
  expect(screen.getAllByTestId(/^schedule-day-/)).toHaveLength(7);
});
