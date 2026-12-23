// Marks practice inside a lesson and moves up the hint ladder. Practice helps
// a learner learn; it is never evidence of mastery.
const MAX_WRONG = 3;
const clean = (v) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/** 'correct', 'incorrect', or { again } when it is not an answer to this question. */
function mark(p, answer) {
  const said = clean(answer);
  if (!said || said.length > 60) return { again: 'Write your answer first.' };
  if (p.answerType === 'choice') return p.options.some((o) => o.id === said) ? (said === p.answer ? 'correct' : 'incorrect') : { again: 'Please choose one of the answers.' };
  if (p.answerType === 'number') {
    const n = said.replace(/[ ,]/g, '');
    return /^\d+$/.test(n) ? (BigInt(n) === BigInt(p.answer) ? 'correct' : 'incorrect') : { again: 'Please write a whole number.' };
  }
  if (p.answerType === 'fraction') {
    const m = /^(\d+) ?\/ ?(\d+)$/.exec(said);
    return m ? (`${Number(m[1])}/${Number(m[2])}` === p.answer ? 'correct' : 'incorrect') : { again: 'Please write a fraction, like 1/2.' };
  }
  const m = /^(\d+)(?: ?(?:and |, ?)?(?:remainder|rem|r)\.? ?(\d+))?$/.exec(said);
  if (!m) return { again: 'Please write it like "2 remainder 1".' };
  const [each, left] = p.answer.split(' remainder ').map(Number);
  if (m[2] === undefined) return Number(m[1]) === each ? { again: 'Good start! How many are left over?' } : 'incorrect';
  return Number(m[1]) === each && Number(m[2]) === left ? 'correct' : 'incorrect';
}

const fresh = { wrong: 0, hints: 0, outcome: null };

/** State after one answer. A wrong answer opens the next hint; after the last try the solution is shown. */
function step(state = fresh, verdict, hintCount) {
  if (verdict === 'correct') return { ...state, outcome: state.wrong || state.hints ? 'with_help' : 'alone' };
  const wrong = state.wrong + 1;
  return { wrong, hints: Math.min(state.hints + 1, hintCount), outcome: wrong >= MAX_WRONG ? 'shown' : null };
}

module.exports = { mark, step, fresh, MAX_WRONG };
