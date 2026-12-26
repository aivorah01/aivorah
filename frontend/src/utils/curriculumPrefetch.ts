import LEARNING_PATHS_SERVER_URL from '../config/learningPathsServerUrl';
import { isCbseCurriculum } from './curriculum';

// Warms the Dashboard's subject and chapter names the moment a student's
// session is resolved, so the first Dashboard visit has them on mount.
// Read synchronously by useDashboardData.

export type CachedSubjectChapters = { subject: string; chapters: string[] }[];

const memSubjects = new Map<string, CachedSubjectChapters>();

// `curriculum` is the value sent to the learning-paths service, so two
// curricula of the same grade never share an entry.
export function subjectsCacheKey(curriculum: string, grade: string): string {
  return `${curriculum}|${grade}`;
}

export function getMemorySubjectChapters(key: string): CachedSubjectChapters | undefined {
  return memSubjects.get(key);
}

const NO_CONTENT_GRADES = ['Nursery', 'LKG', 'UKG'];

// Fire-and-forget — callers must NOT await this on the auth-resolution path,
// it should never delay login.
export async function prefetchStudentDashboard(user: { role?: string; grade?: string; curriculum?: string }): Promise<void> {
  try {
    if (user.role !== 'student') return;
    const grade = user.grade || 'Grade 3';
    if (NO_CONTENT_GRADES.includes(grade)) return;
    // DashboardScreen works out an unset curriculum from the grade; leave that case to it.
    if (!user.curriculum) return;
    const curriculum = isCbseCurriculum(user.curriculum) ? 'CBSE' : user.curriculum.trim();
    const res = await fetch(`${LEARNING_PATHS_SERVER_URL}/curriculum/subjects?grade=${encodeURIComponent(grade)}&curriculum=${encodeURIComponent(curriculum)}`);
    if (!res.ok) return;
    const d = await res.json();
    if (!Array.isArray(d.subjects) || d.subjects.length === 0) return;
    memSubjects.set(subjectsCacheKey(curriculum, grade), d.subjects.map((s: any) => ({
      subject: s.subject,
      chapters: (s.chapters?.length ? s.chapters.map((c: any) => c.title) : s.units?.map((u: any) => (typeof u === 'string' ? u : u?.title)).filter(Boolean)) || [],
    })));
  } catch {
    // Best-effort — the Dashboard fetches for itself.
  }
}
