import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

const tabVisible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';

// Repeats `refresh` every `intervalMs`, only while this screen is the one on
// view. The navigator keeps visited screens mounted, so a plain setInterval in
// a useEffect keeps calling the server for every page opened so far. Nothing
// runs while the browser tab is hidden either; a refresh missed that way runs
// as soon as the tab is back. The first load and the reload on focus stay with
// the caller.
export function usePollWhileFocused(refresh: () => unknown, intervalMs: number) {
  const latest = useRef(refresh);
  useEffect(() => { latest.current = refresh; });

  useFocusEffect(useCallback(() => {
    let missed = false;
    const timer = setInterval(() => {
      if (tabVisible()) latest.current();
      else missed = true;
    }, intervalMs);
    const onVisible = () => {
      if (!missed || !tabVisible()) return;
      missed = false;
      latest.current();
    };
    const web = Platform.OS === 'web' && typeof document !== 'undefined';
    if (web) document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      if (web) document.removeEventListener('visibilitychange', onVisible);
    };
  }, [intervalMs]));
}
