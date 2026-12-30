import ATTENDANCE_SERVER_URL from '../../../config/attendanceServerUrl';
import { authHeader } from '../../../services/authHeader';

export interface MyClass {
  grade: string;
  section: string;
  label: string;
  code: string;
  classTeacherEmail: string | null;
  classTeacherName: string | null;
  studentCount: number;
  studentId?: string;
  studentName?: string;
}

// Moved off the monolith's own /classes/mine (which read an unused Prod
// Supabase project and trusted a bare ?email= query param) onto
// aivorah-attendance-service's enriched version of the same route, behind
// a real Firebase token.
export async function fetchMyClasses(asParent = false): Promise<MyClass[]> {
  const headers = await authHeader();
  const res = await fetch(`${ATTENDANCE_SERVER_URL}/classes/mine${asParent ? '?as=parent' : ''}`, { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return Array.isArray(data?.classes) ? data.classes : [];
}

// Teacher "My Classes": Home Classes and Teaching Classes, one card per
// grade + section with the teacher's subjects, timetable status and next period.
export interface TeacherClassCard {
  grade: string;
  section: string;
  label: string;
  kind: 'home' | 'teaching';
  subjects: string[];
  studentCount: number;
  classTeacherEmail: string | null;
  timetable: { status: 'active' | 'upcoming' | 'not_scheduled'; periodsPerWeek: number; from?: string };
  nextPeriod: { day: string; periodCode: string; start: string; end: string; subject: string; room: string; isToday: boolean; inDays: number } | null;
}
export interface TeacherClassesView { homeClasses: TeacherClassCard[]; teachingClasses: TeacherClassCard[] }

export async function fetchTeacherClasses(): Promise<TeacherClassesView> {
  const headers = await authHeader();
  const res = await fetch(`${ATTENDANCE_SERVER_URL}/classes/mine`, { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return {
    homeClasses: Array.isArray(data?.homeClasses) ? data.homeClasses : [],
    teachingClasses: Array.isArray(data?.teachingClasses) ? data.teachingClasses : [],
  };
}
