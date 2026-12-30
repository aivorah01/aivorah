import { Platform, StyleSheet } from 'react-native';

// Movement that repeats for as long as a page is open runs as CSS on the web. An Animated loop there
// updates React on every frame, and React then keeps restarting a page that is waiting to replace the
// loader, so the next page stays on the loader (see components/common/AivorahLoader).
export const CSS_LOOPS = Platform.OS === 'web' && !(typeof process !== 'undefined' && !!process.env?.JEST_WORKER_ID);

/** A repeating CSS animation as a style on web; null where Animated is used instead. */
export function cssLoop(frames: Record<string, Record<string, string | number>>, ms: number, timing = 'ease-in-out'): any {
  if (!CSS_LOOPS) return null;
  return (StyleSheet.create({
    loop: {
      animationKeyframes: [frames],
      animationDuration: `${ms}ms`,
      animationIterationCount: 'infinite',
      animationTimingFunction: timing,
    },
  } as any) as any).loop;
}
