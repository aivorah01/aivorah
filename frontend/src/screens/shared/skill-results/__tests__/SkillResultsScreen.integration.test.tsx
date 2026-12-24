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
const counts = (rightAlone: number, rightWithHelp: number, wrong: number, rightUnknown = 0) => ({ answers: rightAlone + rightWithHelp + wrong + rightUnknown, rightAlone, rightWithHelp, wrong, rightUnknown });
const PRACTICE = { learners: [
  { id: 'l1', name: 'Asha', grade: 'Grade 3', section: 'A', tests: 0, lastAt: null, counts: counts(0, 0, 0), topics: [] },
  { id: 'l9', name: 'Dev', grade: 'Grade 10', section: 'A', tests: 3, lastAt: '2026-12-22T06:00:00Z', counts: counts(3, 1, 6), topics: [{ topic: 'Polynomials', subject: 'Mathematics', level: 'needs_practice' }, { topic: 'Light', subject: 'Science', level: 'strong' }] },
] };
const answer = (o: any) => ({ question: 'What is 7 x 8?', type: 'mcq', options: ['54', '56', '63'], answer: '56', firstAnswer: '56', correctAnswer: '56', outcome: 'rightAlone', attempts: 1, hintShown: false, hint: 'Think of 7 x 7.', reasoning: '', feedback: '', ...o });
const PRACTICE_DETAIL = {
  learner: { id: 'l9', name: 'Dev', grade: 'Grade 10', section: 'A' }, counts: counts(3, 1, 6), limited: false,
  topics: [
    { topic: 'Polynomials', subject: 'Mathematics', grade: 'Grade 10', level: 'needs_practice', counts: counts(1, 1, 1), total: 2, lastAt: '2026-12-22T06:00:00Z', tests: [
      { id: 't1', at: '2026-12-22T06:00:00Z', score: 67, correct: 2, total: 3, seconds: 60, counts: counts(1, 1, 1), questions: [answer({}), answer({ outcome: 'rightWithHelp', hintShown: true }), answer({ outcome: 'wrong', firstAnswer: '54', answer: '63', attempts: 2, hintShown: true })] },
      { id: 't0', at: '2026-12-01T06:00:00Z', score: 40, correct: 2, total: 5, seconds: 60, counts: counts(0, 0, 0), questions: [] },
    ] },
    { topic: 'Light', subject: 'Science', grade: '10', level: 'strong', counts: counts(5, 0, 0), total: 1, lastAt: '2026-12-20T06:00:00Z', tests: [] },
  ],
};
const json = (data: any, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => data });
let saveStatus: number;
const saves = () => (global.fetch as jest.Mock).mock.calls.filter(([, i]) => i.method === 'POST').map(([url, i]) => [url, JSON.parse(i.body)]);

beforeEach(() => {
  saveStatus = 200;
  mockUser = { role: 'teacher', schoolId: 's' };
  global.fetch = jest.fn((url: string, init: any) => {
    if (init.method === 'POST') return saveStatus === 200 ? json({ id: 'r1', saved: true }) : json({ error: 'Not saved' }, saveStatus);
    if (/\/practice\/learners(\?as=parent)?$/.test(url)) return json(PRACTICE);
    if (url.includes('/practice/learners/')) return json(PRACTICE_DETAIL);
    if (/\/learners(\?as=parent)?$/.test(url)) return json(LEARNERS);
    if (url.endsWith('/reviews')) return json({ reviews: [REVIEW] });
    return json(DETAIL);
  }) as any;
});

test('teacher: finds a student and opens the detail; possibilities are worded as possibilities', async () => {
  const user = userEvent.setup();
  await render(<SkillResultsScreen navigation={{}} />);
  await user.press(await screen.findByTestId('tab-checks'));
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
  const user = userEvent.setup();
  (global.fetch as jest.Mock).mockImplementation((url: string) => json(
    /practice\/learners\?/.test(url) ? { learners: [PRACTICE.learners[0]] } : url.includes('/practice/') ? { ...PRACTICE_DETAIL, topics: [] }
      : /\/learners(\?as=parent)?$/.test(url) ? { ...LEARNERS, learners: [LEARNERS.learners[0]] } : DETAIL));
  await render(<SkillResultsScreen navigation={{}} />);
  expect(await screen.findByTestId('practice-none')).toBeTruthy();
  await user.press(screen.getByTestId('tab-checks'));
  await screen.findByTestId('learner-view');
  expect(screen.getByTestId('page-title').props.children).toBe('Asha');
  expect(screen.queryByTestId('tab-reviews')).toBeNull();
  expect((global.fetch as jest.Mock).mock.calls.every(([url]) => url.endsWith('?as=parent'))).toBe(true);
  expect((global.fetch as jest.Mock).mock.calls.some(([url]) => url.endsWith('/reviews'))).toBe(false);
});

test('every class is listed; a search by topic finds the student and opens that topic, with each answer', async () => {
  mockUser = { role: 'school_admin' };
  const user = userEvent.setup();
  await render(<SkillResultsScreen navigation={{}} />);
  expect(await screen.findByText('Polynomials: Needs practice')).toBeTruthy();
  expect(screen.getByText('No practice test finished yet')).toBeTruthy(); // Asha is listed too
  await user.type(screen.getByTestId('practice-search'), 'polyn');
  expect(screen.queryByTestId('practice-l1')).toBeNull();
  await user.press(screen.getByTestId('practice-l9'));
  await screen.findByTestId('practice-view');
  expect(screen.getByTestId('page-title').props.children).toBe('Dev');
  expect(screen.getByTestId('topic-Polynomials')).toBeTruthy();
  expect(screen.queryByTestId('topic-Light')).toBeNull();
  expect(screen.getByLabelText('Right alone: 3')).toBeTruthy();
  expect(screen.getByLabelText('Wrong: 6')).toBeTruthy();
  expect(screen.getByText(/Only the mark was saved/)).toBeTruthy();
  await user.press(screen.getByTestId('test-t1'));
  expect(screen.getByText('1 try, no hint')).toBeTruthy();
  expect(screen.getByText('1 try, hint seen')).toBeTruthy();
  expect(screen.getByText('2 tries, hint seen')).toBeTruthy();
  expect(screen.getByText('54  (Picked first)')).toBeTruthy();
  expect(screen.getByText('63  (Picked second)')).toBeTruthy();
  expect(screen.getAllByText('56  (Picked, right answer)')).toHaveLength(2);
  await user.clear(screen.getByTestId('topic-search'));
  expect(screen.getByTestId('topic-Light')).toBeTruthy();
});

test('a progress page opens one student directly, and back shows the list', async () => {
  const user = userEvent.setup();
  const setParams = jest.fn();
  await render(<SkillResultsScreen navigation={{ setParams }} route={{ params: { learnerId: 'l9' } }} />);
  await screen.findByTestId('practice-view');
  expect(screen.getByTestId('page-title').props.children).toBe('Dev');
  await user.press(screen.getByTestId('back'));
  expect(setParams).toHaveBeenCalledWith({ learnerId: undefined, learnerName: undefined });
  expect(await screen.findByTestId('practice-search')).toBeTruthy();
});
