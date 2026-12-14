/**
 * Teaching Classes (School Admin): a teacher's Home Classes and the other
 * classes + subjects they teach. aivorah-school-admin-service
 * /school-admin/teachers/:id/assignments, /school-admin/subjects and the
 * Home Class endpoint; ending an assignment whose periods are scheduled goes
 * through aivorah-timetable-resources-service (reassign / unassign + publish).
 */
import SCHOOL_ADMIN_SERVER_URL from '../../config/schoolAdminServerUrl';
import TIMETABLE_RESOURCES_SERVER_URL from '../../config/timetableResourcesServerUrl';
import { authHeader } from '../../services/authHeader';

export class AssignmentsError extends Error {
  status: number;
  body: any;
  constructor(message: string, status: number, body: any = {}) { super(message); this.status = status; this.body = body || {}; }
}

export type TimetableStatus = 'scheduled' | 'upcoming' | 'draft' | 'none';

export interface TeachingAssignment {
  id: string;
  teacherId: string;
  grade: string;
  section: string;
  label: string;
  subject: string;
  curriculum: string | null;
  academicYear: string | null;
  source: 'admin' | 'timetable_backfill';
  revision: number;
  archived?: boolean;
  timetable: {
    status: TimetableStatus;
    periodsPerWeek: number;
    periods: { day: string; periodCode: string; start: string; end: string; subject: string; room: string }[];
    upcomingFrom: string | null;
    upcomingPeriods: number;
    draftPeriods: number;
  } | null;
}

export interface HomeClass { grade: string; section: string; label: string; studentCount: number; timetable: { status: 'published' | 'upcoming' | 'draft' | 'none' } }
export interface ClassOption { grade: string; section: string; label: string; studentCount: number }

export interface TeacherAssignments {
  teacher: { id: string; name: string; email: string; status: string; phone: string | null; joinedAt: string; profileSubjects: string[] };
  homeClasses: HomeClass[];
  teaching: TeachingAssignment[];
  classes: ClassOption[];
  curriculum: string | null;
  academicYear: string | null;
}

export interface RemovalImpact {
  assignment: TeachingAssignment;
  periods: { day: string; periodCode: string; start: string; end: string; subject: string; room: string }[];
  periodsPerWeek: number;
  draftPeriods: number;
  upcomingFrom: string | null;
  upcomingPeriods: number;
  hasPeriods: boolean;
  eligibleTeachers: { id: string; name: string }[];
  accessLost: string[];
}

async function call<T>(base: string, path: string, adminEmail: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let headers: Record<string, string> = {};
  try { headers = await authHeader(); } catch { /* the server says if sign-in is needed */ }
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  const sep = path.includes('?') ? '&' : '?';
  let res: Response;
  try {
    res = await fetch(`${base}${path}${base === SCHOOL_ADMIN_SERVER_URL ? `${sep}adminEmail=${encodeURIComponent(adminEmail)}` : ''}`, {
      method: init.method || 'GET', headers, body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new AssignmentsError('Could not reach the server. Check your connection and try again.', 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new AssignmentsError(data?.error || (res.status >= 500 ? 'The server had a problem. Please try again.' : 'Request failed'), res.status, data);
  return (data ?? {}) as T;
}

const SA = SCHOOL_ADMIN_SERVER_URL;
const enc = encodeURIComponent;

export const fetchTeacherAssignments = (adminEmail: string, teacherId: string) =>
  call<TeacherAssignments>(SA, `/school-admin/teachers/${enc(teacherId)}/assignments`, adminEmail);

export const fetchSubjects = (adminEmail: string, grade: string, section: string) =>
  call<{ curriculum: string | null; subjects: string[] }>(SA, `/school-admin/subjects?grade=${enc(grade)}&section=${enc(section)}`, adminEmail);

export const addTeachingClass = (adminEmail: string, teacherId: string, body: { grade: string; section: string; subjects: string[] }) =>
  call<{ ok: true; ids: string[] }>(SA, `/school-admin/teachers/${enc(teacherId)}/assignments`, adminEmail, { method: 'POST', body });

export const changeTeachingSubject = (adminEmail: string, teacherId: string, id: string, subject: string, revision: number) =>
  call<{ ok: true }>(SA, `/school-admin/teachers/${enc(teacherId)}/assignments/${enc(id)}`, adminEmail, { method: 'PATCH', body: { subject, revision } });

export const fetchRemovalImpact = (adminEmail: string, teacherId: string, id: string) =>
  call<RemovalImpact>(SA, `/school-admin/teachers/${enc(teacherId)}/assignments/${enc(id)}/impact`, adminEmail);

export const removeTeachingClass = (adminEmail: string, teacherId: string, id: string, revision: number) =>
  call<{ ok: true }>(SA, `/school-admin/teachers/${enc(teacherId)}/assignments/${enc(id)}?revision=${revision}`, adminEmail, { method: 'DELETE' });

/** Ends an assignment whose timetable periods still use it (reassign or leave without a teacher). */
export const endTeachingClassWithPeriods = (adminEmail: string, id: string, body: { action: 'reassign' | 'unassign'; toTeacherId?: string; revision: number; acknowledgeWarnings?: boolean }) =>
  call<{ ok: true; periodsChanged: number; published: number }>(TIMETABLE_RESOURCES_SERVER_URL, `/timetable/manage/assignments/${enc(id)}/end`, adminEmail, { method: 'POST', body });

export const setHomeClassTeacher = (adminEmail: string, grade: string, section: string, teacherEmail: string | null, expectedTeacherEmail: string | null) =>
  call<{ ok: true }>(SA, `/school-admin/grades/${enc(grade)}/sections/${enc(section)}/class-teacher`, adminEmail, { method: 'PATCH', body: { teacherEmail, expectedTeacherEmail } });

export const fetchClassesWithTeachers = (adminEmail: string) =>
  call<{ classes: { grade: string; section: string; studentCount: number; classTeacherEmail: string | null; classTeacherName: string | null }[] }>(SA, '/school-admin/classes', adminEmail);

export const saveProfileSubjects = (adminEmail: string, teacherId: string, teaches: { curriculum: string; grade: string; subjects: string[] }[]) =>
  call<{ ok: true }>(SA, `/school-admin/teachers/${enc(teacherId)}/profile-subjects`, adminEmail, { method: 'PUT', body: { teaches } });
