// One check from start to finish: start, hint, answer, tell us more, finish.
const supabase = require('./supabase');
const { ApiError, must } = require('./errors');
const { UUID } = require('./access');
const { evaluate } = require('../domain/evaluators');
const { selectItems } = require('../domain/selection');
const { byId } = require('../domain/misconceptions');
const { sanitize } = require('../llm/sanitize');
const { createEvaluator } = require('../llm/evaluate');
const { tidy } = require('../domain/numbers');
const catalogue = require('./catalogue');
const { loadHistory, masteryFrom, refreshMastery, nextStep, hypotheses, latest } = require('./evidence');
const { log } = require('../middleware/context');

let evaluator = null;
const readExplanation = (input) => { evaluator ||= createEvaluator(); return evaluator(input); };
/** Tests put their own reader in; null goes back to the configured one. */
const setEvaluator = (fn) => { evaluator = fn; };

const DUPLICATE = '23505';

const publicItem = (item) => ({
  itemId: item.itemId, type: item.type, prompt: item.prompt,
  options: item.options, hintCount: item.hints.length,
});

const RETRY = {
  invalid_option: 'Please choose one of the answers.', empty: 'Write your answer first.', too_long: 'That answer is too long.',
  not_a_number: 'Please write a number.', not_a_fraction: 'Please write a fraction, like 1/2.',
  not_quotient_and_remainder: 'Please write it like "2 remainder 1".', not_a_measurement: 'Please write a number and a unit, like 20 cm.', unknown_unit: 'Please check the unit you wrote.',
};
const PARTIAL = {
  remainder_missing: 'Good start! How many are left over?', unit_missing: 'The number is right. Remember the unit too.',
  not_simplest_form: 'Right! It can be made simpler.', fraction_needed: 'Right value! This one asks for a fraction.',
  not_a_decimal: 'Right value! This one asks for a decimal.', not_a_whole_number: 'Right value! Write it as a whole number.',
};

/** What the learner reads after an answer. Kind words, and a question instead of a label for a likely mix-up. */
function feedbackFor(response, item) {
  if (response.verdict === 'written') {
    const e = latest(response.evaluations || [], 'advisory')?.evaluation;
    const asked = !!response.follow_up_answer;
    const mix = e?.misconception_hypotheses?.[0];
    if (mix) return { message: 'Thank you for explaining. Here is something to think about:', question: byId.get(mix.misconception_id)?.followUp || null, solution: item.solution };
    if (e?.evaluation_status === 'evaluated' && e.rubric_scores.explanation_reasoning >= 1) return { message: 'You explained your idea clearly.', question: null, solution: item.solution };
    return { message: asked ? 'Thank you for telling us more.' : 'Thank you for explaining.', question: null, solution: item.solution };
  }
  const messages = { correct: 'Well done!', partial: PARTIAL[response.reason] || 'Nearly there!', incorrect: 'Not yet. Look at how it works:', skipped: 'That is okay. Look at how it works:' };
  return { message: messages[response.verdict], question: response.misconception_id ? byId.get(response.misconception_id)?.followUp || null : null, solution: item.solution };
}

const publicResponse = (r, item) => ({ itemId: r.item_id, verdict: r.verdict, answer: r.verdict === 'skipped' ? null : r.answer, hintsUsed: r.hints_used, feedback: feedbackFor(r, item), followUp: null });

async function loadSession(actor, sessionId) {
  const session = UUID.test(sessionId) && must(await supabase.from('assessment_sessions').select('*')
    .eq('id', sessionId).eq('learner_id', actor.id).eq('tenant_key', actor.tenantKey).maybeSingle());
  if (!session) throw new ApiError(404, 'check_not_found', 'This check was not found.');
  return session;
}

async function sessionResponses(sessionId) {
  const rows = must(await supabase.from('assessment_responses').select('*').eq('session_id', sessionId).order('answered_at'));
  const written = rows.filter((r) => r.verdict === 'written').map((r) => r.id);
  const evals = written.length ? must(await supabase.from('assessment_evaluations').select('*').in('response_id', written)) : [];
  return rows.map((r) => ({ ...r, evaluations: evals.filter((e) => e.response_id === r.id) }));
}

async function viewSession(session) {
  const [items, responses] = await Promise.all([catalogue.itemsByRef(session.items), sessionResponses(session.id)]);
  const byItem = new Map(items.map((i) => [i.itemId, i]));
  const concept = catalogue.conceptById.get(session.concept_id);
  return {
    id: session.id, status: session.status, purpose: session.purpose,
    title: catalogue.blueprints.blueprints[session.purpose].title,
    hintsAllowed: catalogue.blueprints.blueprints[session.purpose].hintsAllowed,
    concept: { id: session.concept_id, title: concept?.title || session.concept_id },
    items: items.map((i) => ({ ...publicItem(i), hints: i.hints.slice(0, session.hints_used[i.itemId] || 0) })),
    responses: responses.filter((r) => byItem.has(r.item_id)).map((r) => publicResponse(r, byItem.get(r.item_id))),
  };
}

function requireConcept(actor, conceptId) {
  const concept = catalogue.conceptsForGrade(actor.grade).find((c) => c.id === conceptId);
  if (!concept) throw new ApiError(404, 'concept_not_found', 'This skill is not available for your class.');
  return concept;
}

function requireKey(key) {
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(key || '')) throw new ApiError(400, 'idempotency_key_required', 'An Idempotency-Key header is needed.');
  return key;
}

async function startCheck(actor, conceptId, idempotencyKey) {
  requireKey(idempotencyKey);
  const concept = requireConcept(actor, conceptId);
  const find = async () => {
    const mine = () => supabase.from('assessment_sessions').select('*').eq('learner_id', actor.id).eq('tenant_key', actor.tenantKey);
    const same = must(await mine().eq('idempotency_key', idempotencyKey).maybeSingle());
    if (same && same.concept_id !== concept.id) throw new ApiError(409, 'idempotency_key_reused', 'This key was used for a different check.');
    return same || must(await mine().eq('concept_id', concept.id).eq('status', 'in_progress').maybeSingle());
  };
  const existing = await find();
  if (existing) return viewSession(existing);

  const history = await loadHistory({ tenantKey: actor.tenantKey, learnerId: actor.id, conceptId: concept.id });
  const mastery = masteryFrom(history);
  const next = nextStep(mastery, false);
  if (next.code === 'wait') throw new ApiError(409, 'wait_for_memory_check', 'Your memory check opens later.', { at: next.at });
  if (next.code === 'done') throw new ApiError(409, 'already_done', 'You have finished this skill.');

  const blueprint = catalogue.blueprints.blueprints[next.purpose];
  const lastSeen = new Map();
  for (const r of history.responses) lastSeen.set(r.item_id, Math.max(lastSeen.get(r.item_id) || 0, new Date(r.answered_at).getTime()));
  const picked = selectItems({
    items: await catalogue.approvedItems(concept.id), lastSeen, blueprint,
    seed: `${actor.id}:${history.sessions.length}`, repeatAfterDays: catalogue.config.repeatItemAfterDays,
  });
  if (!picked) throw new ApiError(409, 'no_fresh_questions', 'There are no new questions for this skill right now. Please come back later.');

  const { data, error } = await supabase.from('assessment_sessions').insert({
    tenant_key: actor.tenantKey, learner_id: actor.id, concept_id: concept.id, purpose: next.purpose,
    items: picked.map((i) => ({ itemId: i.itemId, version: i.version })),
    blueprint_version: catalogue.blueprints.version, content_version: catalogue.content.version, idempotency_key: idempotencyKey,
  }).select('*').maybeSingle();
  if (error?.code === DUPLICATE) return viewSession(await find()); // two taps at the same moment
  return viewSession(must({ data, error }));
}

async function openItem(actor, sessionId, itemId) {
  const session = await loadSession(actor, sessionId);
  const ref = session.items.find((i) => i.itemId === itemId);
  if (!ref) throw new ApiError(404, 'question_not_found', 'This question is not in this check.');
  const [item] = await catalogue.itemsByRef([ref]);
  return { session, item };
}

async function findResponse(sessionId, itemId) {
  return (await sessionResponses(sessionId)).find((r) => r.item_id === itemId) || null;
}

async function useHint(actor, sessionId, itemId) {
  const { session, item } = await openItem(actor, sessionId, itemId);
  if (session.status !== 'in_progress') throw new ApiError(409, 'check_finished', 'This check is finished.');
  if (!catalogue.blueprints.blueprints[session.purpose].hintsAllowed) throw new ApiError(409, 'no_hints', 'A memory check has no hints.');
  if (await findResponse(sessionId, itemId)) throw new ApiError(409, 'already_answered', 'You have answered this question.');
  const used = Math.min((session.hints_used[itemId] || 0) + 1, item.hints.length);
  must(await supabase.from('assessment_sessions').update({ hints_used: { ...session.hints_used, [itemId]: used } }).eq('id', sessionId).eq('status', 'in_progress'));
  return { itemId, hints: item.hints.slice(0, used), hintCount: item.hints.length };
}

async function saveReading({ actor, session, item, response, text }) {
  const concept = catalogue.conceptById.get(session.concept_id);
  const read = await readExplanation({ slug: concept.slug, question: item.prompt, answerText: text, names: [actor.name] });
  const row = must(await supabase.from('assessment_evaluations').insert({ response_id: response.id, kind: 'advisory', evaluation: read.evaluation, meta: read.meta }).select('*').maybeSingle());
  return { read, response: { ...response, evaluations: [...(response.evaluations || []), row] } };
}

/** The reader's part can fail without losing the learner's answer. */
async function readSafely(args) {
  try {
    return await saveReading(args);
  } catch (err) {
    log('error', { event: 'reading_failed', kind: err.name, dbCode: err.dbCode || null });
    return { read: null, response: args.response };
  }
}

async function answer(actor, sessionId, body, idempotencyKey, correlationId) {
  requireKey(idempotencyKey);
  const { session, item } = await openItem(actor, sessionId, String(body?.itemId || ''));
  const replay = (r) => {
    if (r.idempotency_key !== idempotencyKey) throw new ApiError(409, 'already_answered', 'You have answered this question.');
    return { ...publicResponse(r, item), replayed: true };
  };
  const before = await findResponse(sessionId, item.itemId);
  if (before) return replay(before);
  if (session.status !== 'in_progress') throw new ApiError(409, 'check_finished', 'This check is finished.');

  const hintsUsed = session.hints_used[item.itemId] || 0;
  const skipped = body.skip === true;
  let row;
  if (skipped) row = { answer: null, verdict: 'skipped', score: 0, reason: 'skipped' };
  else if (item.type === 'explain') {
    const { text } = sanitize(body.answer, { names: [actor.name] });
    if (!text) return { itemId: item.itemId, verdict: 'invalid', message: 'Write your idea first.' };
    row = { answer: text, verdict: 'written', score: null, reason: null };
  } else {
    const marked = evaluate(item, body.answer);
    if (marked.verdict === 'invalid') return { itemId: item.itemId, verdict: 'invalid', message: RETRY[marked.reason] || 'Please check your answer.' };
    const said = tidy(body.answer);
    const mis = marked.verdict === 'correct' ? null : item.misconceptions[item.type === 'mcq' ? (item.options.find((o) => o.id === body.answer || tidy(o.text).toLowerCase() === said.toLowerCase())?.id) : said] || null;
    row = { answer: item.type === 'mcq' ? item.options.find((o) => o.id === body.answer)?.text || said : said, verdict: marked.verdict, score: marked.score, reason: marked.reason, misconception_id: mis };
  }

  const { data, error } = await supabase.from('assessment_responses').insert({
    session_id: session.id, tenant_key: session.tenant_key, learner_id: actor.id, concept_id: session.concept_id,
    item_id: item.itemId, item_version: item.version, purpose: session.purpose, dimension: item.dimension, unfamiliar: item.unfamiliar,
    hints_used: hintsUsed, prompted: item.type === 'explain' && hintsUsed > 0, idempotency_key: idempotencyKey, correlation_id: correlationId, ...row,
  }).select('*').maybeSingle();
  if (error?.code === DUPLICATE) return replay(await findResponse(sessionId, item.itemId));
  const saved = must({ data, error });
  if (saved.verdict !== 'written') return publicResponse(saved, item);

  const { read, response } = await readSafely({ actor, session, item, response: saved, text: saved.answer });
  return { ...publicResponse(response, item), followUp: read?.followUp || null };
}

/** One more question after a short explanation. What comes after a prompt is marked as prompted. */
async function tellMore(actor, sessionId, body) {
  const { session, item } = await openItem(actor, sessionId, String(body?.itemId || ''));
  if (session.status !== 'in_progress') throw new ApiError(409, 'check_finished', 'This check is finished.');
  const response = await findResponse(sessionId, item.itemId);
  if (response?.verdict !== 'written') throw new ApiError(409, 'nothing_to_add_to', 'Answer the question first.');
  if (response.follow_up_answer) return publicResponse(response, item);
  const { text } = sanitize(body.answer, { names: [actor.name] });
  if (!text) return { itemId: item.itemId, verdict: 'invalid', message: 'Write your idea first.' };
  must(await supabase.from('assessment_responses').update({ follow_up_answer: text, prompted: true }).eq('id', response.id).is('follow_up_answer', null));
  const next = { ...response, follow_up_answer: text, prompted: true };
  const out = await readSafely({ actor, session, item, response: next, text: `${response.answer} ${text}` });
  return publicResponse(out.response, item);
}

async function finish(actor, sessionId) {
  const session = await loadSession(actor, sessionId);
  if (session.status === 'in_progress') {
    const done = await sessionResponses(sessionId);
    const left = session.items.length - done.length;
    if (left > 0) throw new ApiError(409, 'questions_left', `${left} question${left === 1 ? ' is' : 's are'} left.`, { left });
    must(await supabase.from('assessment_sessions').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', sessionId).eq('status', 'in_progress'));
  }
  const mastery = await refreshMastery({ tenantKey: session.tenant_key, learnerId: actor.id, conceptId: session.concept_id });
  const responses = (await sessionResponses(sessionId)).filter((r) => r.verdict !== 'written');
  return {
    sessionId, purpose: session.purpose, concept: { id: session.concept_id, title: catalogue.conceptById.get(session.concept_id)?.title || session.concept_id },
    marks: { correct: responses.filter((r) => r.verdict === 'correct').length, total: responses.length },
    mastery, next: nextStep(mastery, false),
  };
}

/** Every concept for the learner's class, with where they are on it. */
async function overview({ learner, tenantKey, detail = false }) {
  const [history, ready] = await Promise.all([loadHistory({ tenantKey, learnerId: learner.id }), catalogue.readyConcepts()]);
  const has = new Set(history.sessions.map((s) => s.concept_id));
  const inClass = new Set(catalogue.conceptsForGrade(learner.grade).map((c) => c.id));
  return catalogue.content.concepts.filter((c) => (inClass.has(c.id) && ready.has(c.id)) || has.has(c.id)).map((c) => {
    const mine = { sessions: history.sessions.filter((s) => s.concept_id === c.id), responses: history.responses.filter((r) => r.concept_id === c.id) };
    const mastery = masteryFrom(mine);
    const open = mine.sessions.find((s) => s.status === 'in_progress');
    return {
      id: c.id, title: c.title, description: c.description, subject: c.subject,
      mastery, next: nextStep(mastery, !!open), openSessionId: open?.id || null,
      available: inClass.has(c.id) && (ready.has(c.id) || !!open), // false: old results only, a check cannot start
      ...(detail ? { hypotheses: hypotheses(mine.responses), timeline: timeline(mine) } : {}),
    };
  });
}

const timeline = ({ sessions, responses }) => sessions.filter((s) => s.status === 'completed').map((s) => {
  const rows = responses.filter((r) => r.session_id === s.id);
  const marked = rows.filter((r) => r.verdict !== 'written');
  return {
    sessionId: s.id, purpose: s.purpose, title: catalogue.blueprints.blueprints[s.purpose].title, completedAt: s.completed_at,
    correct: marked.filter((r) => r.verdict === 'correct').length, total: marked.length, withHints: marked.filter((r) => r.hints_used > 0).length,
    written: rows.length - marked.length,
  };
}).reverse();

module.exports = { startCheck, viewSession, loadSession, useHint, answer, tellMore, finish, overview, setEvaluator };
