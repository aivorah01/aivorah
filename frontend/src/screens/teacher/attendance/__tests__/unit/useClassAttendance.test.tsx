import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { useClassAttendance } from '../../hooks/useClassAttendance';

const mockFetchClass = jest.fn();
const mockSave = jest.fn();
jest.mock('../../../../../services/attendanceClient', () => ({
  fetchAttendanceDay: (...a: any[]) => mockFetchClass(...a),
  writeAttendanceDay: (...a: any[]) => mockSave(...a),
}));

const cls = { grade: 'Grade 5', section: 'A' };

function Harness({ date = '2026-09-15' }: { date?: string }) {
  const h = useClassAttendance(cls, date);
  return (
    <>
      <Text testID="statuses">{h.students.map((s) => `${s.id}:${s.status}`).join(',')}</Text>
      <Text testID="error">{String(h.loadError)}</Text>
      <Text testID="message">{h.message ? `${h.message.kind}|${h.message.text}` : 'none'}</Text>
      <TouchableOpacity testID="absent-a" onPress={() => h.mark('a', 'absent')}><Text>x</Text></TouchableOpacity>
      <TouchableOpacity testID="all" onPress={() => h.bulkMark('present')}><Text>x</Text></TouchableOpacity>
      <TouchableOpacity testID="undo" onPress={h.undoBulk}><Text>x</Text></TouchableOpacity>
      <TouchableOpacity testID="save" onPress={() => h.save('draft')}><Text>x</Text></TouchableOpacity>
    </>
  );
}

beforeEach(() => {
  mockFetchClass.mockReset().mockResolvedValue({ version: 2, state: 'recorded', students: [{ id: 'a', name: 'A', status: 'present' }, { id: 'b', name: 'B', status: null }] });
  mockSave.mockReset().mockResolvedValue({ success: true, version: 3, finalized: false });
});

describe('useClassAttendance', () => {
  test('loads the roster for the class and day', async () => {
    await render(<Harness />);
    await waitFor(() => expect(screen.getByTestId('statuses').props.children).toBe('a:present,b:null'));
    expect(mockFetchClass).toHaveBeenCalledWith('Grade 5', 'A', '2026-09-15');
  });

  test('saving sends a versioned draft and shows an inline success message', async () => {
    const user = userEvent.setup();
    await render(<Harness />);
    await waitFor(() => expect(screen.getByTestId('statuses').props.children).toBe('a:present,b:null'));
    await user.press(screen.getByTestId('absent-a'));
    await user.press(screen.getByTestId('save'));
    await waitFor(() => expect(screen.getByTestId('message').props.children).toBe('success|Draft saved.'));
    expect(mockSave).toHaveBeenCalledWith({ grade: 'Grade 5', section: 'A', date: '2026-09-15', mode: 'draft', version: 2, entries: [
      { studentId: 'a', status: 'absent', note: '' }, { studentId: 'b', status: null, note: '' },
    ] });
  });

  test('a failed save shows the error inline', async () => {
    mockSave.mockRejectedValue(new Error('Not your class'));
    const user = userEvent.setup();
    await render(<Harness />);
    await waitFor(() => expect(screen.getByTestId('statuses').props.children).toBe('a:present,b:null'));
    await user.press(screen.getByTestId('save'));
    await waitFor(() => expect(screen.getByTestId('message').props.children).toBe('error|Not your class'));
  });

  test('a load error empties the roster and reports it', async () => {
    mockFetchClass.mockRejectedValue(new Error('Forbidden'));
    await render(<Harness />);
    await waitFor(() => expect(screen.getByTestId('error').props.children).toBe('Forbidden'));
    expect(screen.getByTestId('statuses').props.children).toBe('');
  });

  test('bulk present preserves an existing absence and can be undone', async () => {
    const user = userEvent.setup();
    await render(<Harness />);
    await waitFor(() => expect(screen.getByTestId('statuses').props.children).toBe('a:present,b:null'));
    await user.press(screen.getByTestId('absent-a'));
    await user.press(screen.getByTestId('all'));
    expect(screen.getByTestId('statuses').props.children).toBe('a:absent,b:present');
    await user.press(screen.getByTestId('undo'));
    expect(screen.getByTestId('statuses').props.children).toBe('a:absent,b:null');
  });

  test('an incomplete date does not reload', async () => {
    await render(<Harness date="2026-09" />);
    await new Promise((r) => setTimeout(r, 20));
    expect(mockFetchClass).not.toHaveBeenCalled();
  });
});
