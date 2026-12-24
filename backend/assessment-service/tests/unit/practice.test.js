const { outcomeOf, countOutcomes, levelOf, topicsFrom, questionView } = require('../../domain/practice');

const alone = { isCorrect: true, attempts: 1, hintShown: false, type: 'mcq' };
const hinted = { isCorrect: true, attempts: 1, hintShown: true, type: 'mcq' };
const second = { isCorrect: true, attempts: 2, hintShown: true, type: 'mcq' };
const wrong = { isCorrect: false, attempts: 2, hintShown: true, type: 'mcq' };
const old = { isCorrect: true };
const times = (n, q) => Array(n).fill(q);

test('an answer is right alone, right with help, wrong, or right but not known how', () => {
  expect([alone, hinted, second, wrong, old].map(outcomeOf)).toEqual(['rightAlone', 'rightWithHelp', 'rightWithHelp', 'wrong', 'rightUnknown']);
  expect(outcomeOf({ isCorrect: true, type: 'spoken' })).toBe('rightAlone');
  expect(outcomeOf({ ...alone, checked: false })).toBe('rightUnknown'); // could not be marked
});

test('a level needs enough answers, and hints or old tests never count as strong', () => {
  const level = (qs) => levelOf(countOutcomes(qs));
  expect(level(times(4, alone))).toBe('not_enough');
  expect(level([...times(4, alone), wrong])).toBe('strong');
  expect(level(times(10, hinted))).toBe('growing');
  expect(level(times(10, old))).toBe('growing');
  expect(level([...times(5, alone), ...times(5, wrong)])).toBe('needs_practice');
  expect(level([...times(6, alone), ...times(4, wrong)])).toBe('growing');
});

test('a topic is judged on its two newest tests with answers, whatever way the class is written', () => {
  const t = (day, grade, qs) => ({ topic: 'Fractions', subject: 'Mathematics', grade, created_at: `2026-12-0${day}T00:00:00Z`, per_question_results: qs });
  const topics = topicsFrom([
    t(1, 'Grade 4', times(5, wrong)), t(3, '4', times(5, alone)), t(4, 'grade 4', times(5, alone)), t(5, '4', []),
    { ...t(6, 'Grade 9', times(5, wrong)) },
  ]);
  expect(topics.map((x) => [x.grade, x.level, x.tests, x.counts.answers])).toEqual([['Grade 9', 'needs_practice', 1, 5], ['4', 'strong', 4, 10]]);
});

test('an old answer with missing parts still reads cleanly', () => {
  expect(questionView({ question: 'Q', studentAnswer: 4, correctAnswer: null, isCorrect: false })).toEqual({
    question: 'Q', type: null, options: [], answer: '4', firstAnswer: '', correctAnswer: '', outcome: 'wrong', attempts: null, hintShown: null, hint: '', reasoning: '', feedback: '',
  });
});
