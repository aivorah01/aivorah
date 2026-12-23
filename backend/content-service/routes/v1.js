// /v1: the Content Engine's API. Described in docs/openapi.json.
const express = require('express');
const { wrap } = require('../middleware/context');
const { requireUser, requirePlatformAdmin, requireEngine, engineOr } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');
const content = require('../services/content');

const router = express.Router();
const people = rateLimit({ max: 120 });
// Another engine, or anyone signed in.
const reader = [engineOr(requireUser), engineOr(people)];

router.get('/content', reader, wrap(async (_req, res) => res.json(await content.activeRelease())));
router.get('/concepts/:id', reader, wrap(async (req, res) => res.json(await content.concept(req.params.id))));
router.get('/chapters', reader, wrap(async (_req, res) => res.json({ chapters: await content.chapters() })));
router.get('/lessons', reader, wrap(async (req, res) => res.json({ lessons: await content.lessons({ conceptId: req.query.conceptId && String(req.query.conceptId) }) })));
// Holds the answers, so only an engine may read it. Students get lessons from the Teaching Engine.
router.get('/lessons/:id', requireEngine, wrap(async (req, res) => res.json(await content.lesson(req.params.id, Number.parseInt(req.query.version, 10) || null))));

const admin = express.Router();
router.use('/admin', requireUser, people, requirePlatformAdmin, admin);
admin.get('/overview', wrap(async (_req, res) => res.json(await content.overview())));
admin.post('/lessons/review', wrap(async (req, res) => res.json({ changed: await content.reviewLessons(req.actor, req.body || {}, req.correlationId) })));
admin.post('/lessons', wrap(async (req, res) => res.status(201).json(await content.addLesson(req.actor, req.body, req.correlationId))));
admin.post('/releases', wrap(async (req, res) => res.status(201).json(await content.publish(req.actor, req.body, req.correlationId))));
admin.post('/releases/review', wrap(async (req, res) => res.json(await content.reviewRelease(req.actor, req.body?.status, req.correlationId))));
admin.post('/chapters', wrap(async (req, res) => res.status(201).json(await content.addChapter(req.actor, req.body, req.correlationId))));
admin.post('/chapters/:id/review', wrap(async (req, res) => res.json(await content.reviewChapter(req.actor, req.params.id, req.body?.status, req.correlationId))));

module.exports = router;
