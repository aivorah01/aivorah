const { outcomeOf, countOutcomes, levelOf, partsOf, averageParts, breakdown, testParts, topicsFrom, questionView } = require('../../domain/practice');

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

test('the five parts: each is measured only by the answers that can show it', () => {
  const spoken = { type: 'spoken', isCorrect: true, evaluation: { score: 7, outOf: 10 } };
  expect(partsOf([{ ...alone, part: 'understanding' }, { ...wrong, part: 'understanding' }, { ...hinted, part: 'using' }, second, spoken]))
    .toEqual({ conceptual: 0.5, accuracy: 0.75, independence: 0.25, application: 1, reasoning: 0.7 });
  // Old answers do not say how, what they measure, or what was said.
  expect(partsOf([old, { isCorrect: false }])).toEqual({ conceptual: null, accuracy: 0.5, independence: null, application: null, reasoning: null });
  expect(partsOf([{ ...alone, checked: false }, { type: 'spoken', isCorrect: false }])).toEqual({ conceptual: null, accuracy: null, independence: null, application: null, reasoning: null });
});

test('practice topics and Skill Checks join into one result, and a missing part is never a zero', () => {
  const floors = { conceptual: 0.6, accuracy: 0.7, independence: 0.6, application: 0.6, reasoning: 0.5 };
  const topic = { conceptual: null, accuracy: 0.5, independence: 0.4, application: null, reasoning: 1 };
  const check = { conceptual: 0.8, accuracy: 1, independence: 0.6, application: null, reasoning: null };
  expect(averageParts([topic, check], floors)).toEqual({ scores: { conceptual: 0.8, accuracy: 0.75, independence: 0.5, application: null, reasoning: 1 }, below: ['independence'] });
  expect(averageParts([], floors).below).toEqual([]);
});

test('by subject and chapter: every student counts once, chapters in book order', () => {
  const floors = { conceptual: 0.6, accuracy: 0.7, independence: 0.6, application: 0.6, reasoning: 0.5 };
  const e = (chapter, chapterNo, name, accuracy, more = {}) => ({ subject: 'Mathematics', grade: '8', kind: 'chapter', chapter, chapterNo, name, parts: { accuracy }, ...more });
  const keen = [e('Powers', 2, 'Powers of 2', 1), e('Squares', 1, '1.1 Square Numbers', 1), e('Squares', 1, '1.2 Cubic Numbers', 1), e(null, null, 'Old topic', 1, { kind: 'other' })];
  const shy = [e('Squares', 1, '1.1 square numbers', 0, { grade: 'Grade 8' }), { subject: 'Science', grade: '8', kind: 'skill_check', name: 'Light', parts: { accuracy: null, reasoning: 0.4 } }];
  const [maths, science] = breakdown([keen, shy], floors);
  expect(maths).toMatchObject({ subject: 'Mathematics', students: 2, measures: { scores: { accuracy: 0.5, reasoning: null }, below: ['accuracy'] } });
  expect(maths.chapters.map((c) => [c.kind, c.chapterNo, c.chapter, c.grade, c.students, c.topics, c.measures.scores.accuracy])).toEqual([
    ['chapter', 1, 'Squares', 'Grade 8', 2, ['1.1 Square Numbers', '1.2 Cubic Numbers'], 0.5],
    ['chapter', 2, 'Powers', 'Grade 8', 1, ['Powers of 2'], 1],
    ['other', null, null, null, 1, ['Old topic'], 1],
  ]);
  expect(science).toMatchObject({ students: 1, measures: { below: ['reasoning'] }, chapters: [{ kind: 'skill_check', chapter: null, topics: ['Light'] }] });
  expect(breakdown([], floors)).toEqual([]);
});

test('one test has its own five parts, and an old test keeps the accuracy it was marked with', () => {
  expect(testParts({ per_question_results: [alone, wrong, wrong], total_questions: 3, correct_answers: 1 })).toEqual({ conceptual: null, accuracy: 0.3333, independence: 0.3333, application: null, reasoning: null });
  expect(testParts({ per_question_results: null, total_questions: 5, correct_answers: 4 })).toEqual({ conceptual: null, accuracy: 0.8, independence: null, application: null, reasoning: null });
});
