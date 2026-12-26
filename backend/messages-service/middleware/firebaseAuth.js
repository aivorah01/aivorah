const firebaseAdmin = require('../services/firebaseAdmin');
const supabase = require('../services/supabase');
const { keepFor } = require('../../shared/keepFor');

// An open app calls every few seconds; who the person is does not change that fast.
const people = keepFor(90_000);

// Identity comes only from a verified Firebase ID token, never from query/body params.
async function requireUser(req, res, next) {
  const match = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!match) return res.status(401).json({ error: 'Missing or malformed Authorization header' });
  if (!firebaseAdmin) return res.status(503).json({ error: 'Auth is not configured on this server' });

  let decoded;
  try {
    decoded = await firebaseAdmin.auth().verifyIdToken(match[1]);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  if (!decoded.email) return res.status(401).json({ error: 'Token has no email claim' });

  const email = decoded.email.toLowerCase();
  let user;
  try {
    user = await people.get(email, async () => {
      const { data, error } = await supabase
        .from('users').select('id, role').eq('email', email).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    });
  } catch {
    return res.status(500).json({ error: 'Could not resolve user' });
  }
  if (!user) return res.status(403).json({ error: 'No account found for this identity' });

  req.auth = { uid: decoded.uid, email, userId: user.id, role: user.role };
  next();
}

module.exports = { requireUser, __reset: people.clear };
