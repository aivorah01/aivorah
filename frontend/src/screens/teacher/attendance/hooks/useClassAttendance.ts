import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchAttendanceDay, writeAttendanceDay,
  type AttendanceClass, type AttendanceDay, type AttendanceSaveMode, type AttendanceStatus, type RosterStudent,
} from '../../../../services/attendanceClient';
import { isValidISODate, toggleStatus } from '../utils/attendanceUtils';

export type SaveMessage = { kind: 'success' | 'error'; text: string } | null;

export function useClassAttendance(selected: AttendanceClass | null, date: string) {
  const grade = selected?.grade;
  const section = selected?.section;
  const key = JSON.stringify([grade, section, date]);
  const [view, setView] = useState<{ key: string; data?: AttendanceDay; error?: string }>();
  const [working, setWorking] = useState<RosterStudent[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<SaveMessage>(null);
  const [previous, setPrevious] = useState<RosterStudent[] | null>(null);
  const sequence = useRef(0);
  const inFlight = useRef(false);
  const current = view?.key === key ? view : undefined;
  const day = current?.data;
  const students = day ? working ?? day.students : [];
  const dirty = !!day && !!working && working.some((student, index) =>
    student.status !== day.students[index]?.status || (student.note || '') !== (day.students[index]?.note || ''),
  );
  const locked = day?.state === 'submitted' && !day.canCorrect;

  const reload = useCallback(async () => {
    const request = ++sequence.current;
    setView(undefined);
    setWorking(null);
    setPrevious(null);
    setMessage(null);
    if (!grade || !section || !isValidISODate(date)) return;
    try {
      const data = await fetchAttendanceDay(grade, section, date);
      if (request === sequence.current) setView({ key, data });
    } catch (err: unknown) {
      if (request === sequence.current) setView({ key, error: err instanceof Error ? err.message : 'Could not load attendance.' });
    }
  }, [grade, section, date, key]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clear the prior day while loading the requested one
    void reload();
    return () => { sequence.current += 1; };
  }, [reload]);

  function edit(change: (rows: RosterStudent[]) => RosterStudent[]) {
    if (!day || locked || inFlight.current) return;
    setMessage(null);
    setPrevious(null);
    setWorking((currentRows) => change(currentRows ?? day.students));
  }

  function mark(id: string, status: AttendanceStatus) {
    edit((rows) => toggleStatus(rows, id, status));
  }

  function note(id: string, text: string) {
    edit((rows) => rows.map((row) => row.id === id ? { ...row, note: text } : row));
  }

  function bulkMark(status: AttendanceStatus, ids?: string[]) {
    if (!students.length || locked || inFlight.current) return;
    const selectedIds = ids && new Set(ids);
    const next = students.map((student) =>
      (selectedIds ? selectedIds.has(student.id) : !student.status) ? { ...student, status } : student,
    );
    setPrevious(students);
    setWorking(next);
    setMessage(null);
  }

  function undoBulk() {
    if (!previous || inFlight.current) return;
    setWorking(previous);
    setPrevious(null);
  }

  function reset() {
    if (inFlight.current) return;
    setWorking(null);
    setPrevious(null);
    setMessage(null);
  }

  async function save(mode: AttendanceSaveMode) {
    if (!day || !grade || !section || locked || inFlight.current || !students.length) return;
    if (mode !== 'draft' && students.some((student) => !student.status)) {
      setMessage({ kind: 'error', text: 'Mark every student before submitting.' });
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setMessage(null);
    const request = sequence.current;
    try {
      const result = await writeAttendanceDay({
        grade, section, date, mode, version: day.version,
        entries: students.map((student) => ({ studentId: student.id, status: student.status, note: student.note || '' })),
      });
      if (request !== sequence.current) return;
      setView({
        key,
        data: {
          ...day, state: result.finalized ? 'submitted' : 'draft', version: result.version, updatedAt: result.updatedAt,
          canCorrect: result.canCorrect ?? day.canCorrect,
          students: students.map((student) => ({ ...student, note: student.note?.trim() })),
        },
      });
      setWorking(null);
      setPrevious(null);
      setMessage({ kind: 'success', text: mode === 'draft' ? 'Draft saved.' : mode === 'correct' ? 'Correction saved.' : 'Attendance submitted.' });
    } catch (err: unknown) {
      if (request === sequence.current) setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not save attendance.' });
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return {
    day, students, dirty, locked, loading: !!selected && isValidISODate(date) && !current, loadError: current?.error,
    saving, message, mark, note, bulkMark, undoBulk, canUndo: !!previous, reset, save, reload,
  };
}
