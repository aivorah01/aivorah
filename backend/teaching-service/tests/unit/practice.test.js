const { mark, step, fresh } = require('../../domain/practice');

const q = (answerType, answer, options) => ({ answerType, answer, options });
test.each([
  [q('number', '1045'), ' 1,045 ', 'correct'], [q('number', '45'), '045', 'correct'], [q('number', '45'), '54', 'incorrect'],
  [q('fraction', '6/10'), '6 / 10', 'correct'], [q('fraction', '6/10'), '3/5', 'incorrect'],
  [q('remainder', '4 remainder 3'), '4 r 3', 'correct'], [q('remainder', '4 remainder 3'), '4 Remainder 3', 'correct'], [q('remainder', '4 remainder 3'), '4 rem 2', 'incorrect'], [q('remainder', '4 remainder 3'), '5', 'incorrect'],
  [q('choice', 'b', [{ id: 'a' }, { id: 'b' }]), 'b', 'correct'], [q('choice', 'b', [{ id: 'a' }, { id: 'b' }]), 'a', 'incorrect'],
])('%j answered %j is %s', (p, said, verdict) => expect(mark(p, said)).toBe(verdict));

test.each([[q('number', '4'), 'four'], [q('number', '4'), ''], [q('number', '4'), '9'.repeat(99)], [q('fraction', '1/2'), '0.5'], [q('remainder', '4 remainder 3'), '4'], [q('choice', 'b', [{ id: 'a' }, { id: 'b' }]), 'c'], [q('number', '4'), { a: 1 }]])(
  '%j answered %j asks again and does not count', (p, said) => expect(mark(p, said)).toHaveProperty('again'));

test('each wrong answer opens a hint, and the third one shows the solution', () => {
  let s = fresh;
  s = step(s, 'incorrect', 2); expect(s).toEqual({ wrong: 1, hints: 1, outcome: null });
  s = step(s, 'incorrect', 2); expect(s).toEqual({ wrong: 2, hints: 2, outcome: null });
  expect(step(s, 'correct', 2).outcome).toBe('with_help');
  expect(step(s, 'incorrect', 2).outcome).toBe('shown');
});
test('only a first try without a hint counts as alone', () => {
  expect(step(fresh, 'correct', 2).outcome).toBe('alone');
  expect(step({ ...fresh, hints: 1 }, 'correct', 2).outcome).toBe('with_help');
});
