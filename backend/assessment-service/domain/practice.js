// Measures the practice tests in My Learning Paths, for every class and subject.
// An answer is right alone, right with help (a hint or a second try) or wrong.
// Older tests did not record hints or tries: a right answer there is "right,
// not known how", and it never counts as proof that the student can do it alone.
const NEWEST_TESTS = 2; // a topic is judged on its newest tests, not on old mistakes
const ENOUGH = 5;
const STRONG = 0.8;
const PASS = 0.6; // the practice test's own pass mark

const outcomeOf = (q) => {
  if (!q.isCorrect) return 'wrong';
  if (q.checked === false) return 'rightUnknown'; // the marker could not be reached
  // The spoken explanation shows its hint to everyone and is given once.
  if (q.type === 'spoken') return 'rightAlone';
  if (!Number.isInteger(q.attempts) || typeof q.hintShown !== 'boolean') return 'rightUnknown';
  return q.attempts === 1 && !q.hintShown ? 'rightAlone' : 'rightWithHelp';
};

const emptyCounts = () => ({ answers: 0, rightAlone: 0, rightWithHelp: 0, rightUnknown: 0, wrong: 0 });
function countOutcomes(questions) {
  const c = emptyCounts();
  for (const q of questions) { c.answers += 1; c[outcomeOf(q)] += 1; }
  return c;
}
const addCounts = (list) => list.reduce((sum, c) => { for (const k of Object.keys(sum)) sum[k] += c[k]; return sum; }, emptyCounts());

function levelOf(c) {
  if (c.answers < ENOUGH) return 'not_enough';
  if (c.rightAlone / c.answers >= STRONG) return 'strong';
  return (c.answers - c.wrong) / c.answers < PASS ? 'needs_practice' : 'growing';
}

const key = (v) => String(v || '').trim().toLowerCase();
// The same class is stored as both "Grade 3" and "3".
const topicKey = (t) => [key(t.subject), key(t.topic), key(t.grade).replace(/^(grade|class)\s*/, '')].join('|');
const asked = (t) => (Array.isArray(t.per_question_results) ? t.per_question_results : []).filter((q) => q && typeof q === 'object');

/** Topics, the newest practised first, from tests in any order. */
function topicsFrom(tests) {
  const groups = new Map();
  for (const t of tests) groups.set(topicKey(t), [...(groups.get(topicKey(t)) || []), t]);
  return [...groups.values()].map((list) => {
    const sorted = list.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const counts = addCounts(sorted.filter((t) => asked(t).length).slice(0, NEWEST_TESTS).map((t) => countOutcomes(asked(t))));
    return {
      topic: sorted[0].topic, subject: sorted[0].subject, grade: sorted[0].grade,
      level: levelOf(counts), counts,
      tests: Math.max(sorted.length, ...sorted.map((t) => Number(t.tests) || 0)),
      lastAt: sorted.reduce((at, t) => (String(t.last_at || t.created_at) > at ? String(t.last_at || t.created_at) : at), ''),
      rows: sorted,
    };
  }).sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}

const text = (v) => (v === null || v === undefined ? '' : String(v));
/** One answered question as an adult reads it. */
const questionView = (q) => ({
  question: text(q.question), type: ['mcq', 'fill_blank', 'spoken'].includes(q.type) ? q.type : null,
  options: Array.isArray(q.options) ? q.options.map(text) : [],
  answer: text(q.studentAnswer), firstAnswer: text(q.firstAnswer), correctAnswer: text(q.correctAnswer),
  outcome: outcomeOf(q), attempts: Number.isInteger(q.attempts) ? q.attempts : null,
  hintShown: typeof q.hintShown === 'boolean' ? q.hintShown : null, hint: text(q.hint),
  reasoning: text(q.reasoning), feedback: q.type === 'spoken' ? text(q.evaluation?.feedback) : '',
});

module.exports = { outcomeOf, countOutcomes, addCounts, levelOf, topicsFrom, questionView, asked, NEWEST_TESTS, ENOUGH };
