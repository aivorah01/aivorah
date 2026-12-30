// A second look at AI-made multiple-choice questions. The model gets the questions WITHOUT the marked
// answer and names every option that is right; a question stays only when that is the one marked option.
// If the check itself cannot run, the questions are returned as they came.
const EXTRA = 2; // made on top, so a dropped question does not leave the quiz short

const norm = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const isMcq = (q) => Array.isArray(q?.options) && q.options.length > 1 && !!norm(q.correct);

function checkPrompt(questions, { subject, grade, topic }) {
  return `You check a multiple-choice quiz before children see it (${[grade, subject, topic].filter(Boolean).join(', ')}).
For EACH question work out every option that is a correct answer. Be strict: if two options are both true, equal in value, or both fit the question, list both. If none is correct, or the question needs a picture or text that is not here, give an empty list.
${questions.map((q, i) => `${i}. ${q.question}\n${q.options.map((o, j) => `   [${j}] ${o}`).join('\n')}`).join('\n')}
Return ONLY JSON: {"checks":[{"i":0,"right":[2]}]} with one entry for every question.`;
}

async function keepSingleAnswer(questions, about, complete) {
  const mcq = questions.filter(isMcq);
  if (!mcq.length) return questions;
  let checks;
  try {
    checks = JSON.parse(await complete(checkPrompt(mcq, about))).checks;
  } catch (err) {
    console.warn('[quiz-check] skipped:', err.message);
    return questions;
  }
  if (!Array.isArray(checks)) return questions;
  const right = new Map(checks.map((c) => [Number(c?.i), (Array.isArray(c?.right) ? c.right : []).map(Number)]));
  const bad = new Set(mcq.filter((q, i) => {
    if (!right.has(i)) return false; // not looked at
    const r = right.get(i);
    return r.length !== 1 || norm(q.options[r[0]]) !== norm(q.correct);
  }));
  if (bad.size) console.log(`[quiz-check] dropped ${bad.size} of ${mcq.length} question(s) without exactly one right answer`);
  return questions.filter((q) => !bad.has(q));
}

// "3 questions on fractions" asks for 3, whatever the number box says.
function askedCount(text) {
  const m = /\b(\d{1,2})\s+(?:[a-z-]+\s+){0,3}(?:questions?|problems?|sums?|mcqs?)\b/i.exec(String(text || ''));
  const n = m ? Number(m[1]) : 0;
  return n >= 1 && n <= 10 ? n : null;
}

module.exports = { keepSingleAnswer, askedCount, EXTRA };
