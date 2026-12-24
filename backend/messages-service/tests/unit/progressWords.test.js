const { lastWeek, weeklyReport, nudge, dayKey } = require('../../services/progressWords');

const NOW = new Date('2026-12-24T11:00:00Z'); // Thursday
const answers = (right, wrong) => [...Array(right).fill({ type: 'mcq', isCorrect: true, attempts: 1, hintShown: false }), ...Array(wrong).fill({ type: 'mcq', isCorrect: false, attempts: 2, hintShown: true })];
const taken = (id, at, right, wrong, topic = 'Fractions') => ({
  id, topic, subject: 'Mathematics', grade: '5', created_at: at, score: (right / (right + wrong)) * 100, total_questions: right + wrong, correct_answers: right, per_question_results: answers(right, wrong),
});
const week = lastWeek(NOW);
const report = (tests, more) => weeklyReport({ name: 'Asha', tests, week, ...more });
const tip = (tests, told = []) => nudge({ name: 'Asha', tests, told: new Set(told), now: NOW });

describe('the last finished week, in India', () => {
  test('runs from Monday to Sunday', () => {
    expect([week.before, week.start, week.end].map(dayKey)).toEqual(['2026-12-07', '2026-12-14', '2026-12-21']);
  });
  test('changes at midnight in India, not in London', () => {
    expect(dayKey(lastWeek(new Date('2026-12-20T18:29:00Z')).start)).toBe('2026-12-07'); // Sunday 23:59
    expect(dayKey(lastWeek(new Date('2026-12-20T18:30:00Z')).start)).toBe('2026-12-14'); // Monday 00:00
  });
});

describe('weekly report', () => {
  test('counts only that week and compares it with the week before', () => {
    const { title, body } = report([
      taken('now', '2026-12-22T06:00:00Z', 0, 5), taken('b', '2026-12-16T06:00:00Z', 5, 0), taken('a', '2026-12-15T06:00:00Z', 1, 4, 'Decimals'), taken('old', '2026-12-09T06:00:00Z', 2, 3),
    ], { assignments: 1, checks: 2 });
    expect(title).toBe('Weekly report: Asha');
    expect(body).toBe('14 Dec to 20 Dec: 2 practice tests, average 60%, up 20 points from the week before. 1 assignment and 2 Skill Checks done. Going well: Fractions. Needs practice: Decimals.');
  });
  test('says nothing about a change when there is nothing to compare', () => {
    expect(report([taken('a', '2026-12-15T06:00:00Z', 4, 1)]).body).toBe('14 Dec to 20 Dec: 1 practice test, average 80%. Going well: Fractions.');
  });
  test('an empty week is said plainly', () => {
    expect(report([]).body).toMatch(/no practice tests or assignments done/);
    expect(report([], { assignments: 2 }).body).toBe('14 Dec to 20 Dec: no practice tests. 2 assignments done.');
  });
});

describe('tips', () => {
  test('about the weakest topic of the last 7 days', () => {
    const t = tip([taken('b', '2026-12-23T06:00:00Z', 2, 3), taken('a', '2026-12-22T06:00:00Z', 1, 4, 'Decimals')]);
    expect(t).toMatchObject({ testId: 'a', topic: 'Decimals', title: 'Asha needs help with Decimals' });
    expect(t.body).toContain('1 of 5 answers were right');
  });
  test('never twice about the same test', () => {
    expect(tip([taken('a', '2026-12-22T06:00:00Z', 1, 4)], ['a'])).toBeNull();
  });
  test('none when the child does well, or has too few answers to judge', () => {
    expect(tip([taken('a', '2026-12-22T06:00:00Z', 5, 0)])).toBeNull();
    expect(tip([taken('a', '2026-12-22T06:00:00Z', 0, 3)])).toBeNull();
    expect(tip([])).toBeNull();
  });
  test('one tip after 7 days without practice, and not again for the same pause', () => {
    const old = [taken('a', '2026-12-10T06:00:00Z', 5, 0)];
    expect(tip(old)).toMatchObject({ testId: 'a', topic: null, title: 'Asha has not practised since 10 Dec' });
    expect(tip(old, ['a'])).toBeNull();
  });
});
