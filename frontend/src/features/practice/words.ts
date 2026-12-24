import type { AppColors } from '../../theme';
import type { Measures, Outcome, PracticeAnswer, PracticeLevel, PracticeRow } from './types';

export const OUTCOME: Record<Outcome, { adult: string; student: string; icon: 'check-circle' | 'zap' | 'help-circle' | 'x-circle' }> = {
  rightAlone: { adult: 'Right alone', student: 'Right on your own', icon: 'check-circle' },
  rightWithHelp: { adult: 'Right with help', student: 'Right with help', icon: 'zap' },
  rightUnknown: { adult: 'Right, not known how', student: 'Right', icon: 'help-circle' },
  wrong: { adult: 'Wrong', student: 'To go over again', icon: 'x-circle' },
};
export const outcomeColor = (o: Outcome, c: AppColors) =>
  o === 'rightAlone' ? c.accentGreen : o === 'rightWithHelp' ? c.accentOrange : o === 'wrong' ? c.accentRed : c.textMuted;

export const LEVEL: Record<PracticeLevel, { label: string; help: string }> = {
  strong: { label: 'Strong', help: 'At least 8 of 10 answers are right without a hint and on the first try.' },
  growing: { label: 'Growing', help: 'Most answers are right, but not yet enough of them without help.' },
  needs_practice: { label: 'Needs practice', help: 'Fewer than 6 of 10 answers are right. Go over this topic again.' },
  not_enough: { label: 'Not enough answers yet', help: 'There are too few saved answers to judge. This is not a low mark.' },
};
export const levelColor = (l: PracticeLevel, c: AppColors) =>
  l === 'strong' ? c.accentGreen : l === 'growing' ? c.accentOrange : l === 'needs_practice' ? c.accentRed : c.textMuted;

export const hasResult = (m: Measures) => Object.values(m.scores).some((v) => v !== null);

export const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** How much a student has done, in one line for the list. */
export function doneText(l: Pick<PracticeRow, 'tests' | 'checks'>): string {
  const parts = [l.tests > 0 && `${many(l.tests, 'practice test')} done`, l.checks.length > 0 && `${many(l.checks.length, 'skill')} checked`].filter(Boolean);
  return parts.join(', ') || 'Nothing done yet';
}

/** How the answer was given, for an adult. */
export function howAnswered(q: PracticeAnswer): string {
  if (q.type === 'spoken') return 'Spoken answer';
  if (q.attempts === null) return 'Tries and hints were not recorded for this older test';
  return `${q.attempts} ${q.attempts === 1 ? 'try' : 'tries'}, ${q.hintShown ? 'hint seen' : 'no hint'}`;
}
