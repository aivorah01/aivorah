/**
 * How often an open app should ask for news. The app asks every 8 s while few
 * people are online; with more people each one asks less often, so the total stays
 * at about POLLS_PER_SECOND and the server and database are not flooded:
 * up to 480 people 8 s, 1,000 people 17 s, 2,000 people 33 s, never above 60 s.
 */
const FASTEST_MS = 8000;
const SLOWEST_MS = 60000;
const PER_SECOND = Number(process.env.POLLS_PER_SECOND) > 0 ? Number(process.env.POLLS_PER_SECOND) : 60;
const WINDOW_MS = 90000; // longer than the slowest pace, so nobody online is missed

let now = new Set(); let before = new Set(); let turned = Date.now();

let paceMs = FASTEST_MS;

/** Counts this person as online and returns the milliseconds until their next call. */
function nextPollMs(person) {
  const t = Date.now();
  if (t - turned >= WINDOW_MS) {
    before = t - turned >= 2 * WINDOW_MS ? new Set() : now;
    now = new Set(); turned = t;
  }
  now.add(person);
  const online = Math.max(now.size, before.size);
  paceMs = Math.min(SLOWEST_MS, Math.max(FASTEST_MS, Math.round((online / PER_SECOND) * 1000)));
  return paceMs;
}

/** The pace now, for those who judge by the last call whether somebody is online. */
const currentPaceMs = () => paceMs;

module.exports = { nextPollMs, currentPaceMs, __reset: () => { paceMs = FASTEST_MS; now = new Set(); before = new Set(); turned = Date.now(); } };
