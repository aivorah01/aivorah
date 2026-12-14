// Shared mocks for the timetable tests: theme, auth header, navigation focus.
import { studentLightColors } from '../../theme';

export const lightTheme = { colors: studentLightColors, isDark: false, portal: 'schoolAdmin' };

type Handler = (url: string, init: any) => { status?: number; body: any } | undefined;
/** fetch stub: the first handler that returns a response wins; others 404. */
export function stubFetch(...handlers: Handler[]) {
  const fn = jest.fn(async (url: string, init: any = {}) => {
    for (const h of handlers) {
      const r = h(url, init);
      if (r) {
        const status = r.status ?? 200;
        return { ok: status < 400, status, json: async () => r.body, blob: async () => new Blob(), headers: { get: () => null } };
      }
    }
    return { ok: false, status: 404, json: async () => ({ error: `no stub for ${init.method || 'GET'} ${url}` }) };
  });
  (global as any).fetch = fn;
  return fn;
}
