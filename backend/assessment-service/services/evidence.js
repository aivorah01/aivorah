// Turns stored answers and teacher reviews into evidence, and evidence into mastery.
const supabase = require('./supabase');
const { must } = require('./errors');
const { allRows } = require('./access');
const { computeMastery } = require('../domain/mastery');
const { checkMastery } = require('../domain/contracts');
const { rankHypotheses } = require('../domain/misconceptions');
const { config } = require('./catalogue');

const latest = (list, kind) => list.filter((e) => e.kind === kind).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0] || null;

/** Everything stored for one learner (one concept, or all) inside one tenant. */
async function loadHistory({ tenantKey, learnerId, conceptId = null }) {
  if (!tenantKey) throw new Error('tenantKey is required');
  const mine = (table, order) => () => {
    let q = supabase.from(table).select('*').eq('tenant_key', tenantKey).eq('learner_id', learnerId);
    if (conceptId) q = q.eq('concept_id', conceptId);
    return q.order(order).order('id');
  };
  const [sessions, responses] = await Promise.all([allRows(mine('assessment_sessions', 'created_at')), allRows(mine('assessment_responses', 'answered_at'))]);
  const written = responses.filter((r) => r.verdict === 'written').map((r) => r.id);
  const evaluations = [];
  for (let i = 0; i < written.length; i += 100) {
    evaluations.push(...must(await supabase.from('assessment_evaluations').select('*').in('response_id', written.slice(i, i + 100))));
  }
  const byResponse = new Map();
  for (const e of evaluations) byResponse.set(e.response_id, [...(byResponse.get(e.response_id) || []), e]);
  return { sessions, responses: responses.map((r) => ({ ...r, evaluations: byResponse.get(r.id) || [] })) };
}

/** Only finished checks count. An explanation counts only once a teacher has scored it. */
function toEvidence({ sessions, responses }) {
  const finished = new Set(sessions.filter((s) => s.status === 'completed').map((s) => s.id));
  const out = [];
  for (const r of responses) {
    if (!finished.has(r.session_id)) continue;
    const base = { itemId: r.item_id, sessionId: r.session_id, purpose: r.purpose, dimension: r.dimension, unfamiliar: r.unfamiliar, hintsUsed: r.hints_used, prompted: r.prompted, at: r.answered_at };
    if (r.verdict !== 'written') { out.push({ ...base, source: 'objective', score: Number(r.score) }); continue; }
    const review = latest(r.evaluations, 'teacher')?.evaluation;
    if (typeof review?.score === 'number') out.push({ ...base, source: 'teacher', score: review.score, prompted: r.prompted || r.hints_used > 0 });
  }
  return out;
}

/** Hypotheses from recent work only, so an old slip fades away. */
function hypotheses(allResponses) {
  const responses = allResponses.slice(-24);
  const signals = [];
  for (const r of responses) {
    if (r.misconception_id) signals.push({ id: r.misconception_id, confidence: 0.5, itemId: r.item_id });
    const review = latest(r.evaluations, 'teacher')?.evaluation;
    const top = latest(r.evaluations, 'advisory')?.evaluation.misconception_hypotheses?.[0];
    if (top && review?.misconceptionConfirmed !== false) signals.push({ id: top.misconception_id, confidence: review?.misconceptionConfirmed ? 0.85 : Math.min(top.confidence, 0.6), itemId: r.item_id });
  }
  return rankHypotheses(signals);
}

function masteryFrom(history, now = new Date()) {
  const result = computeMastery(toEvidence(history), config, now);
  const bad = checkMastery(result);
  if (bad.length) throw new Error(`Mastery result breaks its contract: ${bad.join('; ')}`);
  return result;
}

/** Works the result out again from the evidence and saves it. Safe to repeat. */
async function refreshMastery({ tenantKey, learnerId, conceptId }) {
  const result = masteryFrom(await loadHistory({ tenantKey, learnerId, conceptId }));
  must(await supabase.from('assessment_mastery').upsert({
    tenant_key: tenantKey, learner_id: learnerId, concept_id: conceptId, state: result.state, result,
    config_version: result.configVersion, retention_due_at: result.retentionDueAt, computed_at: new Date().toISOString(),
  }, { onConflict: 'tenant_key,learner_id,concept_id' }));
  return result;
}

/** What the learner can do next on this concept. */
function nextStep(mastery, hasOpenCheck) {
  if (hasOpenCheck) return { code: 'continue', purpose: null };
  switch (mastery.state) {
    case 'not_started': return { code: 'first_check', purpose: 'diagnostic' };
    case 'provisional_mastery': return mastery.retentionDue ? { code: 'memory_check', purpose: 'retention' } : { code: 'wait', purpose: null, at: mastery.retentionDueAt };
    case 'retained_mastery': return { code: 'done', purpose: null };
    default: return { code: 'next_check', purpose: 'check' };
  }
}

module.exports = { loadHistory, masteryFrom, refreshMastery, hypotheses, nextStep, latest };
