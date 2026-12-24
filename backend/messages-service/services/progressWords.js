// What the Weekly Progress Report and the Progress Nudges say. Plain rules, no AI.
// Weeks run Monday to Sunday in India, where the students are.
const { topicsFrom } = require('../../assessment-service/domain/practice');

const DAY = 24 * 60 * 60 * 1000;
const IST = 5.5 * 60 * 60 * 1000;
const QUIET_DAYS = 7;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const inIndia = (at) => new Date(new Date(at).getTime() + IST);
const dayKey = (at) => inIndia(at).toISOString().slice(0, 10);
const dayName = (at) => { const d = inIndia(at); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The last finished week and the week before it, as times. */
function lastWeek(now) {
  const d = inIndia(now);
  const monday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)) - IST;
  return { before: new Date(monday - 14 * DAY), start: new Date(monday - 7 * DAY), end: new Date(monday) };
}

const within = (rows, from, to) => rows.filter((r) => { const at = new Date(r.created_at); return at >= from && at < to; });
const average = (tests) => (tests.length ? Math.round(tests.reduce((sum, t) => sum + Number(t.score), 0) / tests.length) : null);

/** `tests`: the child's topic_attempts, newest first. `assignments` and `checks`: how many were finished in that week. */
function weeklyReport({ name, tests, assignments = 0, checks = 0, week }) {
  const mine = within(tests, week.start, week.end);
  const dates = `${dayName(week.start)} to ${dayName(week.end.getTime() - DAY)}`;
  const title = `Weekly report: ${name}`;
  if (!mine.length && !assignments && !checks) {
    return { title, body: `${dates}: no practice tests or assignments done. One short practice test is a good start for this week.` };
  }
  const mark = average(mine);
  const earlier = average(within(tests, week.before, week.start));
  const change = mark === null || earlier === null ? '' : mark === earlier ? ', the same as the week before' : `, ${mark > earlier ? 'up' : 'down'} ${many(Math.abs(mark - earlier), 'point')} from the week before`;
  const lines = [mine.length ? `${many(mine.length, 'practice test')}, average ${mark}%${change}.` : 'no practice tests.'];
  const other = [assignments && many(assignments, 'assignment'), checks && many(checks, 'Skill Check')].filter(Boolean);
  if (other.length) lines.push(`${other.join(' and ')} done.`);
  const topics = topicsFrom(mine);
  const strong = topics.filter((t) => t.level === 'strong').map((t) => t.topic);
  const weak = topics.filter((t) => t.level === 'needs_practice').map((t) => t.topic);
  if (strong.length) lines.push(`Going well: ${strong.slice(0, 2).join(', ')}.`);
  if (weak.length) lines.push(`Needs practice: ${weak.slice(0, 2).join(', ')}.`);
  return { title, body: `${dates}: ${lines.join(' ')}` };
}

/** One tip, or null when the child is doing fine. `told`: the test ids that earlier tips were about. */
function nudge({ name, tests, told, now }) {
  const newest = tests[0];
  if (!newest) return null; // never practised: the weekly report says so
  const since = new Date(new Date(now).getTime() - QUIET_DAYS * DAY);
  if (new Date(newest.created_at) < since) {
    if (told.has(newest.id)) return null;
    return {
      testId: newest.id, topic: null, title: `${name} has not practised since ${dayName(newest.created_at)}`,
      body: `Ask for one short practice test today. Ten minutes is enough. The last topic was ${newest.topic}.`,
    };
  }
  const share = (t) => (t.counts.answers - t.counts.wrong) / t.counts.answers;
  const weak = topicsFrom(tests)
    .filter((t) => t.level === 'needs_practice' && new Date(t.rows[0].created_at) >= since && !told.has(t.rows[0].id))
    .sort((a, b) => share(a) - share(b))[0];
  if (!weak) return null;
  const { answers, wrong } = weak.counts;
  return {
    testId: weak.rows[0].id, topic: weak.topic, title: `${name} needs help with ${weak.topic}`,
    body: `${answers - wrong} of ${answers} answers were right in the newest tests. Look at one wrong answer together and ask ${name} to explain it. Then try the test again.`,
  };
}

module.exports = { lastWeek, weeklyReport, nudge, dayKey };
