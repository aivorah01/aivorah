import { changeOf, periodsOf } from '../trend';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).toISOString();
const test1 = (when: string, accuracy: number | null, reasoning: number | null = null) => ({ at: when, scores: { conceptual: null, accuracy, independence: null, application: null, reasoning } });
const TODAY = new Date(2026, 11, 24, 16); // a Thursday

test('weeks start on Monday, each test counts once, and an empty week is not a zero', () => {
  const weeks = periodsOf([test1(at(2026, 12, 21, 0), 1), test1(at(2026, 12, 24), 0.5), test1(at(2026, 12, 20, 23), 0.4), test1(at(2026, 10, 1), 0)], 'week', TODAY);
  expect(weeks).toHaveLength(8);
  expect(weeks.slice(-2).map((w) => [w.name, w.tests, w.scores.accuracy])).toEqual([['week of 14 Dec', 1, 0.4], ['week of 21 Dec', 2, 0.75]]);
  expect(weeks[0]).toMatchObject({ tests: 0, scores: { accuracy: null } });
  expect(changeOf(weeks, 'accuracy')).toMatchObject({ points: 35, before: { name: 'week of 14 Dec' }, now: { name: 'week of 21 Dec' } });
  expect(changeOf(weeks, 'reasoning')).toBeNull();
});

test('months compare with the last month that had a result, also across a new year', () => {
  const months = periodsOf([test1(at(2027, 1, 2), 0.6, 0.5), test1(at(2026, 11, 30, 23), 0.8), test1(at(2026, 12, 5), null, 0.7)], 'month', new Date(2027, 0, 5));
  expect(months.map((m) => m.label)).toEqual(['Aug', 'Sept', 'Oct', 'Nov', 'Dec', 'Jan']);
  expect(changeOf(months, 'accuracy')).toMatchObject({ points: -20, before: { name: 'November 2026' }, now: { name: 'January 2027' } });
  expect(changeOf(months, 'reasoning')!.points).toBe(-20);
});
