/**
 * Client for timetable management (/timetable/manage, School Admin) and the
 * portal views (/timetable/view). Every error is an ApiError with the HTTP
 * status and the server's body, so screens can tell a conflict (409), blocking
 * problems (422) or a network failure (status 0) apart and offer the right fix.
 */
import { Platform } from 'react-native';
import TIMETABLE_RESOURCES_SERVER_URL from '../../config/timetableResourcesServerUrl';
import { authHeader } from '../../services/authHeader';
import type {
  ClassList, LinkedChild, ManageOptions, Overview, PeriodScope, PeriodSettingsData, PortalClassView, PortalTeacherView,
  SettingsImpact, Target, TargetState, TeacherList, UploadResult, Validation, Version, VersionSummary,
} from './types';

export class ApiError extends Error {
  status: number;
  body: any;
  constructor(message: string, status: number, body: any = {}) {
    super(message);
    this.status = status;
    this.body = body || {};
  }
  get network() { return this.status === 0; }
}

export const NETWORK_MESSAGE = 'Could not reach the timetable service. Check your internet connection and try again.';

async function send<T>(path: string, init: { method?: string; body?: unknown; form?: FormData; raw?: boolean } = {}, fallback = 'Something went wrong'): Promise<T> {
  let headers: Record<string, string>;
  try {
    headers = { ...(await authHeader()) };
  } catch {
    throw new ApiError('Your sign-in has expired. Please sign in again.', 401);
  }
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(`${TIMETABLE_RESOURCES_SERVER_URL}${path}`, {
      method: init.method || 'GET',
      headers,
      body: init.form || (init.body !== undefined ? JSON.stringify(init.body) : undefined),
    });
  } catch {
    // "Failed to fetch": offline, the service asleep/redeploying, or blocked.
    throw new ApiError(NETWORK_MESSAGE, 0);
  }
  if (init.raw && res.ok) return res as unknown as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = data?.error || (res.status >= 500 ? 'The timetable service had a problem. Please try again.' : fallback);
    throw new ApiError(msg, res.status, data);
  }
  return (data ?? {}) as T;
}

const qs = (o: Record<string, string | number | undefined | null>) =>
  new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)])).toString();
export const targetQuery = (t: Target) => (t.kind === 'class'
  ? { kind: 'class', grade: t.grade, section: t.section || '' }
  : { kind: 'teacher', teacherId: t.teacherId });

// ---------------------------------------------------------------- manage
export const fetchOverview = () => send<Overview>('/timetable/manage/overview', {}, 'Could not load the timetable overview');
export interface AssignmentsOverviewClass {
  grade: string; section: string; label: string; programme: string | null; students: number;
  homeClassTeacher: { id: string | null; name: string } | null; published: boolean; periodsPerWeek: number; subjects: string[];
  assignments: { id: string; teacherId: string; teacherName: string; subject: string; periodsPerWeek: number }[];
  teachers: number; lessonsWithoutTeacher: number; lessonsNotAssigned: number;
}
export const fetchAssignmentsOverview = () => send<{ classes: AssignmentsOverviewClass[] }>('/timetable/manage/assignments', {}, 'Could not load teaching assignments');
export const fetchOptions = () => send<ManageOptions>('/timetable/manage/options', {}, 'Could not load teachers and classes');
export const fetchTeachers = (p: { search?: string; status?: string; page?: number; pageSize?: number }) =>
  send<TeacherList>(`/timetable/manage/teachers?${qs(p)}`, {}, 'Could not load teachers');
export const fetchClasses = () => send<ClassList>('/timetable/manage/classes', {}, 'Could not load classes');

export const fetchPeriodSettings = () => send<PeriodSettingsData>('/timetable/manage/period-settings', {}, 'Could not load Period Settings');
export const savePeriodSettings = (body: { scope: string; workingDays: string[]; periods: unknown[]; revision?: number; confirm?: boolean }) =>
  send<PeriodScope & { ok: true; impact: SettingsImpact[] }>('/timetable/manage/period-settings', { method: 'PUT', body }, 'Could not save Period Settings');
export const deletePeriodScope = (scope: string) =>
  send<{ ok: true }>(`/timetable/manage/period-settings/${encodeURIComponent(scope)}`, { method: 'DELETE' }, 'Could not delete');

export const fetchTarget = (t: Target) => send<TargetState>(`/timetable/manage/timetable?${qs(targetQuery(t))}`, {}, 'Could not load the timetable');
export const startDraft = (t: Target, from: 'live' | 'empty' | 'version' = 'live', versionId?: string) =>
  send<{ draft: Version; existing: boolean }>('/timetable/manage/drafts', { method: 'POST', body: { ...targetQuery(t), from, versionId } }, 'Could not start a draft');
export const saveDraft = (id: string, body: { revision: number; entries?: unknown[]; title?: string; effectiveFrom?: string | null; applySchedule?: boolean }) =>
  send<{ draft: Version; dropped: { day: string; periodCode: string; subject: string }[] }>(`/timetable/manage/drafts/${id}`, { method: 'PUT', body }, 'Could not save the draft');
export const discardDraft = (id: string, revision: number) =>
  send<{ ok: true }>(`/timetable/manage/drafts/${id}?revision=${revision}`, { method: 'DELETE' }, 'Could not discard the draft');
export const validateDrafts = (draftIds: string[]) =>
  send<{ validation: Validation }>('/timetable/manage/validate', { method: 'POST', body: { draftIds } }, 'Could not run the checks');
export const reconcileDraft = (id: string) =>
  send<{ updated: { draft: Version; changes: string[] }[]; skipped: string[] }>(`/timetable/manage/drafts/${id}/reconcile`, { method: 'POST' }, 'Could not reconcile');
export const publishDrafts = (drafts: { id: string; revision: number }[], acknowledgeWarnings: boolean) =>
  send<{ published: VersionSummary[]; validation: Validation }>('/timetable/manage/publish', { method: 'POST', body: { drafts, acknowledgeWarnings } }, 'Could not publish');
export const fetchVersions = (t: Target) =>
  send<{ label: string; versions: VersionSummary[] }>(`/timetable/manage/versions?${qs(targetQuery(t))}`, {}, 'Could not load the version history');
export const fetchVersion = (id: string) => send<{ version: Version }>(`/timetable/manage/versions/${id}`, {}, 'Could not load the version');
export const restoreVersion = (id: string) => send<{ draft: Version }>(`/timetable/manage/versions/${id}/restore`, { method: 'POST' }, 'Could not restore');

export function uploadTimetable(t: Target, file: Blob, fileName: string, replaceDraft: boolean) {
  const form = new FormData();
  Object.entries(targetQuery(t)).forEach(([k, v]) => form.append(k, String(v)));
  form.append('replaceDraft', replaceDraft ? 'true' : 'false');
  form.append('file', file, fileName);
  return send<UploadResult>('/timetable/manage/upload', { method: 'POST', form }, 'Could not read the file');
}

/** Downloads a template (web). Returns the file name. */
export async function downloadTemplate(t: Target, format: 'xlsx' | 'csv', blank = false): Promise<string> {
  if (Platform.OS !== 'web') throw new ApiError('Templates download from the web app. Open Aivorah in a browser to download.', 400);
  const res = await send<Response>(`/timetable/manage/template?${qs({ ...targetQuery(t), format, blank: blank ? '1' : undefined })}`, { raw: true }, 'Could not download the template');
  const blob = await res.blob();
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || `timetable_template.${format}`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return name;
}

// ---------------------------------------------------------------- portals
export const fetchClassView = (p: { grade?: string; section?: string; childId?: string; as?: 'parent' } = {}) =>
  send<PortalClassView>(`/timetable/view/class?${qs(p)}`, {}, 'Could not load the timetable');
export const fetchMyTeacherView = () => send<PortalTeacherView>('/timetable/view/mine', {}, 'Could not load your timetable');
export const fetchChildren = async () => (await send<{ children: LinkedChild[] }>('/timetable/view/children?as=parent', {}, 'Could not load your children')).children;
