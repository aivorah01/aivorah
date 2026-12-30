// Calls aivorah-learning-paths-service /chapter-exercises with the signed-in student's Firebase token.
import LEARNING_PATHS_SERVER_URL from '../../../../config/learningPathsServerUrl';
import { authHeader } from '../../../../services/authHeader';
import type { ChapterExercises, Verdict } from './types';

export class ExercisesApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const BASE = `${LEARNING_PATHS_SERVER_URL}/chapter-exercises`;
const NETWORK_MESSAGE = "Couldn't reach Aivorah. Check your connection and try again.";

async function call<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ExercisesApiError(NETWORK_MESSAGE, 0, 'network');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ExercisesApiError(data?.error || 'Something went wrong. Please try again.', res.status, data?.code);
  return data as T;
}

export const exercisesApi = {
  load: (pdfFile: string) => call<ChapterExercises>(`/${encodeURIComponent(pdfFile)}`),
  check: (pdfFile: string, questionKey: string, answer: string) =>
    call<{ verdict: Verdict; feedback: string; saved?: boolean }>(`/${encodeURIComponent(pdfFile)}/check`, { questionKey, answer }),
};

// Same key the server uses: section index + printed question number (+ part label), e.g. "0:5(a)".
export const questionKey = (sectionIndex: number, number: string, part?: string) =>
  `${sectionIndex}:${number}${part ? part.replace(/\s+/g, '') : ''}`;
