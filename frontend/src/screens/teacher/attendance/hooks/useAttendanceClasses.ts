import { useEffect, useState } from 'react';
import { fetchMyAttendanceClasses, type AttendanceClass } from '../../../../services/attendanceClient';

// Class assignments for teachers and school-scoped classes for authorized administrators.
export function useAttendanceClasses() {
  const [classes, setClasses] = useState<AttendanceClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchMyAttendanceClasses(true)
      .then((list) => { if (!cancelled) setClasses(list); })
      .catch((e) => { if (!cancelled) setError(e?.message || 'Could not load your classes'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [attempt]);

  return { classes, loading, error, retry: () => { setError(null); setLoading(true); setAttempt((n) => n + 1); } };
}
