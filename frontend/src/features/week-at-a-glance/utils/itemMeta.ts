import type { AppColors } from '../../../theme';
import type { WeekItem, WeekItemKind, WeekItemStatus } from '../api/weekAtAGlanceApi';

type Icon = 'file-text' | 'check-square' | 'calendar' | 'book-open' | 'target';

export const KIND_META: Record<WeekItemKind, { icon: Icon; label: string }> = {
  assignment: { icon: 'file-text', label: 'Assignment' },
  assessment: { icon: 'check-square', label: 'Assessment' },
  event: { icon: 'calendar', label: 'Event' },
  learning: { icon: 'book-open', label: 'Learning' },
  practice: { icon: 'target', label: 'Practice' },
};

const STATUS_LABEL: Record<WeekItemStatus, string> = {
  completed: 'Completed',
  due_today: 'Due today',
  upcoming: 'Upcoming',
  overdue: 'Overdue',
  scheduled: 'Scheduled',
  recommended: 'Practice',
  pending_review: 'To review',
};

export function statusLabel(item: WeekItem, role: string): string {
  if (role === 'teacher' && item.status === 'overdue') return 'Past due';
  return STATUS_LABEL[item.status] || item.status;
}

// Colours come from the theme so light/dark mode keep working.
export function statusColor(status: WeekItemStatus, c: AppColors): string {
  switch (status) {
    case 'completed': return c.accentGreen;
    case 'overdue': return c.accentRed;
    case 'due_today':
    case 'pending_review': return c.accentYellow;
    case 'recommended': return c.accentPurple;
    default: return c.accentBlue;
  }
}

export function kindColor(kind: WeekItemKind, c: AppColors): string {
  switch (kind) {
    case 'assignment': return c.accentYellow;
    case 'assessment': return c.accentBlue;
    case 'event': return c.accentCyan;
    case 'learning': return c.accentGreen;
    default: return c.accentPurple;
  }
}

// Where tapping an item goes, per portal (existing screens only).
const ROUTES: Record<string, Record<string, string>> = {
  student: { assignment: 'Assignments', challenge: 'Challenges', topic: 'LearningPaths' },
  parent: { assignment: 'ParentAssignments', challenge: 'ParentChallenges', topic: 'ParentLearning' },
  teacher: { assignment: 'TeacherAssignments', challenge: 'TeacherChallenges', topic: 'TeacherProgress' },
};

export const SCHEDULE_ROUTE: Record<string, string> = {
  student: 'Schedule',
  parent: 'ParentSchedule',
  teacher: 'TeacherSchedule',
};

/** Screen to open for an item; null means "show it in the Calendar tab". */
export function routeForItem(item: WeekItem, role: string): string | null {
  if (item.sourceType === 'schedule_event') return null;
  return ROUTES[role]?.[item.sourceType] ?? null;
}

export function itemMetaLine(item: WeekItem, role: string): string | null {
  const parts: string[] = [];
  if (item.time) parts.push(item.endTime ? `${item.time}–${item.endTime}` : item.time);
  if (item.subtitle) parts.push(item.subtitle);
  if (role === 'teacher' && item.progress) {
    parts.push(`${item.progress.submitted}/${item.progress.total} submitted`);
    if (item.progress.toReview) parts.push(`${item.progress.toReview} to review`);
  }
  if (item.score != null) parts.push(`Score ${item.score}%`);
  return parts.length ? parts.join(' · ') : null;
}
