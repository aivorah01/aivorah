const express = require('express');
const router = express.Router();
const { getChatReply, sendSupportTicket, saveTicket } = require('../services/help');

// POST /help/chat
// Body: { message, userName?, role?, history?: [{ role, text }], facts?: [{ q, a }] }
// history is the conversation so far; facts are the answers shown on the user's own help page.
router.post('/chat', async (req, res) => {
  const { message, role, history, facts } = req.body;
  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'message is required' });
  }

  const result = await getChatReply(message.trim(), { role, history, facts });
  if (result.error) return res.status(500).json(result);
  res.json(result);
});

// POST /help/ticket
// Body: { email?, subject, message }
router.post('/ticket', async (req, res) => {
  const senderEmail = typeof req.body.email === 'string' ? req.body.email.trim() : '';
  const subject = typeof req.body.subject === 'string' ? req.body.subject.trim() : '';
  const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';

  if (!subject) {
    return res.status(400).json({ success: false, error: 'subject is required' });
  }
  if (!message) {
    return res.status(400).json({ success: false, error: 'message is required' });
  }

  // Saved first (signed-in users), so a ticket is never lost when the email fails.
  const saved = await saveTicket(req.headers.authorization, { subject, message });
  if (saved.invalid) return res.status(400).json({ success: false, error: saved.invalid });
  const emailed = await sendSupportTicket({ senderEmail, subject, message, number: saved.ticket?.number });
  if (saved.ticket) {
    return res.status(200).json({ success: true, message: 'Support ticket submitted successfully.', ticketNumber: saved.ticket.number });
  }
  return res.status(emailed.success ? 200 : 500).json(emailed);
});

module.exports = router;
