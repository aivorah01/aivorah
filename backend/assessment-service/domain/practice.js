// Measures the practice tests in My Learning Paths, for every class and subject.
// An answer is right alone, right with help (a hint or a second try) or wrong.
// Older tests did not record hints or tries: a right answer there is "right,
// not known how", and it never counts as proof that the student can do it alone.
const { DIMENSIONS } = require('./mastery');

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

const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
const round = (v) => (v === null ? null : Math.round(v * 10000) / 10000);
const right = (q) => (q.isCorrect ? 1 : 0);
/** The spoken explanation's mark, 0 to 1. Null when it was not marked. */
const spokenMark = (q) => {
  const score = q.evaluation?.score;
  if (typeof score !== 'number') return null;
  return Math.min(1, Math.max(0, score / (Number(q.evaluation.outOf) || 10)));
};

/** The same five parts as a Skill Check. A part that no answer measures is null, never zero. */
function partsOf(questions) {
  const marked = questions.filter((q) => q.type !== 'spoken' && q.checked !== false);
  return {
    conceptual: mean(marked.filter((q) => q.part === 'understanding').map(right)),
    accuracy: mean(marked.map(right)),
    independence: mean(marked.filter((q) => Number.isInteger(q.attempts) && typeof q.hintShown === 'boolean').map((q) => (outcomeOf(q) === 'rightAlone' ? 1 : 0))),
    application: mean(marked.filter((q) => q.part === 'using').map(right)),
    reasoning: mean(questions.filter((q) => q.type === 'spoken').map(spokenMark).filter((v) => v !== null)),
  };
}

/** The parts of one test. An old test that saved only its mark still has its accuracy. */
function testParts(test) {
  const questions = asked(test);
  const parts = partsOf(questions);
  if (!questions.length && test.total_questions > 0) parts.accuracy = Math.min(1, (test.correct_answers || 0) / test.total_questions);
  return Object.fromEntries(DIMENSIONS.map((d) => [d, round(parts[d])]));
}

const meanParts = (list) => Object.fromEntries(DIMENSIONS.map((d) => [d, mean(list.map((s) => s?.[d]).filter((v) => typeof v === 'number'))]));
/** One result from many topics and skills: each one counts once in every part it measures. */
function averageParts(list, floors) {
  const exact = meanParts(list);
  const scores = Object.fromEntries(DIMENSIONS.map((d) => [d, round(exact[d])]));
  return { scores, below: DIMENSIONS.filter((d) => scores[d] !== null && scores[d] < floors[d]) };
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
    const newest = sorted.filter((t) => asked(t).length).slice(0, NEWEST_TESTS).flatMap(asked);
    const counts = countOutcomes(newest);
    return {
      topic: sorted[0].topic, subject: sorted[0].subject, grade: sorted[0].grade, curriculum: sorted[0].curriculum || null,
      level: levelOf(counts), counts, parts: partsOf(newest),
      tests: Math.max(sorted.length, ...sorted.map((t) => Number(t.tests) || 0)),
      lastAt: sorted.reduce((at, t) => (String(t.last_at || t.created_at) > at ? String(t.last_at || t.created_at) : at), ''),
      rows: sorted,
    };
  }).sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}

const gradeOf = (g) => { const v = String(g || '').trim().replace(/^(grade|class)\s*/i, ''); return v ? `Grade ${v}` : null; };
const byName = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true, sensitivity: 'base' });
const KINDS = ['chapter', 'other', 'skill_check'];

/**
 * Results by subject and by chapter for one student or a whole class. `learners`
 * holds each student's entries: { subject, grade, kind, chapter, chapterNo, name, parts }.
 * Every student counts once in a group, however many topics they practised there.
 */
function breakdown(learners, floors) {
  const group = (keyOf) => {
    const groups = new Map();
    learners.forEach((entries, who) => {
      for (const e of entries) {
        const k = keyOf(e);
        if (!groups.has(k)) groups.set(k, { first: e, people: new Map() });
        const { people } = groups.get(k);
        people.set(who, [...(people.get(who) || []), e]);
      }
    });
    return [...groups.values()].map(({ first, people }) => {
      const all = [...people.values()];
      return {
        first, students: people.size,
        topics: [...new Map(all.flat().reverse().map((e) => [key(e.name), e.name])).values()].sort(byName),
        measures: averageParts(all.map((entries) => meanParts(entries.map((e) => e.parts))), floors),
      };
    });
  };
  const chapterKey = (e) => [key(e.subject), e.kind, ...(e.kind === 'chapter' ? [key(gradeOf(e.grade)), key(e.chapter)] : [])].join('|');
  const chapters = group(chapterKey).map(({ first: e, ...g }) => {
    const known = e.kind === 'chapter';
    return { of: key(e.subject), result: { kind: e.kind, chapter: known ? e.chapter : null, chapterNo: known ? e.chapterNo : null, grade: known ? gradeOf(e.grade) : null, ...g } };
  }).sort(({ result: a }, { result: b }) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || byName(a.grade || '', b.grade || '')
    || (a.chapterNo ?? 999) - (b.chapterNo ?? 999) || byName(a.chapter || '', b.chapter || ''));
  return group((e) => key(e.subject)).map(({ first, students, measures }) => ({
    subject: first.subject, students, measures, chapters: chapters.filter((c) => c.of === key(first.subject)).map((c) => c.result),
  })).sort((a, b) => byName(a.subject, b.subject));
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

module.exports = { outcomeOf, countOutcomes, addCounts, levelOf, partsOf, averageParts, meanParts, breakdown, gradeOf, testParts, topicsFrom, questionView, asked, NEWEST_TESTS, ENOUGH };
