// Pure helpers for timetable screens: labels, time formatting, the cell map
// and the colours of subject cards (light + dark, no violet or gold).
import type { DayCode, Entry, Issue, PeriodDef, PeriodType, SessionType, ListStatus } from './types';

export const ALL_DAYS: DayCode[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
export const DAY_SHORT: Record<string, string> = { MON: 'Mon', TUE: 'Tue', WED: 'Wed', THU: 'Thu', FRI: 'Fri', SAT: 'Sat', SUN: 'Sun' };
export const DAY_LONG: Record<string, string> = { MON: 'Monday', TUE: 'Tuesday', WED: 'Wednesday', THU: 'Thursday', FRI: 'Friday', SAT: 'Saturday', SUN: 'Sunday' };
const JS_DAY: DayCode[] = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
export const todayCode = (d = new Date()): DayCode => JS_DAY[d.getDay()];

export const SESSION_LABEL: Record<SessionType, string> = {
  class: 'Class', sports: 'Sports', library: 'Library', activity: 'Activity', assembly: 'Assembly', meeting: 'Meeting', free: 'Free period',
};
export const PERIOD_TYPE_LABEL: Record<PeriodType, string> = {
  class: 'Class', break: 'Break', lunch: 'Lunch', assembly: 'Assembly', activity: 'Activity', free: 'Free',
};
export const STATUS_LABEL: Record<ListStatus | 'superseded' | 'discarded', string> = {
  published: 'Published', draft: 'Draft', scheduled: 'Scheduled', needs_attention: 'Needs attention', not_created: 'Not created',
  from_classes: 'From class timetables', superseded: 'Earlier version', discarded: 'Discarded',
};
export const STATUS_TONE: Record<string, 'success' | 'warning' | 'error' | 'info' | 'neutral'> = {
  published: 'success', draft: 'warning', scheduled: 'info', needs_attention: 'error', not_created: 'neutral', from_classes: 'info', superseded: 'neutral',
};

export const isBreakPeriod = (p: PeriodDef) => p.type === 'break' || p.type === 'lunch';

// '13:05' -> '1:05 PM'
export function fmtTime(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  if (!m) return hhmm || '';
  const h = Number(m[1]);
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h >= 12 ? 'PM' : 'AM'}`;
}
export const timeRange = (p: { start: string; end: string }) => (p.start && p.end ? `${p.start} – ${p.end}` : p.start || '');
export function durationMin(p: { start: string; end: string }): number | null {
  const toM = (t: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  const a = toM(p.start);
  const b = toM(p.end);
  return a != null && b != null && b > a ? b - a : null;
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}
export function fmtDate(ymd: string | null | undefined): string {
  if (!ymd) return '';
  const d = new Date(`${ymd}T00:00:00`);
  return Number.isNaN(d.getTime()) ? ymd : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}
export const classLabel = (grade?: string | null, section?: string | null) => `${grade || ''}${section ? ` ${section}` : ''}`.trim();
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

// day|periodId -> entries in that cell
export function cellMap(entries: Entry[]): Map<string, Entry[]> {
  const m = new Map<string, Entry[]>();
  for (const e of entries) {
    const k = `${e.day}|${e.periodId}`;
    m.set(k, [...(m.get(k) || []), e]);
  }
  return m;
}

// entryId -> worst issue severity, for marking cells.
export function issuesByEntry(issues: Issue[]): Map<string, Issue[]> {
  const m = new Map<string, Issue[]>();
  for (const i of issues) {
    if (!i.entryId) continue;
    m.set(i.entryId, [...(m.get(i.entryId) || []), i]);
  }
  return m;
}

// Subject card colours: one stable tint per subject, readable in light and dark.
const LIGHT_TINTS = [
  { bg: '#E3EEFB', border: '#B9D2F0', fg: '#1D4E89' }, // blue
  { bg: '#E4F2E1', border: '#BFDDB8', fg: '#25602F' }, // green
  { bg: '#FDEBDD', border: '#F3CBAE', fg: '#8F3B0E' }, // peach
  { bg: '#E0F2F1', border: '#B3DDDA', fg: '#1F5F5B' }, // teal
  { bg: '#FBE4E6', border: '#F0BEC3', fg: '#8E2633' }, // rose
  { bg: '#EEF0D9', border: '#D6DBAF', fg: '#4E5A17' }, // olive
  { bg: '#F4E8DC', border: '#E0CBB4', fg: '#6B4423' }, // sand
];
const DARK_TINTS = [
  { bg: '#1E3550', border: '#2E4E70', fg: '#BFDBFF' },
  { bg: '#1E3A2C', border: '#2F5A45', fg: '#B5E6BE' },
  { bg: '#3A2A20', border: '#664532', fg: '#FFC9A3' },
  { bg: '#183836', border: '#2A5956', fg: '#A8E3DD' },
  { bg: '#3A2228', border: '#6B3A44', fg: '#FFB8C1' },
  { bg: '#2E3320', border: '#515A33', fg: '#DCE5A6' },
  { bg: '#33291F', border: '#5C4A36', fg: '#EBD3B6' },
];
export function subjectTint(subject: string, isDark: boolean) {
  const list = isDark ? DARK_TINTS : LIGHT_TINTS;
  let h = 0;
  const s = (subject || '').toLowerCase();
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return list[h % list.length];
}
// Non-lesson sessions keep one recognisable look each.
export function sessionTint(type: SessionType, subject: string, isDark: boolean) {
  if (type === 'class') return subjectTint(subject, isDark);
  const fixed: Record<string, number> = { sports: 1, library: 6, activity: 3, assembly: 5, meeting: 4, free: -1 };
  if (type === 'free') return isDark ? { bg: '#162238', border: '#425775', fg: '#B4C3D8' } : { bg: '#FBF6ED', border: '#D5C6B3', fg: '#6A584A' };
  return (isDark ? DARK_TINTS : LIGHT_TINTS)[fixed[type] ?? 0];
}

export const SESSION_ICON: Record<SessionType, string> = {
  class: 'book-open', sports: 'activity', library: 'book', activity: 'star', assembly: 'users', meeting: 'message-circle', free: 'coffee',
};

// Converts a published class view into the older PDF/print shape (utils/timetablePdf.ts).
export function toLegacyTimetable(title: string, periodDefs: PeriodDef[], workingDays: string[], entries: Entry[]) {
  return {
    grade: '', section: '', title,
    periodDefs: periodDefs.map((p) => ({ code: p.code, start: p.start, end: p.end, isBreak: isBreakPeriod(p) })),
    days: workingDays,
    slots: entries.filter((e) => e.type !== 'free').map((e) => ({
      id: e.id, day: e.day, periodCode: e.periodCode, subject: e.subject, room: e.room || null,
      teacherId: e.teacherId || null, teacherName: e.teacherName || null,
      materialUrl: e.materialUrl || null, materialName: e.materialName || null, color: null,
      classLabel: e.classLabel, grade: e.grade, section: e.section,
    })),
    permissions: { canManageTemplate: false, canEditSlot: false },
  };
}
