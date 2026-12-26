import { pollDue } from './pollPace';
import PARENTAL_CONTROLS_SERVER_URL from '../config/parentalControlsServerUrl';

export const SCREEN_TIME_POLL_MS = 15 * 1000;

interface Listener {
  onStatus: (data: any) => void;
  // After every attempt, failed ones too.
  onSettled: () => void;
}
interface Poller {
  listeners: Set<Listener>;
  timer: ReturnType<typeof setInterval>;
  last?: { data: any; at: number };
  inFlight: boolean;
  askedAt: number;
}

// Visited screens stay mounted behind the current one, so a timer per screen
// meant one more request every 15 s for each page opened. All screens share
// one timer per student here; it stops when the last one unmounts.
const pollers = new Map<string, Poller>();

function refresh(email: string, poller: Poller) {
  if (poller.inFlight) return;
  poller.inFlight = true;
  poller.askedAt = Date.now();
  fetch(`${PARENTAL_CONTROLS_SERVER_URL}/parent/screen-time-status/${encodeURIComponent(email)}`)
    .then((r) => r.json())
    .then((data) => {
      poller.last = { data, at: Date.now() };
      poller.listeners.forEach((l) => l.onStatus(data));
    })
    .catch(() => {})
    .finally(() => {
      poller.inFlight = false;
      poller.listeners.forEach((l) => l.onSettled());
    });
}

export function subscribeScreenTimeStatus(email: string, listener: Listener): () => void {
  let poller = pollers.get(email);
  if (!poller) {
    const created: Poller = {
      listeners: new Set(),
      timer: setInterval(() => { if (pollDue(created.askedAt, SCREEN_TIME_POLL_MS)) refresh(email, created); }, SCREEN_TIME_POLL_MS),
      inFlight: false,
      askedAt: 0,
    };
    poller = created;
    pollers.set(email, poller);
  }
  const current = poller;
  current.listeners.add(listener);

  if (current.last && Date.now() - current.last.at < SCREEN_TIME_POLL_MS) {
    listener.onStatus(current.last.data);
    listener.onSettled();
  } else {
    refresh(email, current);
  }

  return () => {
    current.listeners.delete(listener);
    if (current.listeners.size === 0) {
      clearInterval(current.timer);
      if (pollers.get(email) === current) pollers.delete(email);
    }
  };
}
