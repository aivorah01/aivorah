import { useCallback, useEffect, useState } from 'react';
import { exercisesApi, ExercisesApiError } from '../api';
import type { ChapterExercises, SavedAnswer } from '../types';

export type CheckState = { checking: boolean; error: string | null };

// Loads a chapter's textbook exercises with the student's saved answers, and checks one answer at a time.
export function useChapterExercises(pdfFile: string) {
  const [data, setData] = useState<ChapterExercises | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; notReady: boolean } | null>(null);
  const [answers, setAnswers] = useState<Record<string, SavedAnswer>>({});
  const [checks, setChecks] = useState<Record<string, CheckState>>({});
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // data fetching effect — reset loading/error state before the async fetch below
    setLoading(true);
    setError(null);
    exercisesApi.load(pdfFile).then((d) => {
      if (cancelled) return;
      setData(d);
      setAnswers(d.answers || {});
      setLoading(false);
    }).catch((e: unknown) => {
      if (cancelled) return;
      const err = e as ExercisesApiError;
      setError({ message: err?.message || 'Could not load the exercises.', notReady: err?.code === 'not_ready' });
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [pdfFile, reload]);

  const check = useCallback(async (key: string, answer: string) => {
    const text = answer.trim();
    if (!text) return;
    setChecks((c) => ({ ...c, [key]: { checking: true, error: null } }));
    try {
      const r = await exercisesApi.check(pdfFile, key, text);
      setAnswers((a) => ({ ...a, [key]: { answer: text, verdict: r.verdict, feedback: r.feedback } }));
      setChecks((c) => ({ ...c, [key]: { checking: false, error: r.saved === false ? 'Your answer was checked but could not be saved. Please press Check again.' : null } }));
    } catch (e: unknown) {
      setChecks((c) => ({ ...c, [key]: { checking: false, error: (e as Error)?.message || 'Could not check your answer.' } }));
    }
  }, [pdfFile]);

  return { data, loading, error, answers, checks, check, retry: () => setReload((n) => n + 1) };
}
