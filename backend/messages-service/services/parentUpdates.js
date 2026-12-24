/**
 * Weekly Progress Report and Progress Nudges: bell notifications for parents.
 *
 * Made when the parent's app is open (it calls /notifications every 8 s), so no
 * timer is needed on a server that sleeps when nobody uses it. The event key
 * lets the database keep one report per child and week, and one tip per child and day.
 */
const supabase = require('./supabase');
const { lastWeek, weeklyReport, nudge, dayKey } = require('./progressWords');

const EVERY_MS = 15 * 60 * 1000;
const TESTS = 100;
const lastCheck = new Map(); // parent's user id -> time

async function run(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

async function childrenOf(email) {
  const links = await run(supabase.from('parent_children').select('child_id').eq('parent_email', email));
  if (!links.length) return [];
  const kids = await run(supabase.from('users').select('id, name, role, status, created_at').in('id', links.map((l) => l.child_id)));
  return kids.filter((k) => k.role === 'student' && k.status !== 'archived');
}

const finished = async (table, column, statuses, childId, week) => (await run(supabase.from(table).select('id')
  .eq(column, childId).in('status', statuses).gte('completed_at', week.start.toISOString()).lt('completed_at', week.end.toISOString()))).length;

async function updatesFor(parentId, child, wants, now) {
  const week = lastWeek(now);
  const reportKey = `weekly_report:user:${child.id}:${dayKey(week.start)}:child=${child.id}`;
  const nudgeKey = `progress_nudge:user:${child.id}:${dayKey(now)}:child=${child.id}`;
  const earlier = await run(supabase.from('notifications').select('type, event_key, data')
    .eq('recipient_id', parentId).eq('child_id', child.id).in('type', ['weekly_report', 'progress_nudge']).order('created_at', { ascending: false }).limit(200));
  const made = new Set(earlier.map((n) => n.event_key));
  const report = wants.weeklyReport && !made.has(reportKey) && !(new Date(child.created_at) >= week.end);
  const tip = wants.progressNudges && !made.has(nudgeKey);
  if (!report && !tip) return [];

  const tests = await run(supabase.from('topic_attempts').select('id, topic, subject, grade, score, total_questions, correct_answers, per_question_results, created_at')
    .eq('student_id', child.id).gte('total_questions', 1).order('created_at', { ascending: false }).limit(TESTS));
  const name = child.name || 'Your child';
  const row = (type, key, { title, body }, data) => ({
    recipient_id: parentId, recipient_role: 'parent', type, entity_type: 'user', entity_id: child.id, child_id: child.id,
    title, body, data: { childId: child.id, ...data }, event_key: key,
  });
  const rows = [];
  if (report) {
    const [assignments, checks] = await Promise.all([
      finished('assignment_submissions', 'student_id', ['submitted', 'completed'], child.id, week), finished('assessment_sessions', 'learner_id', ['completed'], child.id, week),
    ]);
    rows.push(row('weekly_report', reportKey, weeklyReport({ name, tests, assignments, checks, week }), { weekStart: dayKey(week.start) }));
  }
  if (tip) {
    const told = new Set(earlier.filter((n) => n.type === 'progress_nudge').map((n) => n.data?.testId));
    const found = nudge({ name, tests, told, now });
    if (found) rows.push(row('progress_nudge', nudgeKey, found, { testId: found.testId, topic: found.topic }));
  }
  return rows;
}

/** This person's app is open. Never throws: it must not fail or delay their call. */
async function parentOnline({ userId, email, role }, now = new Date()) {
  if (!['parent', 'teacher'].includes(role)) return; // a teacher can also have a parent profile
  if (now.getTime() - (lastCheck.get(userId) || 0) < EVERY_MS) return;
  lastCheck.set(userId, now.getTime());
  try {
    const children = await childrenOf(email);
    if (!children.length) return;
    const saved = (await run(supabase.from('user_preferences').select('data').eq('user_email', email).maybeSingle()))?.data || {};
    const wants = { weeklyReport: saved.weeklyReport !== false, progressNudges: saved.progressNudges !== false };
    if (!wants.weeklyReport && !wants.progressNudges) return;
    const rows = (await Promise.all(children.map((c) => updatesFor(userId, c, wants, now)))).flat();
    if (!rows.length) return;
    await run(supabase.from('notifications').upsert(rows, { onConflict: 'recipient_id,event_key', ignoreDuplicates: true }));
    console.log(JSON.stringify({ svc: 'messages', evt: 'parent.updates', recipient: userId, types: rows.map((r) => r.type) }));
  } catch (err) {
    console.error('[parentUpdates] could not make the updates:', err.message);
  }
}

module.exports = { parentOnline, EVERY_MS, __reset: () => lastCheck.clear() };
