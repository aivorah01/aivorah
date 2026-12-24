// /v1: the Assessment Engine's API. Described in docs/openapi.json.
const express = require('express');
const supabase = require('../services/supabase');
const { ApiError, must } = require('../services/errors');
const { wrap, log } = require('../middleware/context');
const { requireUser, requireRole, requirePlatformAdmin, requireEngine } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');
const checks = require('../services/checks');
const reviews = require('../services/reviews');
const { practiceList, practiceDetail } = require('../services/practice');
const { visibleLearners, requireLearner, allRows, UUID } = require('../services/access');
const catalogue = require('../services/catalogue');
const { announce } = require('../services/events');
const { checkItem } = require('../domain/contracts');
const { byId, catalogue: misconceptions } = require('../domain/misconceptions');
const { costOf, providersFromEnv } = require('../llm/providers');
const rubrics = require('../data/rubrics.json');
const report = require('../data/benchmark-report.json');
const gate = require('../data/model-gate.json');

const router = express.Router();
router.use(requireUser, rateLimit({ max: 120 }));

// ------------------------------------------------------------------ learner
const learner = requireRole('student');
const writes = rateLimit({ max: 40 });
const key = (req) => req.get('idempotency-key');

router.get('/concepts', learner, wrap(async (req, res) => {
  res.json({ concepts: await checks.overview({ learner: req.actor, tenantKey: req.actor.tenantKey }) });
}));
// For the Teaching Engine, on behalf of the signed-in learner. It includes
// possible mix-ups, which a learner is never shown, so only an engine may ask.
router.get('/learner-model', requireEngine, learner, wrap(async (req, res) => {
  const concepts = await checks.overview({ learner: req.actor, tenantKey: req.actor.tenantKey, detail: true });
  res.json({
    contract: 'assessment.v1', masteryConfig: catalogue.config.version,
    concepts: concepts.map((c) => ({ id: c.id, mastery: c.mastery, next: c.next, hypotheses: c.hypotheses, timeline: c.timeline })),
  });
}));
router.post('/sessions', learner, writes, wrap(async (req, res) => {
  res.status(201).json(await checks.startCheck(req.actor, String(req.body?.conceptId || ''), key(req)));
}));
router.get('/sessions/:id', learner, wrap(async (req, res) => {
  res.json(await checks.viewSession(await checks.loadSession(req.actor, req.params.id)));
}));
router.post('/sessions/:id/hints', learner, writes, wrap(async (req, res) => {
  res.json(await checks.useHint(req.actor, req.params.id, String(req.body?.itemId || '')));
}));
router.post('/sessions/:id/responses', learner, writes, wrap(async (req, res) => {
  res.json(await checks.answer(req.actor, req.params.id, req.body, key(req), req.correlationId));
}));
router.post('/sessions/:id/follow-up', learner, writes, wrap(async (req, res) => {
  res.json(await checks.tellMore(req.actor, req.params.id, req.body));
}));
router.post('/sessions/:id/complete', learner, writes, wrap(async (req, res) => {
  const result = await checks.finish(req.actor, req.params.id);
  announce(req.actor, result, req.correlationId); // does not hold the learner up
  res.json(result);
}));

// --------------------------------------- parents, teachers and school admins
const adult = requireRole('parent', 'teacher', 'school_admin');
// A teacher or school admin can also be a parent. In their Parent profile the
// page asks with ?as=parent: they then see only their own linked children.
const profile = (req, _res, next) => {
  if (req.query.as === 'parent' && ['teacher', 'school_admin'].includes(req.actor.role)) req.actor = { ...req.actor, role: 'parent' };
  next();
};
const teacher = requireRole('teacher');

router.get('/learners', profile, adult, wrap(async (req, res) => {
  const visible = await visibleLearners(req.actor);
  const results = [];
  for (let i = 0; i < visible.length; i += 100) {
    const ids = visible.slice(i, i + 100).map((l) => l.id);
    results.push(...await allRows(() => supabase.from('assessment_mastery').select('tenant_key, learner_id, concept_id, state, retention_due_at').in('learner_id', ids).order('learner_id').order('concept_id')));
  }
  const learners = visible.map((l) => ({
    id: l.id, name: l.name, grade: l.grade, section: l.section,
    results: results.filter((r) => r.learner_id === l.id && r.tenant_key === (l.school_id ? `school:${l.school_id}` : `learner:${l.id}`))
      .map((r) => ({ conceptId: r.concept_id, state: r.state, memoryCheckAt: r.retention_due_at })),
  }));
  res.json({
    concepts: catalogue.content.concepts.map((c) => ({ id: c.id, title: c.title })),
    // A learner who moved to a class without checks keeps earlier results, and the adults keep seeing them.
    learners: learners.filter((l) => l.results.length || catalogue.conceptsForGrade(l.grade).length),
  });
}));
router.get('/learners/:id', profile, adult, wrap(async (req, res) => {
  const l = await requireLearner(req.actor, req.params.id);
  const concepts = await checks.overview({ learner: l, tenantKey: l.tenantKey, detail: true });
  res.json({ learner: { id: l.id, name: l.name, grade: l.grade, section: l.section }, concepts: concepts.filter((c) => c.mastery.state !== 'not_started') });
}));
// The practice tests in My Learning Paths, for every class and subject.
router.get('/practice/learners', profile, adult, wrap(async (req, res) => {
  res.json(await practiceList(await visibleLearners(req.actor), { compare: req.actor.role !== 'parent' }));
}));
router.get('/practice/learners/:id', profile, adult, wrap(async (req, res) => {
  res.json(await practiceDetail(await requireLearner(req.actor, req.params.id)));
}));
router.get('/reviews', teacher, wrap(async (req, res) => res.json({ reviews: await reviews.listReviews(req.actor) })));
router.post('/reviews/:id', teacher, writes, wrap(async (req, res) => res.json(await reviews.saveReview(req.actor, req.params.id, req.body))));

// ----------------------------------------------------------- platform admin
const admin = express.Router();
router.use('/admin', requirePlatformAdmin, admin);

admin.get('/items', wrap(async (_req, res) => {
  const rows = await allRows(() => supabase.from('assessment_items').select('*').order('item_id').order('version'));
  res.json({ concepts: catalogue.content.concepts.map((c) => ({ id: c.id, title: c.title, microSkills: c.microSkills })), items: rows.map(catalogue.toItem) });
}));

const STATUSES = ['approved', 'rejected', 'retired'];
admin.post('/items/review', wrap(async (req, res) => {
  const { items, status } = req.body || {};
  const valid = Array.isArray(items) && items.length > 0 && items.length <= 200 && items.every((i) => typeof i?.itemId === 'string' && Number.isInteger(i.version));
  if (!valid || !STATUSES.includes(status) || new Set(items.map((i) => i.itemId)).size !== items.length) throw new ApiError(400, 'bad_request', 'Choose questions and a decision.');
  const changed = must(await supabase.rpc('assessment_review_items', { p_items: items.map((i) => ({ itemId: i.itemId, version: i.version })), p_status: status, p_actor: req.actor.id, p_correlation: req.correlationId }));
  res.json({ changed });
}));

// A corrected question is a new version, never a change to one learners have answered.
admin.post('/items', wrap(async (req, res) => {
  const b = req.body || {};
  const item = {
    itemId: b.itemId, conceptId: b.conceptId, microSkillId: b.microSkillId, type: b.type, dimension: b.dimension, unfamiliar: b.unfamiliar === true,
    difficulty: [1, 2, 3].includes(b.difficulty) ? b.difficulty : 1, prompt: b.prompt, options: b.type === 'mcq' ? b.options : null, answer: b.answer || {},
    hints: b.hints || [], misconceptions: b.misconceptions || {}, solution: b.solution, provenance: b.provenance,
  };
  const older = typeof item.itemId === 'string' ? must(await supabase.from('assessment_items').select('version').eq('item_id', item.itemId).order('version', { ascending: false }).limit(1)) : [];
  item.version = (older[0]?.version || 0) + 1;
  const problems = checkItem(item, catalogue.content, byId);
  if (problems.length) throw new ApiError(400, 'question_not_valid', 'This question is not ready to save.', { problems });
  must(await supabase.from('assessment_items').insert({
    item_id: item.itemId, version: item.version, concept_id: item.conceptId, micro_skill_id: item.microSkillId, type: item.type, dimension: item.dimension,
    unfamiliar: item.unfamiliar, difficulty: item.difficulty, prompt: item.prompt, options: item.options, answer: item.answer, hints: item.hints,
    misconceptions: item.misconceptions, solution: item.solution, provenance: item.provenance, review_status: 'in_review',
  }));
  must(await supabase.from('assessment_audit').insert({ actor_id: req.actor.id, action: 'item_added', details: { itemId: item.itemId, version: item.version }, correlation_id: req.correlationId }));
  res.status(201).json({ itemId: item.itemId, version: item.version, reviewStatus: 'in_review' });
}));

admin.get('/library', (_req, res) => res.json({
  content: catalogue.content, misconceptions, rubrics, blueprints: catalogue.blueprints, masteryConfig: catalogue.config,
}));
admin.get('/kpis', wrap(async (req, res) => {
  const days = Math.min(365, Math.max(1, Number.parseInt(req.query.days, 10) || 30));
  const kpis = must(await supabase.rpc('assessment_kpis', { p_days: days }));
  // No AI reading: it cost nothing. AI readings without a known price: the cost is not known.
  res.json({ days, kpis: { ...kpis, byConcept: kpis.byConcept.map((x) => ({ ...x, title: catalogue.conceptById.get(x.conceptId)?.title || x.conceptId })), cost: { usd: kpis.aiReadings.total ? costOf(kpis.aiReadings.tokens) : 0 } } });
}));
// How the readers and the mastery rules did on made-up cases, and which models may be used.
admin.get('/benchmark', (_req, res) => res.json({ ...report, gate: { approved: gate.approved, note: gate.note }, reader: providersFromEnv().map((p) => p.modelId) }));

// Erases everything the engine holds about one learner.
admin.delete('/learners/:id/evidence', wrap(async (req, res) => {
  if (!UUID.test(req.params.id)) throw new ApiError(404, 'learner_not_found', 'Student not found.');
  must(await supabase.from('assessment_mastery').delete().eq('learner_id', req.params.id));
  must(await supabase.from('assessment_sessions').delete().eq('learner_id', req.params.id)); // answers and readings go with it
  must(await supabase.from('assessment_audit').insert({ actor_id: req.actor.id, action: 'evidence_erased', details: { learnerId: req.params.id }, correlation_id: req.correlationId }));
  log('info', { event: 'evidence_erased', correlationId: req.correlationId });
  res.json({ erased: true });
}));

module.exports = router;
