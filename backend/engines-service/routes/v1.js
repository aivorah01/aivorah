// /v1: the engine registry and gateway. Described in docs/openapi.json.
const express = require('express');
const { ApiError } = require('../services/errors');
const { wrap } = require('../middleware/context');
const { requireUser, requirePlatformAdmin, requireEngine } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');
const registry = require('../services/registry');
const gateway = require('../services/gateway');
const events = require('../services/events');

const router = express.Router();

// The gateway. Sign-in is checked by the engine itself, which gets the caller's own token.
router.all('/route/:engine/*', wrap(async (req, res) => {
  if (!['GET', 'POST', 'DELETE'].includes(req.method)) throw new ApiError(405, 'method_not_allowed', 'Not found');
  const path = req.url.slice(`/route/${req.params.engine}`.length);
  if (/(?:^|\/)\.{1,2}(?:\/|$)|\\|%2e|%2f|%5c/i.test(path.split('?')[0])) throw new ApiError(400, 'bad_request', 'That address is not valid.');
  const out = await gateway.send({ engineId: req.params.engine, path, method: req.method, headers: req.headers, body: req.method === 'GET' ? undefined : req.body, correlationId: req.correlationId });
  if (out.retryAfter) res.set('Retry-After', out.retryAfter);
  res.status(out.status).set('Content-Type', out.type || 'application/json').send(out.text);
}));

router.post('/events', requireEngine, wrap(async (req, res) => res.status(202).json(await events.publish(req.body, req.correlationId))));

const admin = express.Router();
router.use('/admin', requireUser, rateLimit({ max: 60 }), requirePlatformAdmin, admin);
admin.get('/engines', wrap(async (_req, res) => res.json({ engines: await registry.list(), events: await events.recent() })));
admin.post('/engines', wrap(async (req, res) => res.status(201).json(await registry.register(req.actor, req.body || {}, req.correlationId))));
admin.post('/engines/:id/activate', wrap(async (req, res) => res.json(await registry.activate(req.actor, req.params.id, req.correlationId))));
admin.post('/engines/:id/disable', wrap(async (req, res) => res.json(await registry.disable(req.actor, req.params.id, req.correlationId))));
admin.post('/events/retry', wrap(async (req, res) => res.json(await events.retryWaiting(req.correlationId))));

module.exports = router;
