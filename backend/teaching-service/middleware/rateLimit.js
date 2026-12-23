// A simple per-person limit. Kept in memory because the backend runs as one instance.
const { ApiError } = require('../services/errors');

function rateLimit({ max, windowMs = 60_000, now = Date.now }) {
  const seen = new Map();
  return (req, res, next) => {
    const t = now();
    if (seen.size > 5000) for (const [k, v] of seen) if (v.until <= t) seen.delete(k);
    let entry = seen.get(req.actor.id);
    if (!entry || entry.until <= t) { entry = { count: 0, until: t + windowMs }; seen.set(req.actor.id, entry); }
    entry.count += 1;
    if (entry.count <= max) return next();
    res.set('Retry-After', String(Math.ceil((entry.until - t) / 1000)));
    return next(new ApiError(429, 'slow_down', 'Please wait a moment and try again.'));
  };
}
module.exports = { rateLimit };
