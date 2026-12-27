// Limits the public website forms, so nobody can flood the team's inbox.
// Kept in memory because the backend runs as one instance.
// The visitor's address comes from a header that a direct caller can fake,
// so there is also a limit for all visitors together.
function publicFormLimit({ perVisitor = 5, overall = 60, windowMs = 10 * 60_000, now = Date.now } = {}) {
  let seen = new Map();
  let total = 0;
  let until = 0;
  return (req, res, next) => {
    const t = now();
    if (t >= until) { seen = new Map(); total = 0; until = t + windowMs; }
    const visitor = String(req.headers['x-forwarded-for'] || req.ip).split(',')[0].trim();
    const count = seen.get(visitor) || 0;
    if (count >= perVisitor || total >= overall) {
      res.set('Retry-After', String(Math.ceil((until - t) / 1000)));
      return res.status(429).json({ error: 'Too many requests. Please try again in a few minutes.' });
    }
    seen.set(visitor, count + 1);
    total += 1;
    return next();
  };
}
module.exports = { publicFormLimit };
