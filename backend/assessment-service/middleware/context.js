// Correlation id, structured logs and error replies. Logs hold the route
// pattern, status, time and role: never a name, email, answer or full address.
const crypto = require('crypto');
const { ApiError } = require('../services/errors');

const log = (level, fields) => console[level === 'error' ? 'error' : 'log'](JSON.stringify({ at: new Date().toISOString(), level, engine: 'assessment', ...fields }));

function context(req, res, next) {
  const given = req.get('x-correlation-id');
  req.correlationId = /^[A-Za-z0-9_-]{8,64}$/.test(given || '') ? given : crypto.randomUUID();
  res.set('x-correlation-id', req.correlationId);
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    if (!req.route || req.route.path === '/health') return; // the app's keep-awake pings
    log(res.statusCode >= 500 ? 'error' : 'info', {
      event: 'request', correlationId: req.correlationId, method: req.method, route: `${req.baseUrl}${req.route.path}`,
      status: res.statusCode, ms: Math.round(Number(process.hrtime.bigint() - started) / 1e6), role: req.actor?.role || null,
    });
  });
  next();
}

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// eslint-disable-next-line no-unused-vars
function errors(err, req, res, _next) {
  if (err instanceof ApiError) return res.status(err.status).json({ error: err.message, code: err.code, correlationId: req.correlationId, ...err.extra });
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return res.status(400).json({ error: 'That request could not be read.', code: 'bad_request', correlationId: req.correlationId });
  // The database's own message can quote stored values, so only its code is logged.
  log('error', { event: 'failure', correlationId: req.correlationId, kind: err.name, dbCode: err.dbCode || null, stack: err.dbCode ? undefined : String(err.stack || '').split('\n').slice(1, 4).map((s) => s.trim()) });
  return res.status(500).json({ error: 'Something went wrong. Please try again.', code: 'internal', correlationId: req.correlationId });
}

module.exports = { context, wrap, errors, log };
