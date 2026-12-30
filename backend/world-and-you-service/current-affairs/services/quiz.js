// Weekly quiz: choosing each student's 10 questions and grading answers. Pure functions.
const crypto = require('crypto');

const QUIZ_SIZE = 10;

// A stable pseudo-random rank for one question for one student.
function rank(seed, id) {
  return crypto.createHash('sha256').update(`${seed}|${id}`).digest('hex');
}

// The seed: the same student, age group and week always get the same questions.
function studentSeed(email, ageGroup, weekStart) {
  return `${String(email || '').trim().toLowerCase()}|${ageGroup}|${weekStart}`;
}

// Picks a student's 10 questions from the week's bank (one per story, up to 42)
// and puts them in a mixed order. Each question gets a rank from a hash of the
// student's seed and the question id; the 10 lowest ranks are taken, in rank
// order. So the choice:
//  - differs between students, and is the same on every refresh or resume;
//  - barely moves if the bank changes (a question taken down is replaced by
//    the 11th; the other 9 stay, in the same order);
//  - always keeps questions the student already answered (answeredIds), even
//    if they were taken down since, so a started quiz stays out of 10.
// A bank of 10 or fewer gives everyone all of it.
function pickForStudent(rows, seed, answeredIds = []) {
  const answered = new Set((answeredIds || []).map(String));
  const byId = new Map();
  for (const q of rows || []) if (q && !byId.has(String(q.id))) byId.set(String(q.id), q);
  const byRank = (x, y) => (x.r < y.r ? -1 : x.r > y.r ? 1 : 0);
  const ranked = [...byId.values()].map((q) => ({ q, r: rank(seed, q.id) })).sort(byRank);
  const isLive = (q) => q.status === undefined || q.status === 'published';
  const chosen = ranked.filter((x) => answered.has(String(x.q.id))).slice(0, QUIZ_SIZE);
  for (const x of ranked) {
    if (chosen.length >= QUIZ_SIZE) break;
    if (!answered.has(String(x.q.id)) && isLive(x.q)) chosen.push(x);
  }
  return chosen.sort(byRank).map((x) => x.q);
}

// The AI puts the right answer first or third far too often, so from this quiz week on the options are shown in
// a mixed order. The order depends on the question id only, so showing, checking and grading always agree. Earlier
// weeks keep their order: students already have saved answers there (an answer is saved as the option's number).
const MIX_FROM = '2027-01-03';
const FIXED_ORDER = /\b(all|none|both|any|neither) of (the|these|them)\b|\b(both|neither|only) \(?[a-d]\)?\b/i;
function mixOptions(row) {
  const options = Array.isArray(row?.options) ? row.options : [];
  if (String(row?.week_start || '') < MIX_FROM || row.question_type === 'true_false') return row;
  if (options.length < 3 || options.some((o) => FIXED_ORDER.test(String(o)))) return row;
  const order = options.map((_, i) => i).sort((a, b) => (rank(`options|${row.id}`, a) < rank(`options|${row.id}`, b) ? -1 : 1));
  return { ...row, options: order.map((i) => options[i]), correct_index: order.indexOf(row.correct_index) };
}

// What the student sees before answering — no correct answer, no explanation.
function publicQuestion(row) {
  return {
    id: row.id,
    category: row.category,
    type: row.question_type,
    question: row.question,
    options: row.options,
    storyId: row.story_id || null,
  };
}

function reveal(row) {
  return {
    correctIndex: row.correct_index,
    explanation: row.explanation,
    extraFact: row.extra_fact || null,
    storyId: row.story_id || null,
  };
}

// answers: [{ questionId, answer }] where answer is the chosen option index.
// Unanswered or out-of-range answers count as wrong.
function gradeQuiz(questions, answers) {
  const chosen = new Map();
  for (const a of Array.isArray(answers) ? answers : []) {
    if (a && a.questionId) chosen.set(String(a.questionId), a.answer);
  }
  const results = questions.map((q) => {
    const raw = chosen.get(String(q.id));
    const selected = Number.isInteger(raw) && raw >= 0 && raw < q.options.length ? raw : null;
    return {
      questionId: q.id,
      category: q.category,
      type: q.question_type,
      question: q.question,
      options: q.options,
      selected,
      correct: selected === q.correct_index,
      ...reveal(q),
    };
  });
  const score = results.filter((r) => r.correct).length;
  const total = results.length;
  return { score, total, percentage: total ? Math.round((score / total) * 100) : 0, results };
}

module.exports = { QUIZ_SIZE, pickForStudent, studentSeed, publicQuestion, reveal, gradeQuiz, mixOptions };
