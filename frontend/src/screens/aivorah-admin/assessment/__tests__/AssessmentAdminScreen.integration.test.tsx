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
  explanations: { total: 5, notJudged: 2, fallback: 0, teacherRead: 1 }, agreement: { compared: 1, same: 1 }, misconceptions: { checked: 0, confirmed: 0 }, readerMs: { p50: 1.2, p95: 3, p99: 4 },
};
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
    return json({ concepts: [{ id: 'add', title: 'Adding' }], items });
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
  expect(screen.getAllByText('No data yet')).toHaveLength(2);
  await user.press(screen.getByTestId('assessment-days-7'));
  await waitFor(() => expect((global.fetch as jest.Mock).mock.calls.some(([u]) => u.endsWith('/admin/kpis?days=7'))).toBe(true));
});
