// The words the pages use for what the engine reports.
import type { AppColors } from '../../theme';
import type { Dimension, ItemType, MasteryState, Mastery, Purpose } from './types';

// Starter questions are for Classes 3 to 5 only; other classes stay out of the menu until more exist.
export const SKILL_CHECK_GRADES = [3, 4, 5];
export function hasSkillChecks(grade?: string | null): boolean {
  return SKILL_CHECK_GRADES.includes(Number(String(grade ?? '').match(/\d{1,2}/)?.[0]));
}

export const showDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

/** For the student: never a failing label. */
export const LEARNER_STATE: Record<MasteryState, string> = {
  not_started: 'Not started',
  insufficient_evidence: 'Good start',
  developing: 'Growing',
  provisional_mastery: 'Strong',
  retained_mastery: 'Strong and remembered',
  retention_not_confirmed: 'Time to refresh',
};
/** For teachers, parents and the school. */
export const ADULT_STATE: Record<MasteryState, string> = {
  not_started: 'Not started',
  insufficient_evidence: 'Not enough answers yet',
  developing: 'Still learning',
  provisional_mastery: 'Strong so far',
  retained_mastery: 'Strong and remembered',
  retention_not_confirmed: 'Needs a refresh',
};
export const ADULT_STATE_HELP: Record<MasteryState, string> = {
  not_started: 'No check has been finished.',
  insufficient_evidence: 'There are too few answers to judge. This is not a low mark.',
  developing: 'There are enough answers, and some parts are not secure yet.',
  provisional_mastery: 'All parts are secure today. A memory check after a week confirms it.',
  retained_mastery: 'Still secure in a memory check at least a week later.',
  retention_not_confirmed: 'It was secure, but the memory check did not confirm it.',
};
export const stateColor = (state: MasteryState, c: AppColors) =>
  state === 'retained_mastery' || state === 'provisional_mastery' ? c.accentGreen
    : state === 'developing' || state === 'retention_not_confirmed' ? c.accentOrange : c.textMuted;

export const PURPOSE: Record<Purpose, string> = { diagnostic: 'First check', check: 'Next check', retention: 'Memory check' };
export const DIMENSION: Record<Dimension, { label: string; help: string }> = {
  conceptual: { label: 'Understanding', help: 'Knows what the idea means' },
  accuracy: { label: 'Accuracy', help: 'Gets the right answer' },
  independence: { label: 'Without hints', help: 'Gets it right without a hint' },
  application: { label: 'Using it', help: 'Uses it in stories and new situations' },
  reasoning: { label: 'Explaining', help: 'Can say why it works' },
};
export const DIMENSIONS = Object.keys(DIMENSION) as Dimension[];

const MISSING: Record<string, string> = {
  distinct_items: 'different questions answered', sessions: 'checks finished', independent_items: 'answers without a hint',
  conceptual_items: 'understanding questions', application_items: 'story questions', reasoning_items: 'explaining questions',
  unfamiliar_application: 'new-situation questions',
};
export const missingText = (m: Mastery['missing'][number]) => `${m.have} of ${m.need} ${MISSING[m.code] || m.code}`;
export const FLAG: Record<string, string> = {
  prompted_explanation: 'An explanation came only after we asked a second question, so it does not count as proof yet.',
  depends_on_hints: 'Many right answers needed a hint.',
};

export const ITEM_TYPE: Record<ItemType, string> = {
  integer: 'Whole number', decimal: 'Decimal', fraction: 'Fraction', mcq: 'Choose one', division: 'Quotient and remainder', unit: 'Number with a unit', explain: 'Written explanation',
};
export const ANSWER_HINT: Record<ItemType, string> = {
  integer: 'Type a number', decimal: 'Type a decimal, like 2.5', fraction: 'Type a fraction, like 1/2', mcq: '',
  division: 'Like 2 remainder 1', unit: 'A number and a unit, like 20 cm', explain: 'Write your idea in your own words',
};
export const percent = (v: number | null) => (v === null ? 'No answers yet' : `${Math.round(v * 100)}%`);
