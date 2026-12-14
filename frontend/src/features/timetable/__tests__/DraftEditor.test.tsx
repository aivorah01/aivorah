import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import DraftEditor from '../components/DraftEditor';
import { stubFetch } from '../testUtils';

jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => require('../testUtils').lightTheme }));
jest.mock('../../../services/authHeader', () => ({ authHeader: async () => ({ Authorization: 'Bearer t' }) }));

const DRAFT: any = {
  id: 'd1', kind: 'class', grade: 'Grade 3', section: 'A', teacherId: null, targetKey: 'class:Grade 3|A', versionNo: 3, status: 'draft', title: '',
  periodDefs: [{ id: 'p1', code: 'P1', name: '', start: '08:00', end: '08:45', type: 'class' }], workingDays: ['MON', 'TUE'],
  entries: [{ id: 'e1', day: 'MON', periodId: 'p1', periodCode: 'P1', type: 'class', subject: 'Maths', teacherId: 't1', grade: 'Grade 3', section: 'A', room: 'R-101' }],
  effectiveFrom: null, source: 'upload', sourceFileName: '3A.xlsx', validation: null, revision: 4, updatedAt: '2026-12-01T10:00:00Z', updatedBy: 'admin@x.test',
};
const OPTIONS: any = { teachers: [{ id: 't1', name: 'Ravi Kumar', email: 'r@x', subjects: ['Maths'] }], classes: [], subjects: ['Maths', 'Science'], rooms: ['R-101'] };
const issue = { code: 'teacher_double_booked', severity: 'error', message: 'Ravi Kumar is in Grade 3 A and Grade 3 B at Monday P1 (08:00–08:45).', day: 'MON', periodId: 'p1', periodCode: 'P1', time: '', teacherId: 't1', teacherName: 'Ravi Kumar', grade: 'Grade 3', section: 'A', classLabel: 'Grade 3 A', room: 'R-101', versionId: 'd1', entryId: 'e1', targetKey: 'class:Grade 3|A' };
const validation = (errors: any[]) => ({ ok: errors.length === 0, errors, warnings: [], summary: { errors: errors.length, warnings: 0, conflicts: errors.length, mismatches: 0, byCode: {} }, checkedAt: '2026-12-01T10:00:00Z', schoolRevision: 1 });

test('a blocking conflict is shown with its day, period, teacher and room, and Publish stays disabled', async () => {
  const fetch = stubFetch((u) => (u.endsWith('/validate') ? { body: { validation: validation([issue]) } } : undefined));
  await render(<DraftEditor draft={DRAFT} label="Grade 3 A" options={OPTIONS} today="2026-12-04" onDone={jest.fn()} onReload={jest.fn()} />);
  await fireEvent.press(screen.getByTestId('tt-publish'));
  expect(await screen.findByTestId('tt-publish-modal')).toBeTruthy();
  expect(screen.getAllByText(/Ravi Kumar is in Grade 3 A and Grade 3 B at Monday P1/).length).toBeGreaterThan(0);
  expect(screen.getByTestId('tt-publish-confirm').props.accessibilityState.disabled).toBe(true);
  expect(fetch.mock.calls.some(([u]: any) => u.endsWith('/publish'))).toBe(false);
});

test('editing a cell keeps the change in the draft; Save Draft sends it with the revision', async () => {
  const fetch = stubFetch((u, init) => (u.endsWith('/drafts/d1') && init.method === 'PUT'
    ? { body: { draft: { ...DRAFT, revision: 5, entries: JSON.parse(init.body).entries }, dropped: [] } } : undefined));
  await render(<DraftEditor draft={DRAFT} label="Grade 3 A" options={OPTIONS} today="2026-12-04" onDone={jest.fn()} onReload={jest.fn()} />);
  if (screen.queryByTestId('tt-day-TUE')) await fireEvent.press(screen.getByTestId('tt-day-TUE'));
  await fireEvent.press(screen.getByTestId('tt-cell-TUE-P1'));
  await fireEvent.press(await screen.findByTestId('tt-cell-subject'));
  await fireEvent.press(await screen.findByText('Science'));
  await fireEvent.press(screen.getByTestId('tt-cell-apply'));
  expect(await screen.findByText('Unsaved changes')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('tt-save-draft'));
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  const body = JSON.parse(fetch.mock.calls[0][1].body);
  expect(body.revision).toBe(4);
  expect(body.entries.map((e: any) => `${e.day} ${e.subject}`).sort()).toEqual(['MON Maths', 'TUE Science']);
});

test('a stale save explains what happened and offers to reload', async () => {
  stubFetch(() => ({ status: 409, body: { error: 'This draft was changed by someone else since you opened it.', stale: true } }));
  const reload = jest.fn();
  await render(<DraftEditor draft={DRAFT} label="Grade 3 A" options={OPTIONS} today="2026-12-04" onDone={jest.fn()} onReload={reload} />);
  if (screen.queryByTestId('tt-day-TUE')) await fireEvent.press(screen.getByTestId('tt-day-TUE'));
  await fireEvent.press(screen.getByTestId('tt-cell-TUE-P1'));
  await fireEvent.press(await screen.findByTestId('tt-cell-subject'));
  await fireEvent.press(await screen.findByText('Science'));
  await fireEvent.press(screen.getByTestId('tt-cell-apply'));
  await fireEvent.press(screen.getByTestId('tt-save-draft'));
  await fireEvent.press(await screen.findByText('Reload the newest version'));
  expect(reload).toHaveBeenCalled();
});
