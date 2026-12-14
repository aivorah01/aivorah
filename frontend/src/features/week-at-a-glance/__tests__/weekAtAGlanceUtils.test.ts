import { addDaysISO, dayHeading, mondayOf, weekRangeLabel } from '../utils/weekDates';
import { itemMetaLine, routeForItem, statusLabel } from '../utils/itemMeta';
import type { WeekItem } from '../api/weekAtAGlanceApi';

const item = (over: Partial<WeekItem>): WeekItem => ({
  id: 'x', kind: 'assignment', sourceType: 'assignment', sourceId: 'a1', title: 'T', subtitle: null,
  subject: null, date: '2026-11-26', time: null, status: 'upcoming', ...over,
});

describe('weekDates', () => {
  test('weeks start on Monday, also across month ends', () => {
    expect(mondayOf('2026-11-26')).toBe('2026-11-23');
    expect(mondayOf('2026-11-29')).toBe('2026-11-23');
    expect(mondayOf('2026-12-02')).toBe('2026-11-30');
    expect(addDaysISO('2026-11-30', -7)).toBe('2026-11-23');
  });

  test('labels', () => {
    expect(weekRangeLabel('2026-11-23', '2026-11-29')).toBe('Mon 23 – Sun 29 Nov 2026');
    expect(weekRangeLabel('2026-11-30', '2026-12-06')).toBe('Mon 30 Nov – Sun 6 Dec 2026');
    expect(dayHeading('2026-11-26', '2026-11-26')).toBe('Today · Thu, 26 Nov');
    expect(dayHeading('2026-11-25', '2026-11-26')).toBe('Wed, 25 Nov');
  });
});

describe('itemMeta', () => {
  test('each portal opens its own existing screen; events go to the Calendar tab', () => {
    expect(routeForItem(item({}), 'student')).toBe('Assignments');
    expect(routeForItem(item({ sourceType: 'challenge' }), 'parent')).toBe('ParentChallenges');
    expect(routeForItem(item({ sourceType: 'topic' }), 'teacher')).toBe('TeacherProgress');
    expect(routeForItem(item({ sourceType: 'schedule_event', kind: 'event' }), 'student')).toBeNull();
  });

  test('teachers see submission progress; past work reads "Past due" for them', () => {
    const t = item({ status: 'overdue', progress: { submitted: 3, total: 5, toReview: 2 }, subtitle: 'Maths' });
    expect(itemMetaLine(t, 'teacher')).toBe('Maths · 3/5 submitted · 2 to review');
    expect(statusLabel(t, 'teacher')).toBe('Past due');
    expect(statusLabel(t, 'student')).toBe('Overdue');
  });

  test('event times and scores show in the meta line', () => {
    expect(itemMetaLine(item({ time: '09:00', endTime: '10:00', subtitle: 'Room 4' }), 'student')).toBe('09:00–10:00 · Room 4');
    expect(itemMetaLine(item({ score: 80 }), 'student')).toBe('Score 80%');
    expect(itemMetaLine(item({}), 'student')).toBeNull();
  });
});
