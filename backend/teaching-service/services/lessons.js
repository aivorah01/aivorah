// A learner's path and one lesson from start to finish.
const supabase = require('./supabase');
const { ApiError, must } = require('./errors');
const engines = require('./engines');
const policy = require('../domain/policy');
const { mark, step, fresh } = require('../domain/practice');

const DUPLICATE = '23505';
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const gradeNumber = (grade) => Number(String(grade || '').match(/\d+/)?.[0]) || null;
const mine = (actor, cols = '*') => supabase.from('teaching_sessions').select(cols).eq('learner_id', actor.id).eq('tenant_key', actor.tenantKey);

async function load(actor, ctx) {
  const [content, report, rows] = await Promise.all([
    engines.content(ctx), engines.report(actor, ctx),
    mine(actor, 'concept_id, lesson_id, status, completed_at').order('created_at', { ascending: false }).limit(1000).then(must),
  ]);
  const grade = gradeNumber(actor.grade);
  const done = rows.filter((r) => r.status === 'completed').sort((a, b) => new Date(b.completed_at) - new Date(a.completed_at));
  const withLessons = new Set(content.lessons.map((l) => l.conceptId));
  // A skill appears once it has an approved lesson. Its class comes from the skill map.
  const concepts = content.map.concepts.filter((c) => c.grades.includes(grade) && withLessons.has(c.id));
  const result = policy.plan({
    concepts, reports: report.concepts, lessons: content.lessons,
    taught: done.map((r) => ({ conceptId: r.concept_id, lessonId: r.lesson_id, completedAt: r.completed_at })),
    openLessons: new Set(rows.filter((r) => r.status === 'in_progress').map((r) => r.concept_id)),
  });
  return { ...result, content, report, done };
}

const publicStep = (d) => ({
  action: d.action, reason: d.reason, at: d.at || null, prerequisiteId: d.prerequisiteId || null, askTeacher: !!d.askTeacher,
  lesson: d.lesson ? { id: d.lesson.id, title: d.lesson.title, goal: d.lesson.goal, kind: d.lesson.kind } : null,
});

async function path(actor, ctx) {
  const p = await load(actor, ctx);
  return {
    contract: 'teaching.v1', policy: policy.VERSION, contentVersion: p.content.map.version, nextId: p.nextId,
    live: p.content.live && p.report.live, asOf: new Date(p.report.at).toISOString(),
    concepts: p.ordered.map((c) => ({
      id: c.id, title: c.title, description: c.description,
      state: p.report.concepts.get(c.id)?.mastery.state || null, // null: the Assessment Engine said nothing
      lessonsDone: p.done.filter((r) => r.concept_id === c.id).length, next: publicStep(p.decisions.get(c.id)),
    })),
  };
}

function requireKey(key) {
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(key || '')) throw new ApiError(400, 'idempotency_key_required', 'An Idempotency-Key header is needed.');
  return key;
}

async function sessionOf(actor, id) {
  const row = UUID.test(id) && must(await mine(actor).eq('id', id).maybeSingle());
  if (!row) throw new ApiError(404, 'lesson_not_found', 'This lesson was not found.');
  return row;
}

/** What the learner may see of one practice question right now. */
const practiceView = (p, state = fresh) => ({
  id: p.id, answerType: p.answerType, prompt: p.prompt, options: p.options || null, hintCount: p.hints.length,
  hints: p.hints.slice(0, state.hints), wrong: state.wrong, outcome: state.outcome,
  ...(state.outcome ? { solution: p.solution, answer: p.options?.find((o) => o.id === p.answer)?.text || p.answer } : {}),
});

async function view(row, ctx) {
  const lesson = await engines.lesson(row.lesson_id, row.lesson_version, ctx);
  return {
    id: row.id, status: row.status, conceptId: row.concept_id, reason: row.trace.reason,
    lesson: { id: lesson.id, version: lesson.version, kind: lesson.kind, title: lesson.title, goal: lesson.goal },
    steps: lesson.steps.map((s) => (s.type === 'practice' ? { type: 'practice', ...practiceView(s, row.practice[s.id]) } : s)),
  };
}

async function start(actor, conceptId, key, ctx) {
  requireKey(key);
  const find = async () => {
    const same = must(await mine(actor).eq('idempotency_key', key).maybeSingle());
    if (same && same.concept_id !== conceptId) throw new ApiError(409, 'idempotency_key_reused', 'This key was used for a different lesson.');
    return same || must(await mine(actor).eq('concept_id', conceptId).eq('status', 'in_progress').maybeSingle());
  };
  const existing = await find();
  if (existing) return view(existing, ctx);

  const p = await load(actor, ctx);
  const decision = p.decisions.get(conceptId);
  if (!decision) throw new ApiError(404, 'concept_not_found', 'This skill is not available for your class.');
  if (decision.action !== 'learn') throw new ApiError(409, 'lesson_not_next', 'Something else comes first for this skill.', { next: publicStep(decision) });
  const lesson = await engines.lesson(decision.lesson.id, decision.lesson.version, ctx); // must be readable before anything is saved
  const m = p.report.concepts.get(conceptId);
  const before = m?.timeline?.[0];
  const { data, error } = await supabase.from('teaching_sessions').insert({
    tenant_key: actor.tenantKey, learner_id: actor.id, concept_id: conceptId, lesson_id: lesson.id, lesson_version: lesson.version, kind: lesson.kind,
    // Why this lesson: enough to work the decision out again.
    trace: {
      policy: policy.VERSION, reason: decision.reason, mixUp: decision.mixUp || null, contentVersion: p.content.map.version, contentLive: p.content.live,
      evidence: m ? { state: m.mastery.state, below: m.mastery.below, flags: m.mastery.flags, counts: m.mastery.counts, config: m.mastery.configVersion, live: p.report.live, asOf: new Date(p.report.at).toISOString(), lastCheckId: before?.sessionId || null } : null,
    },
    pre_score: before?.total ? Math.round((before.correct / before.total) * 1000) / 1000 : null,
    idempotency_key: key, correlation_id: ctx.correlationId,
  }).select('*').maybeSingle();
  if (error?.code === DUPLICATE) return view(await find(), ctx); // two taps at the same moment
  return view(must({ data, error }), ctx);
}

async function openPractice(actor, sessionId, practiceId, ctx) {
  const row = await sessionOf(actor, sessionId);
  const lesson = await engines.lesson(row.lesson_id, row.lesson_version, ctx);
  const practice = lesson.steps.find((s) => s.type === 'practice' && s.id === practiceId);
  if (!practice) throw new ApiError(404, 'question_not_found', 'This question is not in this lesson.');
  return { row, practice, state: row.practice[practiceId] || fresh };
}
const save = async (row, practiceId, state) => must(await supabase.from('teaching_sessions').update({ practice: { ...row.practice, [practiceId]: state } }).eq('id', row.id).eq('status', 'in_progress'));

async function hint(actor, sessionId, practiceId, ctx) {
  const { row, practice, state } = await openPractice(actor, sessionId, practiceId, ctx);
  if (row.status !== 'in_progress' || state.outcome) throw new ApiError(409, 'already_answered', 'You have finished this question.');
  const next = { ...state, hints: Math.min(state.hints + 1, practice.hints.length) };
  if (next.hints !== state.hints) await save(row, practiceId, next);
  return practiceView(practice, next);
}

async function answer(actor, sessionId, body, key, ctx) {
  requireKey(key);
  const practiceId = String(body?.practiceId || '');
  const { row, practice, state } = await openPractice(actor, sessionId, practiceId, ctx);
  const sent = () => supabase.from('teaching_attempts').select('verdict, practice_id').eq('session_id', row.id).eq('idempotency_key', key).maybeSingle().then(must);
  const replay = (a) => {
    if (a.practice_id !== practiceId) throw new ApiError(409, 'idempotency_key_reused', 'This key was used for a different question.');
    return { verdict: a.verdict, practice: practiceView(practice, state), replayed: true };
  };
  const before = await sent();
  if (before) return replay(before);
  if (row.status !== 'in_progress' || state.outcome) throw new ApiError(409, 'already_answered', 'You have finished this question.');
  const verdict = mark(practice, body?.answer);
  if (verdict.again) return { verdict: 'invalid', message: verdict.again, practice: practiceView(practice, state) };
  const next = step(state, verdict, practice.hints.length);
  // Only right or wrong is kept, not what was typed.
  const { error } = await supabase.from('teaching_attempts').insert({ session_id: row.id, practice_id: practiceId, verdict, hints_open: state.hints, idempotency_key: key });
  if (error?.code === DUPLICATE) return replay(await sent());
  must({ error });
  await save(row, practiceId, next);
  return { verdict, practice: practiceView(practice, next) };
}

async function complete(actor, sessionId, ctx) {
  const row = await sessionOf(actor, sessionId);
  const lesson = await engines.lesson(row.lesson_id, row.lesson_version, ctx);
  const outcomes = lesson.steps.filter((s) => s.type === 'practice').map((s) => row.practice[s.id]?.outcome || null);
  if (row.status === 'in_progress') {
    const left = outcomes.filter((o) => !o).length;
    if (left) throw new ApiError(409, 'questions_left', `${left} question${left === 1 ? ' is' : 's are'} left.`, { left });
    must(await supabase.from('teaching_sessions').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', row.id).eq('status', 'in_progress'));
  }
  let next = null; // the lesson is saved even when the next step cannot be worked out now
  try { const d = (await load(actor, ctx)).decisions.get(row.concept_id); next = d ? publicStep(d) : null; } catch { /* the page offers the list instead */ }
  const n = (o) => outcomes.filter((x) => x === o).length;
  return { id: row.id, conceptId: row.concept_id, practice: { total: outcomes.length, alone: n('alone'), withHelp: n('with_help'), shown: n('shown') }, next };
}

/** For a parent, teacher or school admin: the lessons a learner has finished. */
async function historyFor(learnerId, asParent, ctx) {
  const [{ learner }, content] = await Promise.all([engines.learnerFor(learnerId, asParent, ctx), engines.content(ctx)]);
  const tenant = must(await supabase.from('users').select('school_id').eq('id', learner.id).maybeSingle());
  const rows = must(await supabase.from('teaching_sessions').select('id, concept_id, lesson_id, practice, trace, completed_at, pre_score, post_score')
    .eq('learner_id', learner.id).eq('tenant_key', tenant?.school_id ? `school:${tenant.school_id}` : `learner:${learner.id}`).eq('status', 'completed').order('completed_at', { ascending: false }).limit(50));
  const title = new Map(content.map.concepts.map((c) => [c.id, c.title]));
  const name = new Map(content.lessons.map((l) => [l.id, l.title]));
  return {
    learner: { id: learner.id, name: learner.name },
    lessons: rows.map((r) => {
      const outcomes = Object.values(r.practice).map((p) => p.outcome);
      return {
        id: r.id, concept: title.get(r.concept_id) || r.concept_id, lesson: name.get(r.lesson_id) || r.lesson_id, reason: r.trace.reason, completedAt: r.completed_at,
        practice: { total: outcomes.length, alone: outcomes.filter((o) => o === 'alone').length },
        before: r.pre_score === null ? null : Number(r.pre_score), after: r.post_score === null ? null : Number(r.post_score),
      };
    }),
  };
}

/** assessment.completed.v1: joins the check to the lesson before it. The same event twice changes nothing. */
async function onCheckCompleted(event) {
  const { eventId, learnerId, tenantKey, conceptId, occurredAt, data } = event;
  if (must(await supabase.from('teaching_events').select('event_id').eq('event_id', eventId).maybeSingle())) return { duplicate: true };
  const scope = (cols) => supabase.from('teaching_sessions').select(cols).eq('learner_id', learnerId).eq('tenant_key', tenantKey).eq('concept_id', conceptId);
  const joined = must(await scope('id').eq('post_check_id', data.sessionId).limit(1));
  if (!joined.length) {
    const [last] = must(await scope('id, completed_at, post_check_id').eq('status', 'completed').order('completed_at', { ascending: false }).limit(1));
    if (last && !last.post_check_id && new Date(last.completed_at) <= new Date(occurredAt)) {
      must(await supabase.from('teaching_sessions').update({ post_check_id: data.sessionId, post_score: data.total ? Math.round((data.correct / data.total) * 1000) / 1000 : null, post_state: data.state }).eq('id', last.id));
    }
  }
  const { error } = await supabase.from('teaching_events').insert({ event_id: eventId, type: event.type });
  if (error?.code === DUPLICATE) return { duplicate: true };
  must({ error });
  return { duplicate: false };
}

module.exports = { path, start, view, sessionOf, hint, answer, complete, historyFor, onCheckCompleted, UUID };
