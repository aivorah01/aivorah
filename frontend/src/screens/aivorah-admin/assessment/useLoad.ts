import { useCallback, useEffect, useState } from 'react';

/** Loads when the tab is opened; what is on screen stays there while it loads again. */
export function useLoad<T>(get: () => Promise<T>, active: boolean) {
  const [state, setState] = useState<{ from: () => Promise<T>; data: T | null; error: string } | null>(null);
  const reload = useCallback(async () => {
    try {
      const data = await get();
      setState({ from: get, data, error: '' });
    } catch (err: any) {
      setState({ from: get, data: null, error: err?.message || 'Could not load.' });
    }
  }, [get]);
  const mine = state?.from === get ? state : null;
  const needed = active && !mine;
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server when its tab opens
  useEffect(() => { if (needed) void reload(); }, [needed, reload]);
  return { data: mine?.data ?? null, error: mine?.error ?? '', reload };
}
