// SkillResultsScreen with its real API client; fetch is mocked.
import React from 'react';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import SkillResultsScreen from '../SkillResultsScreen';

jest.setTimeout(15000);

let mockUser: any;
jest.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../../../../services/authHeader', () => ({ authHeader: jest.fn(async () => ({ Authorization: 'Bearer tok' })) }));
jest.mock('../../../../config/assessmentServerUrl', () => ({ __esModule: true, default: 'http://as.test' }));
jest.mock('../../../../context/ThemeContext', () => ({ useTheme: () => ({ isDark: false, colors: require('../../../../theme').teacherLightColors }) }));
jest.mock('../../../../components/common/Header', () => {
  const { View, Text, TouchableOpacity } = require('react-native');
  return { __esModule: true, default: ({ title, onBack, showBack, renderContent }: any) => (
    <View><Text testID="page-title">{title}</Text>{showBack && <TouchableOpacity testID="back" onPress={onBack}><Text>Back</Text></TouchableOpacity>}{renderContent?.()}</View>
  ) };
});
jest.mock('../../../../components/common/ScreenLayout', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: ({ children }: any) => <View>{children}</View> };
});

const LEARNERS = {
  concepts: [{ id: 'add', title: 'Adding bigger numbers' }],
  learners: [
    { id: 'l1', name: 'Asha', grade: 'Grade 3', section: 'A', results: [{ conceptId: 'add', state: 'developing', memoryCheckAt: null }] },
    { id: 'l2', name: 'Bala', grade: '4', section: 'B', results: [] },
  ],
};
const DETAIL = {
  learner: { id: 'l1', name: 'Asha', grade: 'Grade 3', section: 'A' },
  concepts: [{
    id: 'add', title: 'Adding bigger numbers', description: '', subject: 'Mathematics', openSessionId: null, next: { code: 'next_check', purpose: 'check' },
    mastery: {
      state: 'insufficient_evidence', provisional: true, overall: null, scores: { conceptual: 0.5, accuracy: 0.6, independence: 0.3, application: null, reasoning: null },
      sufficient: false, missing: [{ code: 'sessions', have: 1, need: 2 }], below: ['accuracy'], flags: ['depends_on_hints'], counts: { items: 7, sessions: 1 },
      retention: null, retentionDueAt: null, retentionDue: false, configVersion: 'v',
    },
    hypotheses: [{ id: 'm1', title: 'Forgets to carry', confidence: 0.5, strength: 'possible', followUp: 'Where does the ten go?', questions: 1 }],
    timeline: [{ sessionId: 's1', purpose: 'diagnostic', title: 'First check', completedAt: '2026-12-20T06:00:00Z', correct: 4, total: 7, withHints: 2, written: 1 }],
  }],
};
const REVIEW = {
  id: 'r1', learner: { id: 'l1', name: 'Asha' }, concept: 'Adding bigger numbers', question: 'Why carry?', solution: 'Ten ones make one ten.', answer: 'because ten', followUpAnswer: null,
  prompted: false, answeredAt: '2026-12-20T06:00:00Z',
  suggestion: { status: 'evaluated', score: 0.5, reason: null, evidence: [], misconception: { id: 'm1', title: 'Forgets to carry', confidence: 0.5 } },
};
const json = (data: any, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => data });
let saveStatus: number;
const saves = () => (global.fetch as jest.Mock).mock.calls.filter(([, i]) => i.method === 'POST').map(([url, i]) => [url, JSON.parse(i.body)]);

beforeEach(() => {
  saveStatus = 200;
  mockUser = { role: 'teacher', schoolId: 's' };
  global.fetch = jest.fn((url: string, init: any) => {
    if (init.method === 'POST') return saveStatus === 200 ? json({ id: 'r1', saved: true }) : json({ error: 'Not saved' }, saveStatus);
    if (/\/learners(\?as=parent)?$/.test(url)) return json(LEARNERS);
    if (url.endsWith('/reviews')) return json({ reviews: [REVIEW] });
    return json(DETAIL);
  }) as any;
});

test('teacher: finds a student and opens the detail; possibilities are worded as possibilities', async () => {
  const user = userEvent.setup();
  await render(<SkillResultsScreen navigation={{}} />);
  expect(await screen.findByText('Adding bigger numbers: Still learning')).toBeTruthy();
  await user.type(screen.getByTestId('results-search'), 'ash');
  expect(screen.queryByText('Bala')).toBeNull();
  await user.press(screen.getByTestId('learner-l1'));
  await screen.findByTestId('learner-view');
  expect(screen.getByText('Not enough answers yet')).toBeTruthy();
  expect(screen.getByText('1 of 2 checks finished')).toBeTruthy();
  expect(screen.getByText('Forgets to carry (only a possibility, seen in 1 question)')).toBeTruthy();
  expect(screen.getAllByText('No answers yet')).toHaveLength(2);
  expect(screen.getByText(/20 Dec 2026: First check, 4 of 7 right, 2 with hints, 1 written/)).toBeTruthy();
  await user.press(screen.getByTestId('back'));
  expect(await screen.findByTestId('results-search')).toBeTruthy();
});

test('teacher: scores a written answer; the suggestion is never chosen for them', async () => {
  const user = userEvent.setup();
  await render(<SkillResultsScreen navigation={{}} />);
  await user.press(await screen.findByText('Answers to read (1)'));
  expect(screen.getByText('Computer’s suggestion: partly explained')).toBeTruthy();
  await user.press(screen.getByTestId('save-r1'));
  expect(saves()).toEqual([]); // nothing chosen, nothing saved
  await user.press(screen.getByTestId('score-r1-1'));
  await user.press(screen.getByTestId('mix-no-r1'));
  saveStatus = 500;
  await user.press(screen.getByTestId('save-r1'));
  expect(await screen.findByText('Not saved')).toBeTruthy();
  saveStatus = 200;
  await user.press(screen.getByTestId('save-r1'));
  await waitFor(() => expect(screen.getByTestId('reviews-empty')).toBeTruthy());
  expect(saves()[1]).toEqual(['http://as.test/v1/reviews/r1', { score: 1, misconceptionConfirmed: false }]);
});

test('parent: one child opens straight away, with no answers to read', async () => {
  mockUser = { role: 'parent' };
  (global.fetch as jest.Mock).mockImplementation((url: string) => json(/\/learners(\?as=parent)?$/.test(url) ? { ...LEARNERS, learners: [LEARNERS.learners[0]] } : DETAIL));
  await render(<SkillResultsScreen navigation={{}} />);
  await screen.findByTestId('learner-view');
  expect(screen.getByTestId('page-title').props.children).toBe('Asha');
  expect(screen.queryByTestId('tab-reviews')).toBeNull();
  expect((global.fetch as jest.Mock).mock.calls.every(([url]) => url.endsWith('?as=parent'))).toBe(true);
  expect((global.fetch as jest.Mock).mock.calls.some(([url]) => url.endsWith('/reviews'))).toBe(false);
});
