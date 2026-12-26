// How often the open app asks the server for news. The server sends the pace with
// each notifications answer (backend/messages-service/services/pollPace.js): 8 s
// normally, slower when very many people are online. A server in trouble is asked
// less and less often instead of being flooded, and a hidden tab asks less often.
export const NORMAL_PACE_MS = 8000;
const SLOWEST_MS = 60_000;
const HIDDEN_MS = 30_000;

let paceMs = NORMAL_PACE_MS;

export function setServerPace(ms: unknown): void {
  paceMs = typeof ms === 'number' && Number.isFinite(ms) ? Math.min(SLOWEST_MS, Math.max(NORMAL_PACE_MS, ms)) : NORMAL_PACE_MS;
}

/** The server did not answer or is overloaded: wait twice as long before the next call. */
export function serverInTrouble(): void {
  paceMs = Math.min(SLOWEST_MS, paceMs * 2);
}

const tabHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

/** True when a timer that normally runs every `everyMs` should call the server now. */
export function pollDue(lastAt: number, everyMs: number = NORMAL_PACE_MS): boolean {
  const paced = everyMs * (paceMs / NORMAL_PACE_MS);
  const wait = tabHidden() ? Math.max(HIDDEN_MS, paced) : paced;
  return Date.now() - lastAt >= wait - 500; // timers are never exact
}
