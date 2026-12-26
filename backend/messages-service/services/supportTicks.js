/**
 * Ticks on support messages: sent, delivered (the other side's app is open, or
 * was opened since) and seen (they opened the ticket).
 *
 * The app calls /notifications every 8 s while it is open (less often when many
 * people are online, see pollPace.js); that is what "online"
 * means here. Kept in memory: the backend runs as one instance. After a restart
 * everyone counts as newly online, which only costs one extra update each.
 */
const supabase = require('./supabase');
const { currentPaceMs } = require('./pollPace');
const { getAllowedAdminEmails } = require('../../platform-admin-service/middleware/auth');

const ONLINE_MS = 20000;
const TEAM = 'team';
const lastCall = new Map(); // user id, or TEAM -> time of the last call

const isOnline = (who) => Date.now() - (lastCall.get(who) || 0) < Math.max(ONLINE_MS, currentPaceMs() * 2);

async function run(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

/** Everything waiting for this reader (a user id, or TEAM) has now reached them. */
async function markDelivered(reader) {
  let ids = null;
  if (reader !== TEAM) {
    ids = (await run(supabase.from('support_tickets').select('id').eq('user_id', reader))).map((t) => t.id);
    if (!ids.length) return;
  }
  let q = supabase.from('support_ticket_messages').update({ delivered_at: new Date().toISOString() })
    .eq('author', reader === TEAM ? 'user' : 'team').is('delivered_at', null);
  if (ids) q = q.in('ticket_id', ids);
  await run(q);
}

/** The reader's app just called us. Only the first call after being away touches the database. */
async function cameOnline(reader) {
  const wasOnline = isOnline(reader);
  lastCall.set(reader, Date.now());
  if (wasOnline) return;
  try {
    await markDelivered(reader);
  } catch (err) {
    lastCall.delete(reader); // try again on their next call
    console.error('[support] could not mark messages delivered:', err.message);
  }
}

/** A signed-in person's app is open. Aivorah team members also count as the team. */
async function personOnline({ userId, email }) {
  await Promise.all([cameOnline(userId), ...(getAllowedAdminEmails().has(email) ? [cameOnline(TEAM)] : [])]);
}

/** Called after a message is saved, so one sent to somebody online is delivered at once. */
async function messageSaved(reader) {
  if (!isOnline(reader)) return;
  try { await markDelivered(reader); } catch (err) {
    lastCall.delete(reader);
    console.error('[support] could not mark a message delivered:', err.message);
  }
}

/** The reader opened this ticket: the other side's messages in it are seen. */
async function markSeen(ticketId, reader) {
  await run(supabase.from('support_ticket_messages').update({ seen_at: new Date().toISOString() })
    .eq('ticket_id', ticketId).eq('author', reader === TEAM ? 'user' : 'team').is('seen_at', null));
}

module.exports = { TEAM, ONLINE_MS, cameOnline, personOnline, messageSaved, markSeen, __reset: () => lastCall.clear() };
