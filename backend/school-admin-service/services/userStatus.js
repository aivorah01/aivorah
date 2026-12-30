/**
 * Shared by routes/teachers.js and routes/parents.js — "Invited" is never
 * stored, it's derived from mustChangePassword in user_preferences, the same
 * signal the real login flow uses.
 */
const supabase = require('./supabase');

async function deriveStatusMap(emails) {
  const map = new Map();
  if (!emails.length) return map;
  const [{ data, error }, { data: people }] = await Promise.all([
    supabase.from('user_preferences').select('user_email, data').in('user_email', emails),
    supabase.from('users').select('email, last_active_at').in('email', emails),
  ]);
  if (error) throw error;
  // Someone who has used Aivorah is active, even when the first-password flag was never cleared
  // (Google sign-in, or an account made before that flag existed).
  const used = new Set((people || []).filter((p) => p.last_active_at).map((p) => p.email));
  for (const row of data || []) map.set(row.user_email, row.data?.mustChangePassword !== false && !used.has(row.user_email));
  for (const email of used) map.set(email, false);
  return map;
}

function displayStatus(dbStatus, mustChangePassword) {
  if (dbStatus === 'inactive') return 'inactive';
  if (dbStatus === 'archived') return 'archived';
  return mustChangePassword ? 'invited' : 'active';
}

module.exports = { deriveStatusMap, displayStatus };
