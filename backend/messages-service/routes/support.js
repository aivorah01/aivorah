/**
 * Help Center tickets. Everyone signed in sees and answers their own tickets;
 * the Aivorah team (the platform-admin allowlist) sees and answers all of them.
 */
const express = require('express');
const { requireUser } = require('../middleware/firebaseAuth');
const { requireAdmin } = require('../../platform-admin-service/middleware/auth');
const svc = require('../services/supportTickets');
const ticks = require('../services/supportTicks');

const router = express.Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const NOT_FOUND = { error: 'Ticket not found' };

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    console.error(`[support] ${req.method} ${req.route?.path}:`, err.message);
    res.status(500).json({ error: 'Support is not available right now. Please try again.' });
  }
};

function readBody(req, res) {
  const message = text(req.body?.message);
  if (!message) { res.status(400).json({ error: 'message is required' }); return null; }
  if (message.length > 5000) { res.status(400).json({ error: 'Please keep the message under 5000 characters.' }); return null; }
  return message;
}

// ── The person who asked ────────────────────────────────
router.get('/tickets', requireUser, handle(async (req, res) => {
  await ticks.personOnline(req.auth);
  res.json({ tickets: await svc.listForUser(req.auth.userId) });
}));

router.post('/tickets', requireUser, handle(async (req, res) => {
  const subject = text(req.body?.subject);
  if (!subject) return res.status(400).json({ error: 'subject is required' });
  if (subject.length > 200) return res.status(400).json({ error: 'Please keep the subject under 200 characters.' });
  const message = readBody(req, res);
  if (!message) return undefined;
  return res.status(201).json({ ticket: await svc.createTicket(req.auth.userId, { subject, message }) });
}));

const ownTicket = (req) => (UUID_RE.test(req.params.id) ? svc.findTicket(req.params.id, req.auth.userId) : null);

router.post('/tickets/:id/messages', requireUser, handle(async (req, res) => {
  const message = readBody(req, res);
  if (!message) return undefined;
  const ticket = await ownTicket(req);
  if (!ticket) return res.status(404).json(NOT_FOUND);
  const updated = await svc.addMessage(ticket, { author: 'user', body: message });
  return res.status(201).json({ ticket: (await svc.withMessages([updated]))[0] });
}));

// The person has the ticket open: the team's replies in it are seen (green ticks).
router.post('/tickets/:id/seen', requireUser, handle(async (req, res) => {
  const ticket = await ownTicket(req);
  if (!ticket) return res.status(404).json(NOT_FOUND);
  await ticks.markSeen(ticket.id, ticket.user_id);
  return res.json({ ok: true });
}));

router.post('/tickets/:id/close', requireUser, handle(async (req, res) => {
  const ticket = await ownTicket(req);
  if (!ticket) return res.status(404).json(NOT_FOUND);
  return res.json({ ticket: (await svc.withMessages([await svc.setStatus(ticket, 'closed')]))[0] });
}));

// ── The Aivorah team ────────────────────────────────────
router.get('/admin/tickets', requireAdmin, handle(async (req, res) => {
  await ticks.cameOnline(ticks.TEAM);
  const status = text(req.query.status);
  if (status && !svc.STATUSES.includes(status)) return res.status(400).json({ error: 'Unknown status' });
  return res.json({ tickets: await svc.listForTeam(status || null) });
}));

const anyTicket = (req) => (UUID_RE.test(req.params.id) ? svc.findTicket(req.params.id, null) : null);

router.post('/admin/tickets/:id/messages', requireAdmin, handle(async (req, res) => {
  const message = readBody(req, res);
  if (!message) return undefined;
  const ticket = await anyTicket(req);
  if (!ticket) return res.status(404).json(NOT_FOUND);
  const updated = await svc.addMessage(ticket, { author: 'team', body: message, teamEmail: req.adminEmail });
  await svc.notifyReply(ticket, message);
  return res.status(201).json({ ticket: (await svc.withMessages([updated], { admin: true }))[0] });
}));

router.post('/admin/tickets/:id/seen', requireAdmin, handle(async (req, res) => {
  const ticket = await anyTicket(req);
  if (!ticket) return res.status(404).json(NOT_FOUND);
  await ticks.markSeen(ticket.id, ticks.TEAM);
  return res.json({ ok: true });
}));

router.post('/admin/tickets/:id/status', requireAdmin, handle(async (req, res) => {
  const status = text(req.body?.status);
  if (!svc.STATUSES.includes(status)) return res.status(400).json({ error: 'Unknown status' });
  const ticket = await anyTicket(req);
  if (!ticket) return res.status(404).json(NOT_FOUND);
  return res.json({ ticket: (await svc.withMessages([await svc.setStatus(ticket, status)], { admin: true }))[0] });
}));

module.exports = router;
