import { useCallback, useEffect, useState } from 'react';
import { fetchStudentRoster } from '../services/studentProgressService';
import type { RosterStudent } from '../types';

export function useStudentRoster(teacherEmail: string | undefined) {
  const [students, setStudents] = useState<RosterStudent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!teacherEmail) { setLoading(false); return; }
    setLoading(true);
    setError('');
    try {
      const result = await fetchStudentRoster(teacherEmail);
      if (!Array.isArray(result)) throw new Error('Invalid student roster.');
      setStudents(result);
    } catch {
      setStudents([]);
      setError('Could not load the class roster.');
    } finally {
      setLoading(false);
    }
  }, [teacherEmail]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  return { students, loading, error, refresh: load };
}
