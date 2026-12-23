import { useState } from 'react';

/** Runs one change at a time, then loads the page again. Says what went wrong. */
export function useSave(onChanged: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async (work: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(true);
    setError('');
    try {
      await work();
      await onChanged();
      return true;
    } catch (err: any) {
      setError(err?.message || 'Could not save.');
      return false;
    } finally { setBusy(false); }
  };
  return { busy, error, save };
}
