// SkillResultsScreen with its real API client; fetch is mocked.
import React from 'react';
import { render, screen, userEvent, waitFor, within } from '@testing-library/react-native';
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
const measures = (conceptual: number | null, accuracy: number | null, independence: number | null, application: number | null, reasoning: number | null, below: string[] = []) => ({ scores: { conceptual, accuracy, independence, application, reasoning }, below });
const chapter = (kind: string, name: string | null, no: number | null, topics: string[], m: any, students = 1) => ({ kind, chapter: name, chapterNo: no, grade: kind === 'chapter' ? 'Grade 10' : null, students, topics, measures: m });
const MATHS = { subject: 'Mathematics', students: 1, measures: measures(null, 0.67, 0.33, null, 0.4, ['accuracy']), chapters: [chapter('chapter', 'Polynomials and more', 2, ['Polynomials'], measures(null, 0.67, 0.33, null, 0.4, ['accuracy']))] };
const SCIENCE = { subject: 'Science', students: 1, measures: measures(null, 1, 1, null, null), chapters: [chapter('other', null, null, ['Light'], measures(null, 1, 1, null, null))] };
const CHECKS = { subject: 'Mathematics', students: 1, measures: measures(0.5, 0.6, 0.3, null, null), chapters: [chapter('skill_check', null, null, ['Adding bigger numbers'], measures(0.5, 0.6, 0.3, null, null))] };
const PRACTICE = { chaptersComplete: true, subjects: [{ ...MATHS, students: 2 }, SCIENCE], classes: [
  { grade: 'Grade 10', section: 'A', students: 1, tested: 1, measures: measures(0.75, 0.71, 0.64, 1, 0.67), subjects: [MATHS, SCIENCE] },
  { grade: 'Grade 4', section: 'B', students: 1, tested: 0, measures: measures(null, null, null, null, null), subjects: [] },
  { grade: 'Grade 3', section: 'A', students: 1, tested: 1, measures: measures(0.5, 0.6, 0.3, null, null), subjects: [CHECKS] },
], learners: [
  { id: 'l1', name: 'Asha', grade: 'Grade 3', section: 'A', tests: 0, lastAt: null, counts: counts(0, 0, 0), topics: [], checks: [{ conceptId: 'add', title: 'Adding bigger numbers', state: 'developing' }], measures: measures(0.5, 0.6, 0.3, null, null) },
  { id: 'l2', name: 'Bala', grade: '4', section: 'B', tests: 0, lastAt: null, counts: counts(0, 0, 0), topics: [], checks: [], measures: measures(null, null, null, null, null) },
  { id: 'l9', name: 'Dev', grade: 'Grade 10', section: 'A', tests: 3, lastAt: '2026-12-22T06:00:00Z', counts: counts(3, 1, 6), topics: [{ topic: 'Polynomials', subject: 'Mathematics', level: 'needs_practice' }, { topic: 'Light', subject: 'Science', level: 'strong' }], checks: [], measures: measures(0.75, 0.71, 0.64, 1, 0.67) },
] };
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();
const answer = (o: any) => ({ question: 'What is 7 x 8?', type: 'mcq', options: ['54', '56', '63'], answer: '56', firstAnswer: '56', correctAnswer: '56', outcome: 'rightAlone', attempts: 1, hintShown: false, hint: 'Think of 7 x 7.', reasoning: '', feedback: '', ...o });
const PRACTICE_DETAIL = {
  learner: { id: 'l9', name: 'Dev', grade: 'Grade 10', section: 'A' }, counts: counts(3, 1, 6), limited: false, chaptersComplete: false, subjects: [MATHS, SCIENCE], classes: [], measures: measures(0.75, 0.71, 0.64, 1, 0.67),
  topics: [
    { topic: 'Polynomials', subject: 'Mathematics', grade: 'Grade 10', level: 'needs_practice', counts: counts(1, 1, 1), measures: measures(null, 0.67, 0.33, null, 0.4, ['reasoning']), total: 2, lastAt: '2026-12-22T06:00:00Z', tests: [
      { id: 't1', at: daysAgo(0), scores: measures(null, 0.67, 0.33, null, 0.4).scores, score: 67, correct: 2, total: 3, seconds: 60, counts: counts(1, 1, 1), questions: [answer({}), answer({ outcome: 'rightWithHelp', hintShown: true }), answer({ outcome: 'wrong', firstAnswer: '54', answer: '63', attempts: 2, hintShown: true })] },
      { id: 't0', at: daysAgo(14), scores: measures(null, 0.4, null, null, null).scores, score: 40, correct: 2, total: 5, seconds: 60, counts: counts(0, 0, 0), questions: [] },
    ] },
    { topic: 'Light', subject: 'Science', grade: '10', level: 'strong', counts: counts(5, 0, 0), measures: measures(null, 1, 1, null, null), total: 1, lastAt: '2026-12-20T06:00:00Z', tests: [] },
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
    if (url.includes('/practice/learners/')) return json(url.includes('/l1') ? { ...PRACTICE_DETAIL, learner: DETAIL.learner, topics: [] } : PRACTICE_DETAIL);
    if (url.endsWith('/reviews')) return json({ reviews: [REVIEW] });
    return json(url.includes('/l1') ? DETAIL : { learner: PRACTICE_DETAIL.learner, concepts: [] });
  }) as any;
});

test('teacher: finds a student and opens the detail; possibilities are worded as possibilities', async () => {
  const user = userEvent.setup();
  await render(<SkillResultsScreen navigation={{}} />);
  expect(await screen.findByText('Choose a student')).toBeTruthy(); // the students first, no results yet
  expect(screen.getByText('1 skill checked')).toBeTruthy();
  expect(screen.queryByTestId('result-charts')).toBeNull();
  expect(screen.queryByText('Skill Checks')).toBeNull(); // one result, not two tabs
  await user.type(screen.getByTestId('practice-search'), 'adding');
  expect(screen.queryByText('Bala')).toBeNull();
  expect(screen.getByText('Adding bigger numbers: Still learning')).toBeTruthy();
  await user.press(screen.getByTestId('practice-l1'));
  await screen.findByTestId('practice-view');
  await screen.findByTestId('concept-add');
  expect(screen.getByText('Not enough answers yet')).toBeTruthy();
  expect(screen.getByText('1 of 2 checks finished')).toBeTruthy();
  expect(screen.getByText('Forgets to carry (only a possibility, seen in 1 question)')).toBeTruthy();
  expect(screen.getAllByText('No answers yet')).toHaveLength(2);
  expect(screen.getByText('60%, needs work')).toBeTruthy();
  expect(screen.getByText('20 Dec 2026: First check')).toBeTruthy();
  expect(screen.getByLabelText('4 of 7 right')).toBeTruthy();
  await user.press(screen.getByTestId('back'));
  expect(await screen.findByTestId('practice-search')).toBeTruthy();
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

test('parent: chooses the child first, then sees what is done, with no answers to read', async () => {
  mockUser = { role: 'parent' };
  (global.fetch as jest.Mock).mockImplementation((url: string) => json(
    /practice\/learners\?/.test(url) ? { learners: [PRACTICE.learners[0]], subjects: [], classes: [], chaptersComplete: true } : url.includes('/practice/') ? { ...PRACTICE_DETAIL, topics: [], measures: measures(0.5, 0.6, 0.3, null, null) } : DETAIL));
  const user = userEvent.setup();
  await render(<SkillResultsScreen navigation={{}} />);
  expect(await screen.findByText('Choose a child')).toBeTruthy();
  expect(screen.queryByTestId('tab-charts')).toBeNull();
  await user.press(screen.getByTestId('practice-l1'));
  await screen.findByTestId('concept-add');
  expect(screen.getByLabelText('Skill Checks done: 1')).toBeTruthy();
  expect(screen.getByTestId('overall')).toBeTruthy();
  expect(screen.getByTestId('page-title').props.children).toBe('Asha');
  expect(screen.queryByTestId('tab-reviews')).toBeNull();
  expect((global.fetch as jest.Mock).mock.calls.every(([url]) => url.endsWith('?as=parent'))).toBe(true);
  expect((global.fetch as jest.Mock).mock.calls.some(([url]) => url.endsWith('/reviews'))).toBe(false);
});

test('every class is listed; a search by topic finds the student and opens that topic, with each answer', async () => {
  mockUser = { role: 'school_admin' };
  const user = userEvent.setup();
  await render(<SkillResultsScreen navigation={{}} />);
  expect(await screen.findByText('3 practice tests done')).toBeTruthy();
  expect(screen.getByText('Nothing done yet')).toBeTruthy(); // Bala is listed too
  await user.type(screen.getByTestId('practice-search'), 'polyn');
  expect(screen.getByText('Polynomials: Needs practice')).toBeTruthy();
  expect(screen.queryByTestId('practice-l1')).toBeNull();
  await user.press(screen.getByTestId('practice-l9'));
  await screen.findByTestId('practice-view');
  expect(screen.getByTestId('page-title').props.children).toBe('Dev');
  expect(screen.getByTestId('topic-Polynomials')).toBeTruthy();
  expect(screen.getByLabelText('Practice tests done: 3')).toBeTruthy();
  expect(screen.getByLabelText('Topics practised: 2')).toBeTruthy();
  expect(screen.queryByTestId('topic-Light')).toBeNull();
  expect(screen.getAllByTestId('parts')).toHaveLength(2); // all results together, and this topic
  expect(screen.getByText('40%, needs work')).toBeTruthy();
  expect(screen.queryByText(/3 right alone/)).toBeNull(); // bars, not counts
  expect(screen.getByLabelText('Right alone: 1, Right with help: 1, Wrong: 1')).toBeTruthy();
  expect(screen.getByText(/Only the mark was saved/)).toBeTruthy();
  expect(screen.getByTestId('change-accuracy')).toHaveTextContent(/Accuracy: up 27 points\s+40% \(week of .*\), then 67% \(week of .*\)/);
  expect(screen.getByTestId('change-reasoning')).toHaveTextContent(/Explaining: not enough tests to compare/);
  expect(screen.getAllByTestId('trend-column')).toHaveLength(8);
  await user.press(screen.getByTestId('trend-month'));
  expect(screen.getAllByTestId('trend-column')).toHaveLength(6);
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

test('the charts compare classes, subjects and chapters, and follow the chosen class', async () => {
  mockUser = { role: 'school_admin' };
  const user = userEvent.setup();
  await render(<SkillResultsScreen navigation={{}} />);
  await user.press(await screen.findByTestId('tab-charts'));
  const charts = within(screen.getByTestId('result-charts'));
  const labels = () => screen.getAllByTestId(/^bar-(?!details)/).map((b) => b.props.testID);
  expect(labels()).toEqual(['bar-Grade 3 A', 'bar-Grade 10 A', 'bar-Grade 4 B']);
  expect(charts.getByLabelText('Grade 10 A, 1 of 1 student with a result. Accuracy: 71%')).toBeTruthy();
  expect(charts.getByLabelText('Grade 4 B, 0 of 1 student with a result. Accuracy: No answers yet')).toBeTruthy();
  await user.press(charts.getByTestId('measure-reasoning'));
  await user.press(charts.getByLabelText('Grade 10 A, 1 of 1 student with a result. Explaining: 67%'));
  expect(within(screen.getByTestId('bar-details')).getByText('Subjects: Explaining')).toBeTruthy();
  await user.press(charts.getByTestId('measure-accuracy'));
  await user.press(charts.getByTestId('by-chapter'));
  expect(labels()).toEqual(['bar-Chapter 2: Polynomials and more', 'bar-Other topics']);
  await user.press(charts.getByTestId('chapters-of-Mathematics'));
  expect(labels()).toEqual(['bar-Chapter 2: Polynomials and more']);
  await user.press(charts.getByLabelText('Chapter 2: Polynomials and more, Grade 10, 1 topic, 1 student. Accuracy: 67%, needs work'));
  expect(within(screen.getByTestId('bar-details')).getByText(/Polynomials$/)).toBeTruthy();
  await user.press(screen.getByLabelText('Grade 3 A'));
  expect(screen.queryByTestId('by-class')).toBeNull();
  expect(labels()).toEqual(['bar-Mathematics']);
  await user.press(screen.getByLabelText('Grade 4 B')); // nothing to draw
  expect(screen.getByTestId('charts-empty')).toBeTruthy();
  await user.press(screen.getByTestId('tab-students')); // the class stays chosen
  expect(screen.getByText('Choose a student in Grade 4 B')).toBeTruthy();
  expect(screen.queryByTestId('practice-l9')).toBeNull();
  await user.press(screen.getByLabelText('Grade 10 A'));
  await user.press(screen.getByTestId('practice-l9'));
  await screen.findByTestId('practice-view');
  await user.press(screen.getByTestId('by-chapter'));
  expect(screen.getByText(/chapter names could not be loaded/)).toBeTruthy();
});
