import React from 'react';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Share, StyleSheet } from 'react-native';
import TeacherAttendanceScreen from '../../TeacherAttendanceScreen';

jest.mock('@react-navigation/native', () => ({ usePreventRemove: jest.fn() }));
jest.mock('../../../../../config/firebase', () => ({
  auth: { authStateReady: jest.fn().mockResolvedValue(undefined), currentUser: { getIdToken: jest.fn().mockResolvedValue('tok') } },
}));
jest.mock('../../../../../context/ThemeContext', () => ({
  useTheme: () => ({ colors: { accentGreen: '#9a9', accentYellow: '#c90', accentRed: '#e33', accentBlue: '#258', onPrimary: '#fff', textDim: '#999', textMain: '#111', textMuted: '#666', textHeading: '#000', borderColor: '#ddd', cardDark: '#fff', bgDark: '#fafafa' } }),
}));
jest.mock('../../../../../components/common/Header', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- mocked header factory is hoisted
  const { Text } = require('react-native');
  return { __esModule: true, default: ({ title }: any) => <Text>{title}</Text> };
});
jest.mock('../../../../../components/common/ScreenLayout', () => ({ __esModule: true, default: ({ children }: any) => children }));

type Handler = (url: string, init?: any) => { ok?: boolean; status?: number; body: any };
function mockApi(handler: Handler) {
  global.fetch = jest.fn((url: string, init?: any) => {
    const r = handler(String(url), init);
    const day = url.includes('/attendance/class?') && Array.isArray(r.body?.students)
      ? new URLSearchParams(url.split('?')[1]).get('date') : null;
    return Promise.resolve({ ok: r.ok ?? true, status: r.status ?? 200, json: async () => day ? { ...r.body, date: day } : r.body });
  }) as any;
}
const calls = () => (global.fetch as jest.Mock).mock.calls.map((c) => String(c[0]));

const CLASSES = { classes: [{ grade: 'Grade 5', section: 'A' }, { grade: 'Grade 5', section: 'B' }] };
const ROSTER = { date: '2026-09-15', students: [{ id: 's1', name: 'Asha Rao', status: 'present' }, { id: 's2', name: 'Ben Das', status: null }] };

describe('TeacherAttendanceScreen', () => {
  test('a teacher with no class sees "No classes assigned" and no chips', async () => {
    mockApi(() => ({ body: { classes: [] } }));
    await render(<TeacherAttendanceScreen navigation={{}} route={{ params: {} }} />);
    expect(await screen.findByTestId('attendance-empty')).toBeTruthy();
    expect(screen.getByText('No classes assigned')).toBeTruthy();
    expect(screen.queryByTestId('attendance-class-Grade 5-A')).toBeNull();
  });

  test('loads the first class and offers only authorized classes in the picker', async () => {
    mockApi((url) => (url.includes('/classes/mine') ? { body: CLASSES } : { body: ROSTER }));
    const user = userEvent.setup();
    await render(<TeacherAttendanceScreen navigation={{}} route={{ params: {} }} />);
    await screen.findByTestId('attendance-row-s1');
    expect(screen.getByTestId('attendance-status-s1-present').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('attendance-status-s1-absent').props.accessibilityState).toMatchObject({ selected: false });
    await user.press(screen.getByTestId('attendance-class-picker'));
    expect(await screen.findByTestId('attendance-class-Grade 5-A')).toBeTruthy();
    expect(screen.getByTestId('attendance-class-Grade 5-B')).toBeTruthy();
    expect(calls().some((u) => u.includes('/attendance/class?grade=Grade+5&section=A'))).toBe(true);
  });

  test('saves a draft, submits with the new version and locks the day', async () => {
    const writes: any[] = [];
    mockApi((url, init) => {
      if (url.includes('/classes/mine')) return { body: CLASSES };
      if (url.includes('/attendance/save')) {
        const payload = JSON.parse(init.body);
        writes.push(payload);
        return { body: { success: true, version: writes.length + 4, finalized: payload.mode === 'submit', updatedAt: '2026-09-15T12:00:00Z' } };
      }
      return { body: { ...ROSTER, version: 4 } };
    });
    const user = userEvent.setup();
    await render(<TeacherAttendanceScreen navigation={{}} route={{ params: {} }} />);
    await user.press(await screen.findByTestId('attendance-status-s2-excused'));
    expect(screen.getByTestId('attendance-status-s2-excused').props.accessibilityState).toMatchObject({ selected: true });
    await user.press(screen.getByTestId('attendance-save'));
    expect(await screen.findByText('Draft saved.')).toBeTruthy();
    expect(writes[0]).toMatchObject({ mode: 'draft', version: 4, entries: [
      { studentId: 's1', status: 'present' }, { studentId: 's2', status: 'excused' },
    ] });
    await user.press(screen.getByTestId('attendance-submit'));
    await user.press(screen.getByRole('button', { name: 'Submit attendance' }));
    expect(await screen.findByText('Attendance submitted.')).toBeTruthy();
    expect(writes[1]).toMatchObject({ mode: 'submit', version: 5 });
    expect(screen.queryByTestId('attendance-submit')).toBeNull();
    expect(screen.getByTestId('attendance-status-s2-excused').props.accessibilityState.disabled).toBe(true);
  });

  test('typing a full date loads that day', async () => {
    mockApi((url) => (url.includes('/classes/mine') ? { body: CLASSES } : { body: ROSTER }));
    const user = userEvent.setup();
    await render(<TeacherAttendanceScreen navigation={{}} route={{ params: {} }} />);
    await screen.findByTestId('attendance-row-s1');
    await user.press(screen.getByTestId('attendance-date-picker'));
    const input = screen.getByTestId('attendance-date');
    await user.clear(input);
    await user.type(input, '2026-09-15');
    await user.press(screen.getByRole('button', { name: 'Go to date' }));
    await waitFor(() => expect(calls().some((u) => u.includes('date=2026-09-15'))).toBe(true));
  });

  test("a deep link to another teacher's class shows the error, no rows and no Save", async () => {
    mockApi((url) => (url.includes('/classes/mine') ? { body: { classes: [{ grade: 'Grade 5', section: 'A' }] } }
      : { ok: false, status: 403, body: { error: 'You are not the class teacher of this class' } }));
    await render(<TeacherAttendanceScreen navigation={{}} route={{ params: { grade: 'Grade 5', section: 'B' } }} />);
    expect(await screen.findByTestId('attendance-error')).toBeTruthy();
    expect(screen.getByText('You are not the class teacher of this class')).toBeTruthy();
    expect(screen.queryByTestId('attendance-save')).toBeNull();
    expect(calls().some((u) => u.includes('section=B'))).toBe(false);
  });

  test('stat cards and pills use Aivorah status tokens and incomplete attendance cannot be submitted', async () => {
    mockApi((url) => (url.includes('/classes/mine') ? { body: CLASSES } : { body: ROSTER }));
    await render(<TeacherAttendanceScreen navigation={{}} route={{ params: {} }} />);
    await screen.findByTestId('attendance-row-s1');
    const st = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);
    expect(st('attendance-stat-present').color).toBe('#9a9');
    expect(st('attendance-stat-absent').color).toBe('#e33');
    expect(st('attendance-stat-late').color).toBe('#c90');
    expect(st('attendance-stat-unmarked').color).toBe('#999');
    expect(st('attendance-stat-excused').color).toBe('#258');
    expect(st('attendance-status-s1-present').borderColor).toBe('#9a9');
    expect(screen.getByTestId('attendance-submit').props.accessibilityState.disabled).toBe(true);
  });

  test('history and analytics use saved range data and confirm before changing a dirty date', async () => {
    mockApi((url) => url.includes('/classes/mine') ? { body: CLASSES } : url.includes('/attendance/range') ? {
      body: { days: [], records: [
        { date: '2026-09-15', studentId: 's1', name: 'Asha Rao', status: 'late', identifier: '01' },
        { date: '2026-09-16', studentId: 's1', name: 'Asha Rao', status: 'excused', identifier: '01' },
      ] },
    } : { body: ROSTER });
    const user = userEvent.setup();
    await render(<TeacherAttendanceScreen navigation={{}} route={{ params: { date: '2026-09-15' } }} />);
    await user.press(await screen.findByTestId('attendance-status-s2-late'));
    await user.press(screen.getByRole('button', { name: 'Next day' }));
    expect(await screen.findByText('Discard unsaved changes?')).toBeTruthy();
    await user.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByTestId('attendance-unsaved')).toBeTruthy();
    await user.press(screen.getByRole('tab', { name: 'Attendance History' }));
    expect(await screen.findByText('Saved days this month')).toBeTruthy();
    await user.press(screen.getByRole('tab', { name: 'Analytics' }));
    expect(await screen.findByText('Attendance trend')).toBeTruthy();
    expect(screen.getAllByText('50%').length).toBeGreaterThan(0);
    expect(calls().some((url) => url.includes('from=2026-09-01&to=2026-09-30'))).toBe(true);
  });

  test('the individual report shares CSV for only the selected student', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    mockApi((url) => url.includes('/classes/mine') ? { body: CLASSES } : url.includes('/attendance/range') ? {
      body: { days: [], records: [
        { date: '2026-09-15', studentId: 's1', name: 'Asha Rao', status: 'present', identifier: '01' },
        { date: '2026-09-15', studentId: 's2', name: 'Ben Das', status: 'absent', identifier: '02' },
      ] },
    } : { body: ROSTER });
    try {
      const user = userEvent.setup();
      await render(<TeacherAttendanceScreen navigation={{}} route={{ params: { date: '2026-09-15' } }} />);
      await user.press(await screen.findByRole('tab', { name: 'Reports & Export' }));
      await user.press(await screen.findByRole('button', { name: 'Entire class' }));
      await user.press(screen.getByRole('button', { name: 'Asha Rao · 01' }));
      await user.press(screen.getByRole('button', { name: 'Share CSV' }));
      const csv = share.mock.calls[0][0].message;
      expect(csv).toContain('Asha Rao');
      expect(csv).not.toContain('Ben Das');
    } finally {
      share.mockRestore();
    }
  });
});
