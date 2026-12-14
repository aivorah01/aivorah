import { useEffect, useState } from 'react';
import { fetchAttendanceRange, type AttendanceClass, type AttendanceRange } from '../../../../services/attendanceClient';
import { validRange } from '../utils/attendanceUtils';

export function useAttendanceRange(selected: AttendanceClass, from: string, to: string) {
  const { grade, section } = selected;
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: AttendanceRange; error?: string }>();
  const key = JSON.stringify([grade, section, from, to, revision]);
  const valid = validRange(from, to);

  useEffect(() => {
    if (!valid) return;
    let active = true;
    fetchAttendanceRange(grade, section, from, to)
      .then((data) => { if (active) setResult({ key, data }); })
      .catch((err: unknown) => { if (active) setResult({ key, error: err instanceof Error ? err.message : 'Could not load records.' }); });
    return () => { active = false; };
  }, [grade, section, from, to, key, valid]);

  const current = result?.key === key ? result : undefined;
  return { data: current?.data, loading: valid && !current, error: current?.error, reload: () => setRevision((n) => n + 1) };
}
