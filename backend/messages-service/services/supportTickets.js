/** Help Center tickets and their replies (support_tickets, aivorah-db migrations 0042 and 0043). */
const supabase = require('./supabase');
const { sendPush } = require('./push');
const { pushToUser } = require('./realtime');
const ticks = require('./supportTicks');

const AIVORAH_EMAIL = 'system@aivorah.com';
const STATUSES = ['open', 'answered', 'closed'];
const TICKET = 'id, number, user_id, subject, status, created_at, updated_at';

async function run(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

const toMessage = (m, admin) => ({
  id: m.id, from: m.author, body: m.body, createdAt: m.created_at,
  deliveredAt: m.delivered_at || m.seen_at || null, seenAt: m.seen_at || null,
  ...(admin && m.author === 'team' ? { teamEmail: m.team_email } : {}),
});

async function withMessages(tickets, { admin = false } = {}) {
  if (!tickets.length) return [];
  const ids = tickets.map((t) => t.id);
  const messages = await run(supabase.from('support_ticket_messages')
    .select('id, ticket_id, author, team_email, body, created_at, delivered_at, seen_at').in('ticket_id', ids).order('created_at').limit(1000));
  const people = admin
    ? await run(supabase.from('users').select('id, name, email, role, school').in('id', [...new Set(tickets.map((t) => t.user_id))]))
    : [];
  return tickets.map((t) => {
    const who = people.find((p) => p.id === t.user_id);
    return {
      id: t.id, number: Number(t.number), subject: t.subject, status: t.status, createdAt: t.created_at, updatedAt: t.updated_at,
      messages: messages.filter((m) => m.ticket_id === t.id).map((m) => toMessage(m, admin)),
      ...(admin ? { user: { name: who?.name || '', email: who?.email || '', role: who?.role || '', school: who?.school || '' } } : {}),
    };
  });
}

async function createTicket(userId, { subject, message }) {
  const ticket = await run(supabase.from('support_tickets').insert({ user_id: userId, subject }).select(TICKET).single());
  try {
    await run(supabase.from('support_ticket_messages').insert({ ticket_id: ticket.id, author: 'user', body: message }));
  } catch (err) {
    await supabase.from('support_tickets').delete().eq('id', ticket.id); // never keep an empty ticket
    throw err;
  }
  await ticks.messageSaved(ticks.TEAM);
  return (await withMessages([ticket]))[0];
}

async function listForUser(userId) {
  return withMessages(await run(supabase.from('support_tickets').select(TICKET)
    .eq('user_id', userId).order('updated_at', { ascending: false }).limit(50)));
}

async function listForTeam(status) {
  let q = supabase.from('support_tickets').select(TICKET);
  if (status) q = q.eq('status', status);
  return withMessages(await run(q.order('updated_at', { ascending: false }).limit(100)), { admin: true });
}

/** The ticket, or null when it does not exist or is not this user's. Pass userId null for the team. */
async function findTicket(id, userId) {
  let q = supabase.from('support_tickets').select(TICKET).eq('id', id);
  if (userId) q = q.eq('user_id', userId);
  return run(q.maybeSingle());
}

async function setStatus(ticket, status) {
  return run(supabase.from('support_tickets').update({ status, updated_at: new Date().toISOString() })
    .eq('id', ticket.id).select(TICKET).single());
}

async function addMessage(ticket, { author, body, teamEmail = null }) {
  await run(supabase.from('support_ticket_messages').insert({ ticket_id: ticket.id, author, body, team_email: teamEmail }));
  await ticks.messageSaved(author === 'team' ? ticket.user_id : ticks.TEAM);
  return setStatus(ticket, author === 'team' ? 'answered' : 'open');
}

/** Tells the person in their bell, Messages and phone. A failure never undoes the saved reply. */
async function notifyReply(ticket, body) {
  try {
    const user = await run(supabase.from('users').select('name, email').eq('id', ticket.user_id).maybeSingle());
    if (!user?.email) return;
    const title = `Support replied to ticket #${ticket.number}`;
    await run(supabase.from('messages').insert({
      sender_email: AIVORAH_EMAIL, sender_name: 'Aivorah', sender_role: 'teacher',
      recipient_email: user.email, recipient_name: user.name || user.email,
      content: `${title} (${ticket.subject}):\n\n${body}\n\nTo answer, open Help Center and choose My tickets.`,
    }));
    pushToUser(user.email, { type: 'message' });
    sendPush(user.email, { title, body: body.slice(0, 140), data: { type: 'message', senderEmail: AIVORAH_EMAIL } }).catch(() => {});
  } catch (err) {
    console.error('[support] could not notify about a reply:', err.message);
  }
}

module.exports = { STATUSES, withMessages, createTicket, listForUser, listForTeam, findTicket, setStatus, addMessage, notifyReply };
