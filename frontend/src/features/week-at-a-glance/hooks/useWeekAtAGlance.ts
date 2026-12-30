import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { fetchWeekAtAGlance, WeekAtAGlance } from '../api/weekAtAGlanceApi';
import { addDaysISO, fromISODate, mondayOf, toISODate } from '../utils/weekDates';

interface Options {
  /** Parent: the child to show (the dashboard's selected child, or a route param). */
  childId?: string;
  classKey?: string;
  /** The parent portal is open (also for staff who are parents). */
  asParent?: boolean;
  teacherCalendar?: boolean;
  initialDate?: string;
}

const sundayOf = (iso: string) => addDaysISO(iso, -fromISODate(iso).getDay());

/**
 * Loads one week from GET /schedule/week-at-a-glance and keeps the week,
 * class and child selection. Reloads when the screen regains focus so work
 * submitted elsewhere shows up when the user comes back.
 */
export function useWeekAtAGlance({ childId: givenChildId, classKey: givenClassKey, asParent, teacherCalendar, initialDate }: Options = {}) {
  const startOfWeek = teacherCalendar ? sundayOf : mondayOf;
  const [weekStart, setWeekStart] = useState(() => startOfWeek(initialDate ?? toISODate(new Date())));
  // A pick made in the view wins over the given child; with no pick the
  // dashboard's selected child (a prop) is followed as it changes.
  const [pickedChildId, setChildId] = useState<string | undefined>(undefined);
  const [pickedClassKey, setClassKey] = useState<string | undefined>(undefined);
  const classKey = pickedClassKey ?? givenClassKey;
  const childId = pickedChildId ?? givenChildId;

  const [data, setData] = useState<WeekAtAGlance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchWeekAtAGlance({ weekStart, today: toISODate(new Date()), childId, classKey, ...(asParent && { asParent }), ...(teacherCalendar && { teacherCalendar }) });
      if (id !== requestRef.current) return;
      setData(res);
    } catch (e: any) {
      if (id !== requestRef.current) return;
      setError(e?.message || 'Could not load this week.');
    } finally {
      if (id === requestRef.current) setLoading(false);
    }
  }, [weekStart, childId, classKey, asParent, teacherCalendar]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch when the week/child/class changes, external sync
  useEffect(() => { load(); }, [load]);

  // Refresh when coming back to the screen (skip the first focus — the effect above loaded already).
  const focusedOnce = useRef(false);
  useFocusEffect(useCallback(() => {
    if (focusedOnce.current) load();
    focusedOnce.current = true;
  }, [load]));

  const prevWeek = useCallback(() => setWeekStart((w) => addDaysISO(w, -7)), []);
  const nextWeek = useCallback(() => setWeekStart((w) => addDaysISO(w, 7)), []);
  const goToDate = useCallback((date: string) => setWeekStart(startOfWeek(date)), [startOfWeek]);
  const goToday = useCallback(() => goToDate(toISODate(new Date())), [goToDate]);

  const today = data?.week.today ?? toISODate(new Date());
  return {
    data, loading, error, reload: load,
    today, weekStart, prevWeek, nextWeek, goToday, goToDate,
    isCurrentWeek: weekStart === startOfWeek(toISODate(new Date())),
    childId: childId ?? data?.student?.id, setChildId,
    classKey: classKey ?? data?.class?.key, setClassKey,
  };
}

export type WeekState = ReturnType<typeof useWeekAtAGlance>;
