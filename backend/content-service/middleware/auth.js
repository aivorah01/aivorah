// Who is asking. The Firebase token decides the user; role and school come
// from the users table, never from the request. Always enforced.
const crypto = require('crypto');
const firebaseAdmin = require('../services/firebaseAdmin');
const supabase = require('../services/supabase');
const { ApiError, must } = require('../services/errors');
const { wrap } = require('./context');

// Same list as platform-admin-service/middleware/auth.js: keep the two in step.
function adminEmails() {
  return new Set(['kannansaimohan2003@gmail.com', 'preddy6678@gmail.com', 'admin@aivorah.ai', process.env.ADMIN_EMAIL || '', ...(process.env.ADMIN_EMAILS || '').split(',')]
    .map((e) => e.toLowerCase().trim()).filter(Boolean));
}

/** Every stored row belongs to one tenant: a school, or the learner alone when they have no school. */
function tenantOf(user) {
  if (user?.school_id) return `school:${user.school_id}`;
  if (user?.role === 'student' && user.id) return `learner:${user.id}`;
  return null;
}

const requireUser = wrap(async (req, _res, next) => {
  const token = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
  if (!token) throw new ApiError(401, 'sign_in_required', 'Please sign in.');
  if (!firebaseAdmin) throw new ApiError(503, 'auth_not_configured', 'Sign-in is not set up on this server.');
  let decoded;
  try { decoded = await firebaseAdmin.auth().verifyIdToken(token); } catch { throw new ApiError(401, 'sign_in_required', 'Please sign in again.'); }
  const email = String(decoded.email || '').toLowerCase().trim();
  if (!email) throw new ApiError(401, 'sign_in_required', 'Please sign in again.');
  const user = must(await supabase.from('users').select('id, name, email, role, school_id, grade, section, status').eq('email', email).maybeSingle());
  if (!user) throw new ApiError(403, 'no_account', 'No Aivorah account for this sign-in.');
  if (['blocked', 'archived'].includes(user.status)) throw new ApiError(403, 'account_closed', 'This account is not active.');
  req.actor = { ...user, tenantKey: tenantOf(user), platformAdmin: adminEmails().has(email) };
  next();
});

const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.actor.role)) return next(new ApiError(403, 'not_allowed', 'You do not have access to this.'));
  if (!req.actor.tenantKey && req.actor.role !== 'parent') return next(new ApiError(403, 'no_tenant', 'Your account is not linked to a school yet.'));
  return next();
};

const requirePlatformAdmin = (req, _res, next) => next(req.actor.platformAdmin ? undefined : new ApiError(403, 'not_allowed', 'You do not have access to this.'));

// Engines prove themselves with a secret only the server process knows
// (backend/server.js makes a new one at every start).
const digest = (v) => crypto.createHash('sha256').update(String(v || '')).digest();
const isEngine = (req) => !!process.env.ENGINE_SERVICE_TOKEN && crypto.timingSafeEqual(digest(req.get('x-engine-token')), digest(process.env.ENGINE_SERVICE_TOKEN));
const requireEngine = (req, _res, next) => next(isEngine(req) ? undefined : new ApiError(403, 'engines_only', 'You do not have access to this.'));
/** Lets another engine through; runs the given check for everyone else. */
const engineOr = (check) => (req, res, next) => (isEngine(req) ? next() : check(req, res, next));

module.exports = { requireUser, requireRole, requirePlatformAdmin, requireEngine, engineOr, tenantOf };
