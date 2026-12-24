// Results by week or by month, from the practice tests of one student.
import type { Dimension } from '../assessment/types';
import { DIMENSIONS } from '../assessment/words';
import type { PracticeTest } from './types';

export type By = 'week' | 'month';
export type Period = { start: Date; label: string; name: string; tests: number; scores: Record<Dimension, number | null> };
export type Change = { before: Period; now: Period; points: number };
type Dated = Pick<PracticeTest, 'at' | 'scores'>;

const SHOWN = { week: 8, month: 6 };
const day = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
/** Weeks start on Monday, in the reader's own time zone. `back` counts whole periods into the past. */
function startOf(date: Date, by: By, back = 0) {
  if (by === 'month') return new Date(date.getFullYear(), date.getMonth() - back, 1);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7) - 7 * back);
}

/** The newest weeks or months, oldest first. Every test counts once; a part that nothing measured is null, never zero. */
export function periodsOf(tests: Dated[], by: By, today = new Date()): Period[] {
  return Array.from({ length: SHOWN[by] }, (_, i) => {
    const back = SHOWN[by] - 1 - i;
    const start = startOf(today, by, back);
    const end = startOf(today, by, back - 1);
    const mine = tests.filter((t) => { const at = new Date(t.at); return at >= start && at < end; });
    const mean = (d: Dimension) => {
      const values = mine.map((t) => t.scores?.[d]).filter((v): v is number => typeof v === 'number');
      return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    };
    const month = start.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    return {
      start, tests: mine.length, scores: Object.fromEntries(DIMENSIONS.map((d) => [d, mean(d)])) as Period['scores'],
      label: by === 'week' ? day(start) : start.toLocaleDateString('en-IN', { month: 'short' }),
      name: by === 'week' ? `week of ${day(start)}` : month,
    };
  });
}

/** The newest period with a result against the one before it that has a result. Null: nothing to compare yet. */
export function changeOf(periods: Period[], d: Dimension): Change | null {
  const [before, now] = periods.filter((p) => p.scores[d] !== null).slice(-2);
  if (!now) return null;
  return { before, now, points: Math.round(now.scores[d]! * 100) - Math.round(before.scores[d]! * 100) };
}
