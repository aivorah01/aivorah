// Calls the Assessment Engine with the signed-in person's Firebase token.
// Nothing is marked or scored here: the server decides, the pages only show it.
import ASSESSMENT_SERVER_URL from '../../config/assessmentServerUrl';
import { authHeader } from '../../services/authHeader';
import type {
  Bank, Benchmark, CheckResponse, CheckResult, CheckSession, ConceptStatus, InvalidAnswer, Kpis, LearnerDetail, LearnerList, Library, Review, ReviewScore, ReviewStatus,
} from './types';

export class AssessmentError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const NETWORK_MESSAGE = "Couldn't reach Aivorah. Check your connection and try again.";
const GENERAL_MESSAGE = 'Something went wrong. Please try again.';

/** One signed-in call to an engine. The lesson engines use it too. */
export async function callEngine<T>(server: string, method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown, key?: string): Promise<T> {
  const auth = await authHeader();
  let res: Response;
  try {
    res = await fetch(`${server}/v1${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...auth, ...(key ? { 'Idempotency-Key': key } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new AssessmentError(NETWORK_MESSAGE, 0, 'network');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const e = data?.error;
    throw new AssessmentError((typeof e === 'string' ? e : e?.message) || GENERAL_MESSAGE, res.status, data?.code || e?.code);
  }
  return data as T;
}

const call = <T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown, key?: string) => callEngine<T>(ASSESSMENT_SERVER_URL, method, path, body, key);

/** Sent again unchanged when a tap is retried, so an answer is never counted twice. */
export const newKey = () => `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

const id = encodeURIComponent;

export const skillCheckApi = {
  concepts: () => call<{ concepts: ConceptStatus[] }>('GET', '/concepts').then((d) => d.concepts),
  start: (conceptId: string, key: string) => call<CheckSession>('POST', '/sessions', { conceptId }, key),
  hint: (sessionId: string, itemId: string) => call<{ itemId: string; hints: string[]; hintCount: number }>('POST', `/sessions/${id(sessionId)}/hints`, { itemId }),
  answer: (sessionId: string, itemId: string, answer: string, key: string) =>
    call<CheckResponse | InvalidAnswer>('POST', `/sessions/${id(sessionId)}/responses`, { itemId, answer }, key),
  skip: (sessionId: string, itemId: string, key: string) =>
    call<CheckResponse | InvalidAnswer>('POST', `/sessions/${id(sessionId)}/responses`, { itemId, skip: true }, key),
  tellMore: (sessionId: string, itemId: string, answer: string) =>
    call<CheckResponse | InvalidAnswer>('POST', `/sessions/${id(sessionId)}/follow-up`, { itemId, answer }),
  complete: (sessionId: string) => call<CheckResult>('POST', `/sessions/${id(sessionId)}/complete`, {}),
};

export const skillResultsApi = {
  // asParent: a teacher in their Parent profile sees their own children, not their class.
  learners: (asParent = false) => call<LearnerList>('GET', `/learners${asParent ? '?as=parent' : ''}`),
  learner: (learnerId: string, asParent = false) => call<LearnerDetail>('GET', `/learners/${id(learnerId)}${asParent ? '?as=parent' : ''}`),
  reviews: () => call<{ reviews: Review[] }>('GET', '/reviews').then((d) => d.reviews),
  saveReview: (reviewId: string, score: ReviewScore, misconceptionConfirmed: boolean | null) =>
    call<{ id: string; saved: boolean }>('POST', `/reviews/${id(reviewId)}`, { score, misconceptionConfirmed }),
};

export const assessmentAdminApi = {
  bank: () => call<Bank>('GET', '/admin/items'),
  review: (items: { itemId: string; version: number }[], status: Exclude<ReviewStatus, 'in_review'>) =>
    call<{ changed: number }>('POST', '/admin/items/review', { items, status }),
  library: () => call<Library>('GET', '/admin/library'),
  benchmark: () => call<Benchmark>('GET', '/admin/benchmark'),
  kpis: (days: number) => call<{ days: number; kpis: Kpis }>('GET', `/admin/kpis?days=${days}`).then((d) => d.kpis),
};
