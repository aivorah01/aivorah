import LEARNING_PATHS_SERVER_URL from '../../../../config/learningPathsServerUrl';
import STUDENTS_SERVER_URL from '../../../../config/studentsServerUrl';
import PARENT_SERVER_URL from '../../../../config/parentServerUrl';

export async function fetchChildren(parentEmail: string): Promise<any[]> {
  const res = await fetch(`${PARENT_SERVER_URL}/parent/${encodeURIComponent(parentEmail)}/children`);
  const data = await res.json();
  return Array.isArray(data) && data.length > 0 ? data : [];
}

export interface ProgressData {
  stats: any;
  weekly: number[];
  practiceInsights: any;
}

export interface SubjectProgress { label: string; completed: number; total: number; pct: number }

// A finished topic is saved by name, sometimes as "Subject|Topic".
function countBySubject(syllabus: { subject: string; topic: string }[], completedTopics: string[]): SubjectProgress[] {
  const done = new Set(completedTopics.map(t => t.trim().toLowerCase()));
  const bySubject = new Map<string, { completed: number; total: number }>();
  syllabus.forEach(({ subject, topic }) => {
    const counts = bySubject.get(subject) ?? { completed: 0, total: 0 };
    const name = topic.trim().toLowerCase();
    counts.total++;
    if (done.has(name) || done.has(`${subject.trim().toLowerCase()}|${name}`)) counts.completed++;
    bySubject.set(subject, counts);
  });
  return [...bySubject].map(([label, c]) => ({ label, ...c, pct: Math.round((c.completed / c.total) * 100) }));
}

export async function fetchProgressData(child: any): Promise<ProgressData> {
  const curriculumParam = encodeURIComponent(child.curriculum || 'IB PYP');
  const gradeParam = encodeURIComponent(child.grade || 'Grade 3');
  
  const [statsRes, weeklyRes, trendsRes, syllabusRes] = await Promise.all([
    fetch(`${STUDENTS_SERVER_URL}/student/${child.id}`).then(r => r.json()).catch(() => ({ error: true })),
    fetch(`${STUDENTS_SERVER_URL}/student/${child.id}/weekly`).then(r => r.json()).catch(() => null),
    fetch(`${STUDENTS_SERVER_URL}/student/${child.id}/mistake-trends`).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch(`${LEARNING_PATHS_SERVER_URL}/curriculum/syllabus-topics?curriculum=${curriculumParam}&grade=${gradeParam}`)
      .then(r => r.ok ? r.json() : null).catch(() => null),
  ]);

  let stats = null;
  if (statsRes && !statsRes.error) {
    if (Array.isArray(syllabusRes?.topics) && syllabusRes.topics.length > 0) {
      statsRes.totalTopics = syllabusRes.topics.length;
      statsRes.subjectProgress = countBySubject(syllabusRes.topics, statsRes.completedTopics ?? []);
    }
    stats = statsRes;
  }

  let weekly = [0, 0, 0, 0, 0, 0, 0];
  if (weeklyRes && weeklyRes.days) {
    const dayOrder = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const actMap: Record<string, number> = {};
    weeklyRes.days.forEach((d: any) => { actMap[d.day] = d.studyMinutes; });
    weekly = dayOrder.map(d => actMap[d] ?? 0);
  }

  return {
    stats,
    weekly,
    practiceInsights: trendsRes ?? null,
  };
}
