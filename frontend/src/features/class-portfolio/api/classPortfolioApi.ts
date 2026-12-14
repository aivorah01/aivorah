import SCHOOL_ADMIN_SERVER_URL from '../../../config/schoolAdminServerUrl';
import { authHeader } from '../../../services/authHeader';

async function portfolioRequest(url: string, init?: RequestInit): Promise<Response> {
  return fetch(url, { ...init, headers: { ...init?.headers, ...(await authHeader()) } });
}

export type PortfolioVisibility = 'class' | 'school' | 'private' | 'parents' | 'targeted';
export type PortfolioKind = 'activity' | 'announcement' | 'project' | 'skill' | 'achievement' | 'general';
export interface PortfolioReference { id: string; caption: string; createdAt: string }
export const visibilityLabels: Record<PortfolioVisibility, string> = {
  class: 'All students and parents', parents: 'Only parents', targeted: 'Selected students and parents',
  school: 'School staff', private: 'Private',
};
export interface UploadedPortfolioMedia {
  url: string;
  type: string;
  name: string;
  size: number;
  storageKey: string;
  format: string;
  signature: string;
}
export interface ClassWorkspace {
  /** Your role in this class: Home Class teacher, or the subjects you teach here. */
  role?: { homeClass: boolean; subjects: string[] };
  students: { id: string; name: string; curriculum: string | null }[];
  academicYear: string | null;
  assignmentCount: number;
  completedAssignments: number;
  learningOutcomes: string[];
  skills: string[];
  upcoming: { id: string; title: string; date: string; time?: string; type: 'assignment' | 'event' }[];
}

export async function fetchClassWorkspace(grade: string, section: string): Promise<ClassWorkspace> {
  const query = new URLSearchParams({ grade, section });
  const res = await portfolioRequest(`${SCHOOL_ADMIN_SERVER_URL}/class-portfolio/workspace?${query}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not load class activity.');
  return data;
}

export interface PortfolioAttachment {
  id?: string;
  url: string;
  type: 'image' | 'video' | 'audio' | 'file';
  name: string | null;
  size: number | null;
}

export interface PortfolioTag {
  studentId: string;
  studentName: string | null;
}

export interface PortfolioPost {
  id: string;
  grade: string;
  section: string;
  caption: string;
  title?: string;
  pinned?: boolean;
  audienceStudentIds?: string[];
  reference?: PortfolioReference | null;
  status: 'draft' | 'published' | 'archived';
  createdBy: string;
  createdByName: string | null;
  createdAt: string;
  attachments: PortfolioAttachment[];
  tags: PortfolioTag[];
  likeCount: number;
  isLiked: boolean;
  commentCount: number;
  folderId?: string | null;
  folderName?: string | null;
  folderColor?: string | null;
  visibility?: PortfolioVisibility;
  kind?: PortfolioKind;
  learningOutcomes?: string[];
}

export interface PortfolioComment {
  id: string;
  body: string;
  createdAt: string;
  userId: string;
  userName: string | null;
  replyTo?: string | null;
  reference?: PortfolioReference | null;
}

export async function fetchPosts(grade: string, section: string, userEmail: string): Promise<PortfolioPost[]> {
  const res = await portfolioRequest(
    `${SCHOOL_ADMIN_SERVER_URL}/class-portfolio/posts?grade=${encodeURIComponent(grade)}&section=${encodeURIComponent(section || '')}&userEmail=${encodeURIComponent(userEmail)}`
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return Array.isArray(data?.posts) ? data.posts : [];
}

export interface PostDraft {
  teacherEmail: string;
  grade: string;
  section: string;
  caption: string;
  title?: string;
  audienceStudentIds?: string[];
  referencedPostId?: string | null;
  status?: 'draft' | 'published';
  attachments?: (UploadedPortfolioMedia | PortfolioAttachment)[];
  studentIds?: string[];
  folderId?: string | null;
  visibility?: PortfolioVisibility;
  kind?: PortfolioKind;
  learningOutcomes?: string[];
}

export async function createPost(draft: PostDraft, draftId?: string): Promise<PortfolioPost> {
  const path = draftId ? `/${encodeURIComponent(draftId)}` : '';
  const res = await portfolioRequest(`${SCHOOL_ADMIN_SERVER_URL}/class-portfolio/posts${path}`, {
    method: draftId ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(draft),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

export async function publishPost(postId: string, teacherEmail: string): Promise<{ ok: boolean }> {
  const res = await portfolioRequest(`${SCHOOL_ADMIN_SERVER_URL}/class-portfolio/posts/${postId}/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ teacherEmail }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}
export async function deletePost(postId: string, teacherEmail: string): Promise<{ ok: boolean }> {
  const res = await portfolioRequest(`${SCHOOL_ADMIN_SERVER_URL}/class-portfolio/posts/${postId}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ teacherEmail }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}
export async function toggleLike(postId: string, userEmail: string): Promise<{ liked: boolean }> {
  const res = await portfolioRequest(`${SCHOOL_ADMIN_SERVER_URL}/class-portfolio/posts/${postId}/like`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userEmail }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

export async function fetchComments(postId: string): Promise<PortfolioComment[]> {
  const res = await portfolioRequest(`${SCHOOL_ADMIN_SERVER_URL}/class-portfolio/posts/${postId}/comments`);
  const data = await res.json().catch(() => ([]));
  if (!res.ok) throw new Error((data as any)?.error || `Request failed (${res.status})`);
  return Array.isArray(data) ? data : [];
}

export async function addComment(postId: string, userEmail: string, body: string, options?: { replyTo?: string; referencedPostId?: string }): Promise<PortfolioComment> {
  const res = await portfolioRequest(`${SCHOOL_ADMIN_SERVER_URL}/class-portfolio/posts/${postId}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userEmail, body, ...options }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

export async function uploadAttachment(file: File | { uri: string; name: string; type: string }, grade: string, section: string, onProgress?: (percent: number) => void): Promise<UploadedPortfolioMedia> {
  const form = new FormData();
  form.append('file', file as Blob);
  const query = new URLSearchParams({ grade, section });
  const url = `${SCHOOL_ADMIN_SERVER_URL}/class-portfolio/upload?${query}`;
  if (onProgress) {
    const headers = await authHeader();
    return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open('POST', url);
      request.responseType = 'json';
      for (const [name, value] of Object.entries(headers)) if (value) request.setRequestHeader(name, value);
      request.upload.onprogress = ({ loaded, total, lengthComputable }) => {
        if (lengthComputable && total > 0) onProgress(Math.round(loaded / total * 100));
      };
      request.onerror = () => reject(new Error('Upload connection failed.'));
      request.onload = () => request.status >= 200 && request.status < 300
        ? resolve(request.response) : reject(new Error(request.response?.error || 'Upload failed.'));
      request.send(form);
    });
  }
  const res = await portfolioRequest(url, { method: 'POST', body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Upload failed');
  return data;
}

export async function fetchPost(id: string): Promise<PortfolioPost> {
  const res = await portfolioRequest(`${SCHOOL_ADMIN_SERVER_URL}/class-portfolio/posts/${encodeURIComponent(id)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not open the referenced post.');
  return data;
}

export async function updatePostOptions(id: string, changes: { pinned?: boolean; studentIds?: string[] }): Promise<void> {
  const res = await portfolioRequest(`${SCHOOL_ADMIN_SERVER_URL}/class-portfolio/posts/${encodeURIComponent(id)}/options`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not update the post.');
}

export interface PortfolioFolder {
  id: string;
  name: string;
  color: string;
  createdBy: string;
  createdAt: string;
}

export async function fetchFolders(grade: string, section: string, userEmail: string): Promise<PortfolioFolder[]> {
  const res = await portfolioRequest(
    `${SCHOOL_ADMIN_SERVER_URL}/class-portfolio/folders?grade=${encodeURIComponent(grade)}&section=${encodeURIComponent(section || '')}&userEmail=${encodeURIComponent(userEmail)}`
  );
  const data = await res.json().catch(() => ([]));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return Array.isArray(data) ? data : [];
}

export async function createFolder(teacherEmail: string, grade: string, section: string, name: string, color?: string): Promise<PortfolioFolder> {
  const res = await portfolioRequest(`${SCHOOL_ADMIN_SERVER_URL}/class-portfolio/folders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ teacherEmail, grade, section, name, color }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

export async function renameFolder(folderId: string, teacherEmail: string, name: string): Promise<PortfolioFolder> {
  const res = await portfolioRequest(`${SCHOOL_ADMIN_SERVER_URL}/class-portfolio/folders/${folderId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ teacherEmail, name }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

export async function deleteFolder(folderId: string, teacherEmail: string): Promise<{ ok: boolean }> {
  const res = await portfolioRequest(`${SCHOOL_ADMIN_SERVER_URL}/class-portfolio/folders/${folderId}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ teacherEmail }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}
