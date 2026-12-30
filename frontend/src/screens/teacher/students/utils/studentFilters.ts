import { INACTIVE_DAYS } from '../constants';
import type { Student, StudentStats } from '../types';
import { resolveStudentStatus } from '../../../../utils/studentStatus';

// A student counts as "inactive" only if they have ALREADY engaged at least
// once (a real last-active date) and haven't returned in 3+ days. A freshly
// added student who has never logged in is NOT inactive — otherwise every new
// student shows up under Inactive the moment the teacher adds them. Never-active
// students that linger are surfaced via "Needs Attention" instead (after its own
// grace window), so the two buckets don't both fire on brand-new accounts.
export function isInactiveStudent(s: Student): boolean {
  if (!s.lastActive) return false; // never engaged yet → not "inactive"
  const days = Math.floor((Date.now() - new Date(s.lastActive).getTime()) / 86400000);
  return days >= INACTIVE_DAYS;
}

// The leaders of the list: the first quarter (at most 5) by XP earned. A fixed "half the year's
// topics" was reached by nobody until late in the year, so this list stayed empty.
export function topPerformerIds(students: Student[]): Set<string> {
  const ranked = students.filter(s => (s.xpPoints || 0) > 0).sort((a, b) => (b.xpPoints || 0) - (a.xpPoints || 0));
  return new Set(ranked.slice(0, Math.min(5, Math.ceil(students.length / 4))).map(s => s.id));
}

export function filterStudents(
  students: Student[],
  search: string,
  activeTab: string,
  todayISO: string,
): Student[] {
  const query = search.trim().toLowerCase();
  const top = activeTab === 'Top Performers' ? topPerformerIds(students) : null;
  return students.filter(s => {
    const matchSearch = !query || [s.name, s.email].some(value => value?.toLowerCase().includes(query));
    const matchTab =
      activeTab === 'All'             ? true :
      activeTab === 'Needs Attention' ? resolveStudentStatus(s) === 'needs_attention' :
      activeTab === 'Active Today'    ? s.lastActive?.startsWith(todayISO) :
      activeTab === 'Inactive'        ? isInactiveStudent(s) :
      activeTab === 'Streak Risk'     ? (s.currentStreak || 0) === 1 :
      activeTab === 'Top Performers'  ? !!top?.has(s.id) :
      s.grade === activeTab;
    return matchSearch && matchTab;
  });
}

export function computeStats(students: Student[], todayISO: string): StudentStats {
  const progress = students.flatMap(s => {
    const value = studentProgress(s);
    return value === null ? [] : [value];
  });
  const streaks = students.map(s => s.currentStreak).filter(Number.isFinite);
  return {
    total: students.length,
    onTrack: students.filter(s => ['on_track', 'excelling'].includes(resolveStudentStatus(s))).length,
    attention: students.filter(s => resolveStudentStatus(s) === 'needs_attention').length,
    activeToday: students.filter(s => s.lastActive?.startsWith(todayISO)).length,
    inactive: students.filter(isInactiveStudent).length,
    streakRisk: students.filter(s => (s.currentStreak || 0) === 1).length,
    topPerformers: topPerformerIds(students).size,
    avgProgress: progress.length ? Math.round(progress.reduce((a, pct) => a + pct, 0) / progress.length) : null,
    bestStreak: streaks.length ? Math.max(...streaks) : null,
  };
}

export function studentProgress(student: Student) {
  return student.totalTopics !== 0 && Number.isFinite(student.progressPct) ? student.progressPct : null;
}
