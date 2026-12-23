// AssessmentAdminScreen with its real API client; fetch is mocked.
import React from 'react';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import AssessmentAdminScreen from '../AssessmentAdminScreen';

jest.setTimeout(15000);

jest.mock('../../../../services/authHeader', () => ({ authHeader: jest.fn(async () => ({ Authorization: 'Bearer tok' })) }));
jest.mock('../../../../config/assessmentServerUrl', () => ({ __esModule: true, default: 'http://as.test' }));
jest.mock('../../../../context/ThemeContext', () => ({ useTheme: () => ({ isDark: false, colors: require('../../../../theme').companyAdminLightColors }) }));
jest.mock('../../../../components/common/Header', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: ({ title }: any) => <Text>{title}</Text> };
});
jest.mock('../../../../components/common/ScreenLayout', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: ({ children }: any) => <View>{children}</View> };
});

const item = (itemId: string, over: any = {}) => ({
  itemId, version: 1, conceptId: 'add', microSkillId: 'x', type: 'integer', dimension: 'accuracy', unfamiliar: false, difficulty: 1, prompt: `Q ${itemId}`, options: null,
  answer: { value: '45' }, hints: [], misconceptions: {}, solution: 'S', provenance: 'p', reviewStatus: 'in_review', ...over,
});
const KPIS = {
  answers: { total: 40, correct: 30, withHints: 4 }, checks: { started: 5, completed: 4 }, learners: 3, states: { developing: 2 }, memoryChecks: { due: 1, done: 0, passed: 0 },
  explanations: { total: 5, notJudged: 2, fallback: 0, teacherRead: 1 }, agreement: { compared: 1, same: 1, computerHigher: 0, computerLower: 0 }, misconceptions: { checked: 0, confirmed: 0 }, readerMs: { p50: 1.2, p95: 3, p99: 4 },
  aiReadings: { total: 0, busy: 0, tokens: { input: 0, output: 0 } }, cost: { usd: 0 },
  byConcept: [{ conceptId: 'add', title: 'Adding', learners: 3, answers: 40, correct: 30, withHints: 4, judged: 2, strong: 1 }],
  byGrade: [{ grade: '4', learners: 3, answers: 40, correct: 30 }], byPurpose: [{ purpose: 'diagnostic', learners: 3, answers: 40, correct: 30 }],
};
// The real saved report, so a change of its shape is noticed here.
const REPORT = { ...require('../../../../../../backend/assessment-service/data/benchmark-report.json'), gate: { approved: [], note: 'n' }, reader: ['rules-baseline-1'] };
let items: any[];
const json = (data: any) => Promise.resolve({ ok: true, status: 200, json: async () => data });

beforeEach(() => {
  items = [item('a1'), item('a2'), item('a3', { type: 'mcq', options: [{ id: 'a', text: 'Ten' }, { id: 'b', text: 'One' }], answer: { optionId: 'a' } })];
  global.fetch = jest.fn((url: string, init: any) => {
    if (init.method === 'POST') {
      const { items: refs, status } = JSON.parse(init.body);
      items = items.map((i) => (refs.some((r: any) => r.itemId === i.itemId) ? { ...i, reviewStatus: status } : i));
      return json({ changed: refs.length });
    }
    if (url.includes('/admin/kpis')) return json({ days: 30, kpis: KPIS });
    if (url.includes('/admin/benchmark')) return json(REPORT);
    return json({ concepts: [{ id: 'add', title: 'Adding', microSkills: [{ id: 'x', title: 'Add with carrying' }] }], items });
  }) as any;
});

test('approves only the chosen questions', async () => {
  const user = userEvent.setup();
  await render(<AssessmentAdminScreen navigation={{}} />);
  await screen.findByTestId('item-a1');
  expect(screen.getByText('Answer: Ten')).toBeTruthy();
  await user.press(screen.getByTestId('bank-approve')); // nothing chosen yet
  expect((global.fetch as jest.Mock).mock.calls.filter(([, i]) => i.method === 'POST')).toHaveLength(0);
  await user.press(screen.getByTestId('item-a1'));
  await user.press(screen.getByTestId('bank-approve'));
  await waitFor(() => expect(screen.queryByTestId('item-a1')).toBeNull());
  expect(screen.getByTestId('item-a2')).toBeTruthy();
  const [url, init] = (global.fetch as jest.Mock).mock.calls.find(([, i]) => i.method === 'POST');
  expect([url, JSON.parse(init.body)]).toEqual(['http://as.test/v1/admin/items/review', { items: [{ itemId: 'a1', version: 1 }], status: 'approved' }]);
  expect(screen.getByText('Adding (1 approved)')).toBeTruthy();
});

test('numbers show their counts, and no data is not 0%', async () => {
  const user = userEvent.setup();
  await render(<AssessmentAdminScreen navigation={{}} />);
  await user.press(await screen.findByTestId('assessment-tab-numbers'));
  await screen.findByTestId('assessment-numbers');
  expect(screen.getByText('75%')).toBeTruthy();
  expect(screen.getByText('30 of 40 marked answers')).toBeTruthy();
  expect(screen.getAllByText('No data yet')).toHaveLength(3);
  expect(screen.getByText('50% (1 of 2)')).toBeTruthy(); // strong, out of students with enough answers
  expect(screen.getByText('Grade 4')).toBeTruthy();
  expect(screen.getByText('$0')).toBeTruthy();
  await user.press(screen.getByTestId('assessment-days-7'));
  await waitFor(() => expect((global.fetch as jest.Mock).mock.calls.some(([u]) => u.endsWith('/admin/kpis?days=7'))).toBe(true));
});

test('every question shows where it came from', async () => {
  items = [item('a1', { provenance: 'Class 4 book, page 12' }), item('a2', { reviewStatus: 'approved', reviewedAt: '2026-12-20T08:00:00Z' })];
  const user = userEvent.setup();
  await render(<AssessmentAdminScreen navigation={{}} />);
  expect((await screen.findByTestId('source-a1')).props.children.join('')).toBe('Source: Class 4 book, page 12. Not checked by anyone yet');
  expect(screen.getByText('Small skill: Add with carrying')).toBeTruthy();
  await user.press(screen.getByTestId('bank-status-approved'));
  expect(screen.getByTestId('source-a2').props.children.join('')).toMatch(/^Source: p\. Last decision on .*2026$/);
});

test('AI test results: every model side by side, what was not measured says so', async () => {
  const user = userEvent.setup();
  await render(<AssessmentAdminScreen navigation={{}} />);
  await user.press(await screen.findByTestId('assessment-tab-ai'));
  await screen.findByTestId('ai-tests');
  expect(screen.getByText('Plain code, no AI')).toBeTruthy();
  expect(screen.getByText('gemini-3.5-flash-lite, run 2')).toBeTruthy();
  expect(screen.getByText('73% (22 of 30)')).toBeTruthy();
  expect(screen.getAllByText('Not measured').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Not known')).toHaveLength(2); // the cost of both Gemini runs
  expect(screen.getByText(/No AI model is approved/)).toBeTruthy();
  expect(screen.getByText('Called strong, but is not (false mastery)')).toBeTruthy();
});
