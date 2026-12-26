// Keeps the Current Affairs tab filled from inside the running server. The
// GitHub Actions jobs start hours late, and when the AI limit was reached they
// ended as "success" with no stories, so students found an empty tab.
//
// Every 30 minutes it looks at what is missing (India time) and runs only that:
//   - today's stories, when there are fewer than 3;
//   - tomorrow's stories, from 17:00, when there are fewer than 6;
//   - this week's quiz, from 03:00 on Sunday, when it has no questions.
// Both jobs only add what is missing, so running beside GitHub Actions is safe.
// Off with CA_SCHEDULE=off; nothing runs unless CA_PIPELINE_ENABLED=true.
const { AGE_GROUPS, TIME_ZONE, localDate, addDays, quizWeekStart, quizStoryWindow } = require('./services/content');
const { check } = require('./services/db');
const { STORIES_PER_DAY } = require('./pipeline/select');

// The first day it fills. 27 December 2026 was left empty on purpose.
const FIRST_DAY = '2026-12-28';
const LOOK_EVERY_MS = 30 * 60 * 1000;
const FIRST_LOOK_MS = 2 * 60 * 1000;
const MIN_TODAY = 3;
const EVENING_HOUR = 17;
const QUIZ_HOUR = 3;
const MAX_TRIES = 2; // for each job and date, so a day with little news does not use up the AI limit
const RETRY_AFTER_MS = 2 * 60 * 60 * 1000;

const hourInIndia = (now) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', hourCycle: 'h23' }).format(now));

async function storyCount(supabase, from, to = from) {
  return (check(await supabase.from('ca_stories').select('id').eq('status', 'published').gte('publish_date', from).lte('publish_date', to)) || []).length;
}

// The jobs that are due now: [{ key, kind: 'daily' | 'quiz', date }].
async function dueJobs(supabase, now = new Date()) {
  const today = localDate(now);
  const hour = hourInIndia(now);
  const jobs = [];
  const started = today >= FIRST_DAY;
  if (started && await storyCount(supabase, today) < MIN_TODAY) jobs.push({ key: `daily ${today}`, kind: 'daily', date: today, daysAhead: 0 });
  const week = quizWeekStart(today);
  if (started && (today !== week || hour >= QUIZ_HOUR)) {
    const { from, to } = quizStoryWindow(week);
    const questions = check(await supabase.from('ca_quiz_questions').select('age_group').eq('week_start', week).eq('status', 'published')) || [];
    const empty = Object.keys(AGE_GROUPS).some((age) => !questions.some((q) => q.age_group === age));
    if (empty && await storyCount(supabase, from, to)) jobs.push({ key: `quiz ${week}`, kind: 'quiz', date: week });
  }
  const tomorrow = addDays(today, 1);
  if (tomorrow >= FIRST_DAY && hour >= EVENING_HOUR && await storyCount(supabase, tomorrow) < STORIES_PER_DAY) jobs.push({ key: `daily ${tomorrow}`, kind: 'daily', date: tomorrow, daysAhead: 1 });
  return jobs;
}

function createScheduler({ supabase, daily = require('./pipeline/run'), weekly = require('./pipeline/quizGen'), env = process.env } = {}) {
  const tries = new Map(); // job key -> { count, at }
  let running = false;

  async function look(now = new Date()) {
    if (running || String(env.CA_PIPELINE_ENABLED || '').toLowerCase() !== 'true') return;
    running = true;
    try {
      for (const job of await dueJobs(supabase, now)) {
        const tried = tries.get(job.key) || { count: 0, at: 0 };
        if (tried.count >= MAX_TRIES || now.getTime() - tried.at < RETRY_AFTER_MS) continue;
        tries.set(job.key, { count: tried.count + 1, at: now.getTime() });
        try {
          console.log(job.kind === 'quiz'
            ? weekly.summarizeQuiz(await weekly.generateWeeklyQuiz({ supabase, weekStart: job.date }))
            : daily.summarize(await daily.runDailyPipeline({ supabase, env: { ...env, CA_DIGEST_DAYS_AHEAD: String(job.daysAhead) } })));
        } catch (err) {
          console.error(`[ca-schedule] ${job.key} failed:`, err.message);
        }
      }
    } catch (err) {
      console.error('[ca-schedule] could not look at what is missing:', err.message);
    } finally {
      running = false;
    }
  }
  return { look };
}

function startSchedule() {
  if (process.env.CA_SCHEDULE === 'off') return;
  const { look } = createScheduler({ supabase: require('../services/supabase') });
  for (const timer of [setTimeout(() => look(), FIRST_LOOK_MS), setInterval(() => look(), LOOK_EVERY_MS)]) timer.unref?.();
}

module.exports = { createScheduler, dueJobs, startSchedule };
