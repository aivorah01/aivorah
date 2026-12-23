const firebaseAdmin = require('../services/firebaseAdmin');

const clean = (v) => String(v || '').toLowerCase().trim();

// Runs for every /parent/:parentEmail route: only the parent who is signed in
// with that email may use it. Always enforced (AUTH_ENFORCE does not apply),
// because these routes return and reset children's passwords.
async function requireParentSelf(req, res, next, parentEmail) {
  const match = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!match) return res.status(401).json({ error: 'Sign in required' });
  if (!firebaseAdmin) return res.status(500).json({ error: 'Auth is not configured on this server' });
  let decoded;
  try {
    decoded = await firebaseAdmin.auth().verifyIdToken(match[1]);
  } catch {
    return res.status(401).json({ error: 'Sign in required' });
  }
  const email = clean(decoded.email);
  if (!email || email !== clean(parentEmail)) {
    return res.status(403).json({ error: 'You can only see your own children' });
  }
  next();
}

module.exports = { requireParentSelf };
