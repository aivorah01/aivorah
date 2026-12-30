import ATTENDANCE_SERVER_URL from '../config/attendanceServerUrl';
import { authHeader } from './authHeader';

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';
export type AttendanceClass = { grade: string; section: string; label?: string; code?: string; studentCount?: number };
export type RosterStudent = { id: string; name: string; email?: string; identifier?: string | null; photoUrl?: string | null; status: AttendanceStatus | null; note?: string };
export type AttendanceState = 'unmarked' | 'draft' | 'recorded' | 'submitted';
export type AttendanceDay = { date: string; students: RosterStudent[]; version: number; state: AttendanceState; updatedAt: string | null; canCorrect: boolean; noSectionCount?: number };
export type AttendanceCounts = { present: number; absent: number; late: number; excused: number };
export type AttendanceRecord = { date: string; studentId: string; name: string; identifier: string | null; status: AttendanceStatus };
export type AttendanceRange = {
  canCorrect?: boolean;
  days: { date: string; state: AttendanceState; updatedAt: string; draftCounts: Partial<AttendanceCounts> & { unmarked?: number } | null }[];
  records: AttendanceRecord[];
  students?: { id: string; name: string; identifier: string | null }[];
};
export type AttendanceSummary = {
  summary: { present: number; absent: number; late: number; excused?: number; total: number; ratePct: number | null };
  history: { date: string; status: AttendanceStatus }[];
};

// JSON request to the Attendance service, signed in as the current user.
async function attRequest<T>(path: string, init: { method?: string; body?: unknown } = {}, fallbackError = 'Request failed'): Promise<T> {
  const headers: Record<string, string> = { ...(await authHeader()) };
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${ATTENDANCE_SERVER_URL}${path}`, {
    method: init.method || 'GET',
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || fallbackError);
  return data as T;
}

export async function fetchMyAttendanceClasses(forWorkspace = false): Promise<AttendanceClass[]> {
  const path = forWorkspace ? '/classes/mine?purpose=attendance' : '/classes/mine';
  const data = await attRequest<{ classes?: AttendanceClass[] }>(path, {}, 'Could not load your classes');
  return data.classes || [];
}

export async function fetchClassAttendance(grade: string, section: string, date: string): Promise<RosterStudent[]> {
  return (await fetchAttendanceDay(grade, section, date)).students;
}

export async function fetchAttendanceDay(grade: string, section: string, date: string): Promise<AttendanceDay> {
  const q = new URLSearchParams({ grade, section, date }).toString();
  const data = await attRequest<Partial<AttendanceDay>>(`/attendance/class?${q}`, {}, 'Could not load attendance');
  if (!Array.isArray(data?.students) || (data.date !== undefined && data.date !== date)
    || data.students.some(student => !student?.id || typeof student.name !== 'string'
      || (student.status !== null && !['present', 'absent', 'late', 'excused'].includes(student.status)))) {
    throw new Error('The attendance service returned an invalid roster. Try again.');
  }
  return { date, students: data.students, version: data.version ?? 0, state: data.state ?? (data.students.some(s => s.status) ? 'recorded' : 'unmarked'), updatedAt: data.updatedAt ?? null, canCorrect: data.canCorrect ?? false, noSectionCount: data.noSectionCount ?? 0 };
}

export function saveClassAttendance(body: { grade: string; section: string; date: string; records: Record<string, AttendanceStatus> }) {
  return attRequest<{ success: boolean; date: string }>('/attendance/save', { method: 'POST', body }, 'Could not save attendance');
}

export type AttendanceSaveMode = 'draft' | 'submit' | 'correct';

export async function writeAttendanceDay(body: {
  grade: string; section: string; date: string; mode: AttendanceSaveMode; version: number;
  entries: { studentId: string; status: AttendanceStatus | null; note: string }[];
}) {
  const saved = await attRequest<{ success: boolean; version: number; finalized: boolean; updatedAt: string; canCorrect?: boolean }>('/attendance/save', { method: 'POST', body }, 'Could not save attendance');
  if (saved?.success !== true || !Number.isInteger(saved.version) || saved.version <= body.version
    || saved.finalized !== (body.mode !== 'draft') || typeof saved.updatedAt !== 'string' || !Number.isFinite(Date.parse(saved.updatedAt))) {
    throw new Error('The attendance service did not confirm the save. Reload attendance to check the record.');
  }
  return saved;
}

export function fetchAttendanceRange(grade: string, section: string, from: string, to: string) {
  const q = new URLSearchParams({ grade, section, from, to });
  return attRequest<AttendanceRange>(`/attendance/range?${q}`, {}, 'Could not load attendance records');
}

export function fetchStudentAttendanceSummary(studentId: string) {
  return attRequest<AttendanceSummary>(`/attendance/student/${encodeURIComponent(studentId)}/summary`, {}, 'Could not load attendance');
}
