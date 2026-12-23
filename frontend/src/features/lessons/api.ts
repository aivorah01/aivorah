// Calls the lesson engines with the signed-in person's token. The server picks
// the lesson and marks the practice; the pages only show it.
import { CONTENT_SERVER_URL, ENGINES_SERVER_URL, TEACHING_SERVER_URL } from '../../config/learningServerUrls';
import { callEngine } from '../assessment/api';
import type { ContentOverview, EngineList, LessonDone, LessonHistory, LessonKpis, LessonPath, LessonSession, NewChapter, Practice, PracticeReply, Review } from './types';

const id = encodeURIComponent;

export const lessonsApi = {
  path: () => callEngine<LessonPath>(TEACHING_SERVER_URL, 'GET', '/path'),
  start: (conceptId: string, key: string) => callEngine<LessonSession>(TEACHING_SERVER_URL, 'POST', '/sessions', { conceptId }, key),
  open: (sessionId: string) => callEngine<LessonSession>(TEACHING_SERVER_URL, 'GET', `/sessions/${id(sessionId)}`),
  hint: (sessionId: string, practiceId: string) => callEngine<Practice>(TEACHING_SERVER_URL, 'POST', `/sessions/${id(sessionId)}/hints`, { practiceId }),
  answer: (sessionId: string, practiceId: string, answer: string, key: string) =>
    callEngine<PracticeReply>(TEACHING_SERVER_URL, 'POST', `/sessions/${id(sessionId)}/answers`, { practiceId, answer }, key),
  complete: (sessionId: string) => callEngine<LessonDone>(TEACHING_SERVER_URL, 'POST', `/sessions/${id(sessionId)}/complete`, {}),
  history: (learnerId: string, asParent = false) => callEngine<LessonHistory>(TEACHING_SERVER_URL, 'GET', `/learners/${id(learnerId)}${asParent ? '?as=parent' : ''}`),
};

export const lessonsAdminApi = {
  overview: () => callEngine<ContentOverview>(CONTENT_SERVER_URL, 'GET', '/admin/overview'),
  reviewLessons: (lessons: { id: string; version: number }[], status: Exclude<Review, 'in_review'>) => callEngine<{ changed: number }>(CONTENT_SERVER_URL, 'POST', '/admin/lessons/review', { lessons, status }),
  reviewSkills: (status: 'approved' | 'in_review') => callEngine<{ version: string }>(CONTENT_SERVER_URL, 'POST', '/admin/releases/review', { status }),
  addChapter: (chapter: NewChapter) => callEngine<{ id: string }>(CONTENT_SERVER_URL, 'POST', '/admin/chapters', chapter),
  reviewChapter: (chapterId: string, status: 'approved' | 'rejected') => callEngine<{ id: string }>(CONTENT_SERVER_URL, 'POST', `/admin/chapters/${id(chapterId)}/review`, { status }),
  engines: () => callEngine<EngineList>(ENGINES_SERVER_URL, 'GET', '/admin/engines'),
  addEngine: (engineId: string, baseUrl: string) => callEngine<{ id: string }>(ENGINES_SERVER_URL, 'POST', '/admin/engines', { engineId, baseUrl }),
  switchEngine: (engineRowId: string, to: 'activate' | 'disable') => callEngine<{ id: string }>(ENGINES_SERVER_URL, 'POST', `/admin/engines/${id(engineRowId)}/${to}`, {}),
  resendEvents: () => callEngine<{ tried: number; delivered: number }>(ENGINES_SERVER_URL, 'POST', '/admin/events/retry', {}),
  kpis: (days: number) => callEngine<{ kpis: LessonKpis }>(TEACHING_SERVER_URL, 'GET', `/admin/kpis?days=${days}`).then((d) => d.kpis),
};
