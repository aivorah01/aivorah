import LEARNING_PATHS_SERVER_URL from '../config/learningPathsServerUrl';
import { normalizeCurriculum } from './curriculum';

export interface CurriculumTopic { subject: string; topic: string; grade: string }

interface SubjectRow {
  subject?: string;
  chapters?: { title?: string }[];
  topics?: { topic?: string }[];
  units?: string[];
}

// Subjects with their chapters/topics for any curriculum + grade. An unset
// curriculum keeps the app's old default, IB PYP.
export function curriculumSubjectsUrl(curriculum: string | null | undefined, grade: string): string {
  const c = normalizeCurriculum(curriculum) || 'IB PYP';
  return `${LEARNING_PATHS_SERVER_URL}/curriculum/subjects?grade=${encodeURIComponent(grade)}&curriculum=${encodeURIComponent(c)}`;
}

// Flat list of what a student learns: chapter titles where the subject has
// them (CBSE, ICSE, Cambridge), else its topics (IB), else its unit names.
export function topicsFromSubjects(data: { subjects?: SubjectRow[] } | null | undefined, grade: string): CurriculumTopic[] {
  return (data?.subjects ?? []).flatMap((s) => {
    if (!s?.subject) return [];
    const subject = s.subject;
    const names = s.chapters?.length ? s.chapters.map((c) => c.title)
      : s.topics?.length ? s.topics.map((t) => t.topic)
      : s.units ?? [];
    return names.filter((n): n is string => !!n).map((topic) => ({ subject, topic, grade }));
  });
}
