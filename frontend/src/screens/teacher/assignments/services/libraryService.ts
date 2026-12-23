// The teacher's private assignment library (aivorah-assignments-service
// /assignments/library). Signed-in requests: the server takes the teacher
// from the Firebase token, so only their own items ever come back.
import ASSIGNMENTS_SERVER_URL from '../../../../config/assignmentsServerUrl';
import { authHeader } from '../../../../services/authHeader';
import { postCreateAssignment, PostCreateAssignmentResult } from './assignmentsService';

export interface LibraryItem {
  id: string;
  title: string;
  type: string | null;
  subject: string | null;
  chapter: string | null;
  grade: string | null;
  curriculum: string | null;
  times_assigned: number;
  created_at: string;
  last_assigned_at: string;
  description?: string | null;
  content?: Record<string, any>;
}

async function request<T>(path: string, init: { method?: string; body?: object } = {}, fallback = 'Request failed'): Promise<T> {
  const res = await fetch(`${ASSIGNMENTS_SERVER_URL}/assignments/library${path}`, {
    method: init.method || 'GET',
    headers: { ...(await authHeader()), ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || fallback);
  return data as T;
}

export async function fetchMyLibrary(): Promise<LibraryItem[]> {
  const data = await request<{ items: LibraryItem[] }>('', {}, 'Could not load your library');
  return Array.isArray(data.items) ? data.items : [];
}

export async function fetchLibraryItem(id: string): Promise<LibraryItem> {
  const data = await request<{ item: LibraryItem }>(`/${encodeURIComponent(id)}`, {}, 'Could not open this library item');
  return data.item;
}

// The interactive quiz as the student sees it. undefined when there is none, or it can't be rendered.
export async function fetchQuizPreviewHtml(quiz: any): Promise<string | undefined> {
  if (!Array.isArray(quiz?.tasks) || !quiz.tasks.length) return undefined;
  try {
    const res = await fetch(`${ASSIGNMENTS_SERVER_URL}/quiz/render-preview`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ quiz }),
    });
    return res.ok ? await res.text() : undefined;
  } catch { return undefined; }
}

export async function removeLibraryItem(id: string): Promise<void> {
  await request(`/${encodeURIComponent(id)}`, { method: 'DELETE' }, 'Could not remove this library item');
}

export async function saveLibraryTemplate(content?: object, sourceAssignmentId?: string): Promise<string> {
  const result = await request<{ id: string }>('', { method: 'POST', body: { content, sourceAssignmentId } }, 'Could not save the template');
  return result.id;
}

export async function editLibraryTemplate(id: string, title: string, note: string): Promise<LibraryItem> {
  const data = await request<{ item: LibraryItem }>(`/${encodeURIComponent(id)}`, { method: 'PATCH', body: { title, note } }, 'Could not update the template');
  return data.item;
}

// Assign a library item again: its saved content, a new due date, and the
// whole class (studentId null) or one student.
export async function assignFromLibrary(item: LibraryItem, opts: { dueDate: string; studentId: string | null; teacherEmail: string }): Promise<PostCreateAssignmentResult> {
  let full: LibraryItem;
  try {
    full = item.content ? item : await fetchLibraryItem(item.id);
  } catch (e: any) {
    return { ok: false, error: e?.message || 'Could not open this library item' };
  }
  return postCreateAssignment({
    ...(full.content || {}),
    dueDate: opts.dueDate,
    studentId: opts.studentId,
    createdById: opts.teacherEmail,
    createdByRole: 'teacher',
    libraryItemId: item.id,
  });
}
