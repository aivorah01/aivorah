// SkillCheckScreen with its real API client and question runner; fetch is mocked.
import React from 'react';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import SkillCheckScreen from '../SkillCheckScreen';

jest.setTimeout(15000);

jest.mock('../../../../services/authHeader', () => ({ authHeader: jest.fn(async () => ({ Authorization: 'Bearer tok' })) }));
jest.mock('../../../../config/assessmentServerUrl', () => ({ __esModule: true, default: 'http://as.test' }));
jest.mock('../../../../context/ThemeContext', () => ({ useTheme: () => ({ isDark: false, colors: require('../../../../theme').studentLightColors }) }));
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

const mastery = (over: any = {}) => ({
  state: 'not_started', provisional: true, overall: null, scores: { conceptual: null, accuracy: null, independence: null, application: null, reasoning: null },
  sufficient: false, missing: [], below: [], flags: [], counts: { items: 0, sessions: 0 }, retention: null, retentionDueAt: null, retentionDue: false, configVersion: 'v', ...over,
});
const CONCEPTS = [
  { id: 'add', title: 'Adding bigger numbers', description: 'Carry tens', subject: 'Mathematics', mastery: mastery(), next: { code: 'first_check', purpose: 'diagnostic' }, openSessionId: null },
  { id: 'pv', title: 'Place value', description: 'Tens and ones', subject: 'Mathematics', mastery: mastery({ state: 'provisional_mastery' }), next: { code: 'wait', purpose: null, at: '2027-01-05T06:00:00Z' }, openSessionId: null },
];
const SESSION = {
  id: 's1', status: 'in_progress', purpose: 'diagnostic', title: 'First check', hintsAllowed: true, concept: { id: 'add', title: 'Adding bigger numbers' },
  items: [
    { itemId: 'i1', type: 'integer', prompt: '28 + 17 = ?', options: null, hintCount: 1, hints: [] },
    { itemId: 'i2', type: 'mcq', prompt: 'Why do we carry?', options: [{ id: 'a', text: 'Ten ones make a ten' }, { id: 'b', text: 'It looks nice' }], hintCount: 0, hints: [] },
    { itemId: 'i3', type: 'explain', prompt: 'Explain it', options: null, hintCount: 0, hints: [] },
  ],
  responses: [],
};
const reply = (itemId: string, verdict: string, over: any = {}) => ({
  itemId, verdict, answer: 'x', hintsUsed: 0, feedback: { message: `msg-${verdict}`, question: null, solution: `solution-${itemId}` }, followUp: null, ...over,
});
const RESULT = {
  sessionId: 's1', purpose: 'diagnostic', concept: SESSION.concept, marks: { correct: 1, total: 2 },
  mastery: mastery({ state: 'insufficient_evidence', scores: { conceptual: 1, accuracy: 0.5, independence: 0.5, application: null, reasoning: null } }), next: { code: 'next_check', purpose: 'check' },
};

const json = (data: any, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => data });
let routes: Record<string, (body: any) => any>;
const calls = () => (global.fetch as jest.Mock).mock.calls.map(([url, init]) => ({ path: url.replace('http://as.test/v1', ''), method: init.method, headers: init.headers, body: init.body && JSON.parse(init.body) }));

beforeEach(() => {
  routes = {
    'GET /concepts': () => json({ concepts: CONCEPTS }),
    'POST /sessions': () => json(SESSION, 201),
    'POST /sessions/s1/hints': () => json({ itemId: 'i1', hints: ['Add the ones first'], hintCount: 1 }),
    'POST /sessions/s1/responses': (b) => json(reply(b.itemId, b.skip ? 'skipped' : b.itemId === 'i3' ? 'written' : 'correct', b.itemId === 'i3' ? { followUp: 'What did you do first?' } : {})),
    'POST /sessions/s1/follow-up': (b) => json(reply(b.itemId, 'written')),
    'POST /sessions/s1/complete': () => json(RESULT),
  };
  global.fetch = jest.fn((url: string, init: any) => routes[`${init.method} ${url.replace('http://as.test/v1', '')}`](init.body && JSON.parse(init.body))) as any;
});

const open = async () => {
  const user = userEvent.setup();
  await render(<SkillCheckScreen navigation={{ openDrawer: jest.fn() }} />);
  await screen.findByTestId('skill-add');
  return user;
};

test('a whole check: hint, answer, choice, explanation with a second question, result', async () => {
  const user = await open();
  expect(screen.getByText(/Your memory check opens on 5 Jan 2027/)).toBeTruthy();
  await user.press(screen.getByTestId('start-add'));
  expect(await screen.findByText('Question 1 of 3')).toBeTruthy();

  await user.press(screen.getByTestId('hint'));
  expect(await screen.findByText(/Add the ones first/)).toBeTruthy();
  expect(screen.queryByTestId('hint')).toBeNull(); // no more hints for this one
  await user.type(screen.getByTestId('answer-input'), ' 45 ');
  await user.press(screen.getByTestId('answer-send'));
  expect(await screen.findByText('msg-correct')).toBeTruthy();
  expect(screen.getByText('solution-i1')).toBeTruthy();

  await user.press(screen.getByTestId('next'));
  await user.press(await screen.findByTestId('option-a'));
  await user.press(screen.getByTestId('answer-send'));
  await screen.findByText('solution-i2');
  await user.press(screen.getByTestId('next'));

  await user.type(await screen.findByTestId('answer-input'), 'I carry');
  await user.press(screen.getByTestId('answer-send'));
  expect(await screen.findByText('What did you do first?')).toBeTruthy();
  expect(screen.queryByText('solution-i3')).toBeNull(); // not given away before the second question
  await user.type(screen.getByTestId('more-input'), 'the ones');
  await user.press(screen.getByTestId('more-send'));
  await screen.findByText('solution-i3');
  await user.press(screen.getByTestId('next'));

  expect(await screen.findByText('You got 1 of 2 right')).toBeTruthy();
  expect(screen.getAllByText('No answers yet')).toHaveLength(2); // a part without answers is never 0%
  const sent = calls().filter((c) => c.path.endsWith('/responses'));
  expect(sent.map((c) => c.body)).toEqual([{ itemId: 'i1', answer: '45' }, { itemId: 'i2', answer: 'a' }, { itemId: 'i3', answer: 'I carry' }]);
  expect(new Set(sent.map((c) => c.headers['Idempotency-Key'])).size).toBe(3);
  expect(sent[0].headers.Authorization).toBe('Bearer tok');
});

test('an answer that cannot be read asks again and stays on the question', async () => {
  const user = await open();
  routes['POST /sessions/s1/responses'] = (b) => json({ itemId: b.itemId, verdict: 'invalid', message: 'Please write a number.' });
  await user.press(screen.getByTestId('start-add'));
  await user.type(await screen.findByTestId('answer-input'), 'cat');
  await user.press(screen.getByTestId('answer-send'));
  expect(await screen.findByText('Please write a number.')).toBeTruthy();
  expect(screen.getByTestId('answer-input').props.value).toBe('cat');
  expect(screen.queryByTestId('feedback')).toBeNull();
});

test('a lost connection keeps the answer, and the retry uses the same key', async () => {
  const user = await open();
  const works = routes['POST /sessions/s1/responses'];
  routes['POST /sessions/s1/responses'] = () => Promise.reject(new TypeError('Failed to fetch'));
  await user.press(screen.getByTestId('start-add'));
  await user.type(await screen.findByTestId('answer-input'), '45');
  await user.press(screen.getByTestId('answer-send'));
  expect(await screen.findByText(/Couldn't reach Aivorah/)).toBeTruthy();
  routes['POST /sessions/s1/responses'] = works;
  await user.press(screen.getByTestId('answer-send'));
  await screen.findByText('msg-correct');
  const keys = calls().filter((c) => c.path.endsWith('/responses')).map((c) => c.headers['Idempotency-Key']);
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
});

test('an answer saved earlier is shown instead of an error', async () => {
  const user = await open();
  await user.press(screen.getByTestId('start-add'));
  await user.type(await screen.findByTestId('answer-input'), '46');
  routes['POST /sessions/s1/responses'] = () => json({ error: 'You have answered this question.', code: 'already_answered' }, 409);
  routes['POST /sessions'] = () => json({ ...SESSION, responses: [reply('i1', 'correct', { answer: '45' })] });
  await user.press(screen.getByTestId('answer-send'));
  expect(await screen.findByText('Your answer: 45')).toBeTruthy();
});

test('an opened check continues at the first unanswered question; a memory check has no hints', async () => {
  const user = await open();
  routes['POST /sessions'] = () => json({ ...SESSION, hintsAllowed: false, responses: [reply('i1', 'correct')] });
  await user.press(screen.getByTestId('start-add'));
  expect(await screen.findByText('Question 2 of 3')).toBeTruthy();
  expect(screen.getByText(/there are no hints/)).toBeTruthy();
  expect(screen.queryByTestId('hint')).toBeNull();
});

test('no questions ready: the server message is shown and the list stays', async () => {
  const user = await open();
  routes['POST /sessions'] = () => json({ error: 'There are no new questions for this skill right now.', code: 'no_fresh_questions' }, 409);
  await user.press(screen.getByTestId('start-add'));
  expect(await screen.findByText('There are no new questions for this skill right now.')).toBeTruthy();
  expect(screen.getByTestId('skill-add')).toBeTruthy();
});

test('loading error can be retried; an empty list says so', async () => {
  const user = userEvent.setup();
  routes['GET /concepts'] = () => json({ error: 'Broken' }, 500);
  await render(<SkillCheckScreen navigation={{}} />);
  expect(await screen.findByText('Broken')).toBeTruthy();
  routes['GET /concepts'] = () => json({ concepts: [] });
  await user.press(screen.getByText('Try again'));
  await waitFor(() => expect(screen.getByTestId('skill-check-empty')).toBeTruthy());
});

test('opened from Skill Lessons, it starts that check once', async () => {
  const setParams = jest.fn();
  await render(<SkillCheckScreen navigation={{ setParams }} route={{ params: { conceptId: 'add' } }} />);
  expect(await screen.findByText('Question 1 of 3')).toBeTruthy();
  expect(setParams).toHaveBeenCalledWith({ conceptId: undefined });
  expect(calls().filter((c) => c.path === '/sessions')).toHaveLength(1);
});

test('old results without a check for this class show no start button', async () => {
  routes['GET /concepts'] = () => json({ concepts: CONCEPTS.map((c: any) => ({ ...c, available: false })) });
  await open();
  expect(screen.queryByTestId('start-add')).toBeNull();
  expect(screen.getAllByText('This is your earlier result. There is no check for your class now.').length).toBe(CONCEPTS.length);
});
