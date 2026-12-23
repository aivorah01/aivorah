// SkillLessonsScreen with its real API client and lesson runner; fetch is mocked.
import React from 'react';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import SkillLessonsScreen from '../SkillLessonsScreen';

jest.setTimeout(15000);

jest.mock('@react-navigation/native', () => ({ useFocusEffect: (fn: any) => { const R = require('react'); R.useEffect(() => fn(), [fn]); } }));
jest.mock('../../../../services/authHeader', () => ({ authHeader: jest.fn(async () => ({ Authorization: 'Bearer tok' })) }));
jest.mock('../../../../config/learningServerUrls', () => ({ TEACHING_SERVER_URL: 'http://t.test', CONTENT_SERVER_URL: 'http://c.test', ENGINES_SERVER_URL: 'http://e.test' }));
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

const next = (over: any) => ({ action: 'check', reason: 'first_check', at: null, prerequisiteId: null, askTeacher: false, lesson: null, ...over });
const LEARN = next({ action: 'learn', reason: 'mix_up', lesson: { id: 'l1', title: 'Carry with blocks', goal: 'Trade', kind: 'see_it' } });
const PATH = {
  nextId: 'add', live: true, asOf: '2026-12-23T00:00:00Z',
  concepts: [
    { id: 'pv', title: 'Place value', description: 'd', state: 'provisional_mastery', lessonsDone: 2, next: next({ action: 'wait', reason: 'memory_check_later', at: '2027-01-05T06:00:00Z' }) },
    { id: 'add', title: 'Adding bigger numbers', description: 'd', state: 'developing', lessonsDone: 0, next: LEARN },
    { id: 'mul', title: 'Equal groups', description: 'd', state: 'not_started', lessonsDone: 0, next: next({ action: 'prerequisite', reason: 'earlier_skill_first', prerequisiteId: 'add' }) },
  ],
};
const P1 = { id: 'p1', answerType: 'number', prompt: '46 + 27 = ?', options: null, hintCount: 2, hints: [], wrong: 0, outcome: null };
const SESSION = {
  id: 's1', status: 'in_progress', conceptId: 'add', reason: 'mix_up', lesson: { id: 'l1', version: 1, kind: 'see_it', title: 'Carry with blocks', goal: 'Trade ten cubes' },
  steps: [{ type: 'see', text: 'This is 37', visual: { kind: 'blocks', hundreds: 0, tens: 3, ones: 7 } }, { type: 'practice', ...P1 }],
};
const json = (data: any, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => data });
let routes: Record<string, (body: any) => any>;
const calls = () => (global.fetch as jest.Mock).mock.calls.map(([url, init]) => ({ path: url.replace('http://t.test/v1', ''), headers: init.headers, body: init.body && JSON.parse(init.body) }));
const navigation = { navigate: jest.fn(), openDrawer: jest.fn() };

beforeEach(() => {
  navigation.navigate.mockClear();
  routes = {
    'GET /path': () => json(PATH),
    'POST /sessions': () => json(SESSION, 201),
    'POST /sessions/s1/hints': () => json({ ...P1, hints: ['Ones first'] }),
    'POST /sessions/s1/answers': (b) => json(b.answer === '73' ? { verdict: 'correct', practice: { ...P1, hints: ['Ones first', 'Carry'], wrong: 1, outcome: 'with_help', answer: '73', solution: 'Because' } } : { verdict: 'incorrect', practice: { ...P1, wrong: 1, hints: ['Ones first', 'Carry'] } }),
    'POST /sessions/s1/complete': () => json({ id: 's1', conceptId: 'add', practice: { total: 1, alone: 0, withHelp: 1, shown: 0 }, next: next({ reason: 'check_after_lesson' }) }),
  };
  global.fetch = jest.fn((url: string, init: any) => routes[`${init.method} ${url.replace('http://t.test/v1', '')}`](init.body && JSON.parse(init.body))) as any;
});
const open = async () => {
  const user = userEvent.setup();
  await render(<SkillLessonsScreen navigation={navigation} />);
  await screen.findByTestId('next-add');
  return user;
};

test('shows the next step first, why, and what each other skill waits for', async () => {
  await open();
  expect(screen.getByText(/makes it clear with pictures/)).toBeTruthy();
  expect(screen.getByText('See it: Carry with blocks')).toBeTruthy();
  expect(screen.getByText('First finish: Adding bigger numbers.')).toBeTruthy();
  expect(screen.getByText(/memory check opens on 5 Jan 2027/)).toBeTruthy();
  expect(screen.queryByTestId('go-mul')).toBeNull();
});

test('a whole lesson: picture, hint, wrong try, right answer, then on to the check', async () => {
  const user = await open();
  await user.press(screen.getByTestId('go-add'));
  expect(await screen.findByText('Step 1 of 2')).toBeTruthy();
  expect(screen.getByTestId('picture-blocks').props.accessibilityLabel).toBe('3 sticks, 7 small cubes');
  await user.press(screen.getByTestId('lesson-next'));
  expect(screen.queryByTestId('lesson-next')).toBeNull(); // the question comes first
  await user.press(screen.getByTestId('practice-hint'));
  expect(await screen.findByText('Hint 1: Ones first')).toBeTruthy();
  await user.type(screen.getByTestId('practice-input'), '63');
  await user.press(screen.getByTestId('practice-send'));
  expect(await screen.findByText('Hint 2: Carry')).toBeTruthy();
  expect(screen.getByTestId('practice-message')).toBeTruthy();
  await user.type(screen.getByTestId('practice-input'), '73');
  await user.press(screen.getByTestId('practice-send'));
  expect(await screen.findByText('Answer: 73')).toBeTruthy();
  await user.press(screen.getByTestId('lesson-next'));
  expect(await screen.findByText('You did 0 of 1 on your own.')).toBeTruthy();
  await user.press(screen.getByTestId('done-check'));
  expect(navigation.navigate).toHaveBeenCalledWith('SkillCheck', { conceptId: 'add' });
  const sent = calls().filter((c) => c.path.endsWith('/answers'));
  expect(sent.map((c) => c.body)).toEqual([{ practiceId: 'p1', answer: '63' }, { practiceId: 'p1', answer: '73' }]);
  expect(new Set(sent.map((c) => c.headers['Idempotency-Key'])).size).toBe(2);
});

test('a lost connection keeps the answer, and the retry uses the same key', async () => {
  const user = await open();
  await user.press(screen.getByTestId('go-add'));
  await user.press(await screen.findByTestId('lesson-next'));
  const works = routes['POST /sessions/s1/answers'];
  routes['POST /sessions/s1/answers'] = () => Promise.reject(new TypeError('Failed to fetch'));
  await user.type(screen.getByTestId('practice-input'), '73');
  await user.press(screen.getByTestId('practice-send'));
  expect(await screen.findByText(/Couldn't reach Aivorah/)).toBeTruthy();
  routes['POST /sessions/s1/answers'] = works;
  await user.press(screen.getByTestId('practice-send'));
  await screen.findByText('Answer: 73');
  const keys = calls().filter((c) => c.path.endsWith('/answers')).map((c) => c.headers['Idempotency-Key']);
  expect(keys[0]).toBe(keys[1]);
});

test('results that are not live say so; an old list is loaded again', async () => {
  routes['GET /path'] = () => json({ ...PATH, live: false });
  const user = await open();
  expect(screen.getByText(/newest results are not here yet/)).toBeTruthy();
  routes['POST /sessions'] = () => json({ error: 'Something else comes first for this skill.', code: 'lesson_not_next' }, 409);
  await user.press(screen.getByTestId('go-add'));
  expect(await screen.findByText('Something else comes first for this skill.')).toBeTruthy();
  await waitFor(() => expect(calls().filter((c) => c.path === '/path')).toHaveLength(2));
});

test('an outage shows the message and can be retried; an empty class says so', async () => {
  const user = userEvent.setup();
  routes['GET /path'] = () => json({ error: 'Lessons are taking a short break.', code: 'assessment_unavailable' }, 503);
  await render(<SkillLessonsScreen navigation={navigation} />);
  expect(await screen.findByText('Lessons are taking a short break.')).toBeTruthy();
  routes['GET /path'] = () => json({ ...PATH, nextId: null, concepts: [] });
  await user.press(screen.getByText('Try again'));
  expect(await screen.findByTestId('lessons-empty')).toBeTruthy();
});
