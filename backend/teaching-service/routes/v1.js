// /v1: the Teaching Engine's API. Described in docs/openapi.json.
const express = require('express');
const supabase = require('../services/supabase');
const { ApiError, must } = require('../services/errors');
const { wrap, log } = require('../middleware/context');
const { requireUser, requireRole, requirePlatformAdmin, requireEngine } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');
const lessons = require('../services/lessons');
const { checkEvent } = require('../domain/events');

const router = express.Router();
const ctx = (req) => ({ authorization: req.get('authorization'), correlationId: req.correlationId });
const key = (req) => req.get('idempotency-key');

// Events from other engines, delivered by the registry.
router.post('/events', requireEngine, wrap(async (req, res) => {
  const problems = checkEvent(req.body);
  if (problems.length) throw new ApiError(400, 'event_not_valid', 'This event is not valid.', { problems });
  res.json(await lessons.onCheckCompleted(req.body));
}));

router.use(requireUser, rateLimit({ max: 120 }));
const learner = requireRole('student');
const writes = rateLimit({ max: 60 });

router.get('/path', learner, wrap(async (req, res) => res.json(await lessons.path(req.actor, ctx(req)))));
router.post('/sessions', learner, writes, wrap(async (req, res) => res.status(201).json(await lessons.start(req.actor, String(req.body?.conceptId || ''), key(req), ctx(req)))));
router.get('/sessions/:id', learner, wrap(async (req, res) => res.json(await lessons.view(await lessons.sessionOf(req.actor, req.params.id), ctx(req)))));
router.post('/sessions/:id/hints', learner, writes, wrap(async (req, res) => res.json(await lessons.hint(req.actor, req.params.id, String(req.body?.practiceId || ''), ctx(req)))));
router.post('/sessions/:id/answers', learner, writes, wrap(async (req, res) => res.json(await lessons.answer(req.actor, req.params.id, req.body, key(req), ctx(req)))));
router.post('/sessions/:id/complete', learner, writes, wrap(async (req, res) => res.json(await lessons.complete(req.actor, req.params.id, ctx(req)))));

router.get('/learners/:id', requireRole('parent', 'teacher', 'school_admin'), wrap(async (req, res) => {
  if (!lessons.UUID.test(req.params.id)) throw new ApiError(404, 'learner_not_found', 'Student not found.');
  res.json(await lessons.historyFor(req.params.id, req.query.as === 'parent', ctx(req)));
}));

const admin = express.Router();
router.use('/admin', requirePlatformAdmin, admin);
admin.get('/kpis', wrap(async (req, res) => {
  const days = Math.min(365, Math.max(1, Number.parseInt(req.query.days, 10) || 30));
  res.json({ days, kpis: must(await supabase.rpc('teaching_kpis', { p_days: days })) });
}));
// Erases everything the engine holds about one learner.
admin.delete('/learners/:id/lessons', wrap(async (req, res) => {
  if (!lessons.UUID.test(req.params.id)) throw new ApiError(404, 'learner_not_found', 'Student not found.');
  must(await supabase.from('teaching_sessions').delete().eq('learner_id', req.params.id)); // attempts go with it
  log('info', { event: 'lessons_erased', correlationId: req.correlationId, by: req.actor.id });
  res.json({ erased: true });
}));

module.exports = router;
