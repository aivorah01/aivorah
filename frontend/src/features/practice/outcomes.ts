// Three results for every practice answer: right alone, right with help (a hint
// or a second try) and wrong. The same rules as the server
// (backend/assessment-service/domain/practice.js), used for the student's own
// result page the moment a test ends.
import type { Outcome, PracticeCounts } from './types';

type Saved = { isCorrect?: boolean; checked?: boolean; type?: string | null; attempts?: number | null; hintShown?: boolean | null };

export function outcomeOf(q: Saved): Outcome {
  if (!q.isCorrect) return 'wrong';
  if (q.checked === false) return 'rightUnknown';
  if (q.type === 'spoken') return 'rightAlone';
  if (!Number.isInteger(q.attempts) || typeof q.hintShown !== 'boolean') return 'rightUnknown';
  return q.attempts === 1 && !q.hintShown ? 'rightAlone' : 'rightWithHelp';
}

export function countOutcomes(questions: (Saved | null | undefined)[]): PracticeCounts {
  const c: PracticeCounts = { answers: 0, rightAlone: 0, rightWithHelp: 0, rightUnknown: 0, wrong: 0 };
  for (const q of questions) if (q) { c.answers += 1; c[outcomeOf(q)] += 1; }
  return c;
}

/** How a right answer was reached, in the student's words. Empty when it was not recorded. */
export function helpUsed(q: Saved): string {
  const outcome = outcomeOf(q);
  if (outcome === 'rightAlone') return 'On your own.';
  if (outcome !== 'rightWithHelp') return '';
  const tries = Number(q.attempts);
  if (tries === 1) return 'Right with a hint.';
  return `Right on try ${tries}${q.hintShown ? ', with a hint' : ''}.`;
}
