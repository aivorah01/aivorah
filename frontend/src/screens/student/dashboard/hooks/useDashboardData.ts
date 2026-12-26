import { useState, useEffect, useCallback } from 'react';
import { subjectsCacheKey, getMemorySubjectChapters } from '../../../../utils/curriculumPrefetch';
import {
  fetchUpcomingDeadlines,
  fetchPerformance,
  fetchLearningPathSubjects,
  fetchSubjectSyllabus,
  fetchWeeklyActivity,
} from '../services/dashboardService';
import type { SubjectSyllabusData, WeeklyDay } from '../../utils/learningPathProgress';
import type { PerfData, SubjectChapters, UpcomingDeadline } from '../types';

interface ChildOverride {
  curriculum: string;
  grade: string;
}

interface UseDashboardDataParams {
  childOverride?: ChildOverride;
  studentGrade: string;
  // Curriculum exactly as the Learning Paths screen sends it ('CBSE' for
  // CBSE/NCERT, otherwise the profile value) — subjects and per-subject
  // syllabi below are fetched with it so both screens read the same data.
  learningPathCurriculum: string;
  studentId?: string;
  userEmail?: string;
  navigation: { addListener: (event: string, cb: () => void) => () => void };
}

// Consolidates the 4 data-fetching effects that used to live directly inside
// DashboardScreen — curriculum (cache-first), subject/chapter names, upcoming
// deadlines, and per-topic quiz performance. Behavior is unchanged from the
// pre-refactor version: same cache keys, same fallback-on-error behavior,
// same "refetch on screen focus" for performance data.
export function useDashboardData({
  childOverride,
  studentGrade,
  learningPathCurriculum,
  studentId,
  userEmail,
  navigation,
}: UseDashboardDataParams) {
  const noContentGrade = ['Nursery', 'LKG', 'UKG'].includes(studentGrade);
  const prefetchedSubjects = getMemorySubjectChapters(subjectsCacheKey(learningPathCurriculum, studentGrade));

  const [loading, setLoading] = useState(!prefetchedSubjects);
  const [upcomingDeadlines, setUpcomingDeadlines] = useState<UpcomingDeadline[]>([]);
  const [perfData, setPerfData] = useState<PerfData>({ topics: {}, avgScore: null });
  const [subjectChapters, setSubjectChapters] = useState<SubjectChapters[]>(prefetchedSubjects ?? []);
  const [syllabi, setSyllabi] = useState<Record<string, SubjectSyllabusData>>({});
  const [weeklyDays, setWeeklyDays] = useState<WeeklyDay[]>([]);

  // ── Real chapter counts + names across all subjects for this grade ──
  useEffect(() => {
    if (noContentGrade) {
      // reset for a grade with no content — not derivable inline since the effect
      // also owns the async fetch path below for other grades
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSubjectChapters([]);
      setLoading(false);
      return;
    }
    // Same endpoint + curriculum value as the Learning Paths screen
    // (useSubjects.ts) — previously non-CBSE curricula read the monolith's
    // /curriculum/subjects here instead, so the two screens could disagree.
    let cancelled = false;
    fetchLearningPathSubjects(learningPathCurriculum, studentGrade)
      .then(d => {
        if (cancelled || !Array.isArray(d.subjects) || d.subjects.length === 0) return;
        setSubjectChapters(d.subjects.map((s: any) => ({
          subject: s.subject,
          chapters: (s.chapters?.length ? s.chapters.map((c: any) => c.title) : s.units?.map((u: any) => (typeof u === 'string' ? u : u?.title)).filter(Boolean)) || [],
        })));
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [learningPathCurriculum, studentGrade, noContentGrade]);

  // ── Each subject's chapters WITH topics (same source as the Learning Paths
  // syllabus screen) — needed to attribute saved progress, which is keyed by
  // topic name, to chapters. One request per subject, in parallel.
  const subjectNamesKey = subjectChapters.map(s => s.subject).join('|');
  useEffect(() => {
    if (noContentGrade || !subjectNamesKey) return;
    let cancelled = false;
    const subjects = subjectNamesKey.split('|');
    Promise.all(subjects.map(subject =>
      fetchSubjectSyllabus(learningPathCurriculum, studentGrade, subject).catch(() => null)
    )).then(results => {
      if (cancelled) return;
      const next: Record<string, SubjectSyllabusData> = {};
      results.forEach(r => { if (r) next[r.subject] = r; });
      setSyllabi(next);
    });
    return () => { cancelled = true; };
  }, [subjectNamesKey, learningPathCurriculum, studentGrade, noContentGrade]);

  // ── Upcoming deadlines ──
  useEffect(() => {
    if (!studentId || childOverride) return;
    fetchUpcomingDeadlines(studentId)
      .then(d => { if (Array.isArray(d)) setUpcomingDeadlines(d); })
      .catch(() => {});
  }, [studentId, childOverride]);

  // ── Per-topic quiz performance + this week's activity — refetched every
  // time the student comes back to the dashboard (the navigator keeps it
  // mounted, so mount-only fetches would show stale numbers) ──
  const fetchProgressData = useCallback(() => {
    if (!studentId || childOverride) return;
    if (userEmail) {
      fetchPerformance(studentId, userEmail)
        .then(d => { if (d && d.topics) setPerfData(d); })
        .catch(() => {});
    }
    fetchWeeklyActivity(studentId)
      .then(d => { if (Array.isArray(d?.days)) setWeeklyDays(d.days); })
      .catch(() => {});
  }, [studentId, userEmail, childOverride]);

  useEffect(() => { fetchProgressData(); }, [fetchProgressData]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', fetchProgressData);
    return unsub;
  }, [navigation, fetchProgressData]);

  return {
    loading,
    upcomingDeadlines,
    perfData,
    subjectChapters,
    syllabi,
    weeklyDays,
    noContentGrade,
  };
}
