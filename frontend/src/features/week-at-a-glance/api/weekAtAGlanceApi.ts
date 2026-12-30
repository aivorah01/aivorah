import SCHEDULE_SERVER_URL from '../../../config/scheduleServerUrl';
import { authHeader } from '../../../services/authHeader';
import type { ScheduleEvent } from '../../../screens/teacher/schedule/types';

// Shape of GET /schedule/week-at-a-glance (aivorah-schedule-service
// routes/weekAtAGlance.js). The server decides what the signed-in user may see.

export type WeekItemKind = 'assignment' | 'assessment' | 'event' | 'learning' | 'practice';
export type WeekItemStatus =
  | 'completed' | 'due_today' | 'upcoming' | 'overdue'
  | 'scheduled' | 'recommended' | 'pending_review';

export interface WeekItem {
  id: string;
  kind: WeekItemKind;
  sourceType: 'assignment' | 'challenge' | 'schedule_event' | 'topic';
  sourceId: string;
  title: string;
  subtitle: string | null;
  subject: string | null;
  date: string;
  time: string | null;
  endTime?: string | null;
  eventType?: string;
  status: WeekItemStatus;
  score?: number | null;
  progress?: { submitted: number; total: number; toReview: number };
  event?: ScheduleEvent;
}

export interface WeekDay {
  date: string;
  isToday: boolean;
  total: number;
  completed: number;
  due: number;
  overdue: number;
  events: number;
}

export interface WeekFilter { key: string; label: string; count: number }

export interface StudentSummary {
  total: number; tasks: number; completed: number; dueToday: number; upcoming: number; overdue: number;
  assignments: number; assessments: number; events: number;
  topicsPractised: number; recommendedPractice: number; averageScore: number | null;
}

export interface TeacherSummary {
  studentCount: number; sessions: number; assignments: number; assessments: number;
  submissions: number; toReview: number; needSupport: number; dueToday: number;
}

export interface StudentOption { id: string; name: string; grade: string | null; section: string | null }
export interface ClassOption { key: string; grade: string; section: string; label: string; homeroom: boolean }

export interface WeekAtAGlance {
  role: 'student' | 'parent' | 'teacher';
  week: { start: string; end: string; today: string };
  items: WeekItem[];
  days: WeekDay[];
  filters: WeekFilter[];
  summary: StudentSummary | TeacherSummary;
  student?: StudentOption | null;
  children?: StudentOption[];
  classes?: ClassOption[];
  class?: (ClassOption & { studentCount: number }) | null;
  support?: { studentId: string; name: string; reasons: string[] }[];
}

export interface WeekQuery {
  weekStart: string;
  today: string;
  childId?: string;
  classKey?: string;
  asParent?: boolean;
  teacherCalendar?: boolean;
}

export class WeekRequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function fetchWeekAtAGlance(q: WeekQuery, signal?: AbortSignal): Promise<WeekAtAGlance> {
  const params = new URLSearchParams({
    weekStart: q.weekStart,
    today: q.today,
    tz: String(new Date().getTimezoneOffset()),
  });
  if (q.asParent) params.set('as', 'parent'); // a teacher who is also a parent, in the parent portal
  if (q.childId) params.set('childId', q.childId);
  if (q.classKey) params.set('classKey', q.classKey);
  if (q.teacherCalendar) params.set('view', 'teacher-calendar');

  let headers: Record<string, string>;
  try {
    headers = await authHeader();
  } catch {
    throw new WeekRequestError('Please sign in again to see your week.', 401);
  }
  let res: Response;
  try {
    res = await fetch(`${SCHEDULE_SERVER_URL}/schedule/week-at-a-glance?${params.toString()}`, { headers, signal });
  } catch (e: any) {
    if (e?.name === 'AbortError') throw e;
    throw new WeekRequestError('Could not reach the schedule service. Check your connection and try again.', 0);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new WeekRequestError(body?.error || `Could not load this week (${res.status}).`, res.status);
  return body as WeekAtAGlance;
}
