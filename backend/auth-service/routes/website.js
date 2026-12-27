// The public website forms (Book a Demo, Contact). Vercel sends
// /api/demo-request and /api/contact here (see frontend/vercel.json), so
// anyone can call these: no sign-in, checked input, limited per visitor.
const express = require('express');
const crypto = require('crypto');
const supabase = require('../services/supabase');
const { sendContactEmail, sendDemoRequestToFounder } = require('../services/mailer');
const { publicFormLimit } = require('../middleware/publicFormLimit');

const router = express.Router();
const EMAIL_RE = /^[^\s@<>"',;:()\\]+@[^\s@<>"',;:()\\]+\.[^\s@<>"',;:()\\]+$/;

// One line of text: line breaks are removed because names end up in email headers.
const line = (value, max) =>
  (typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '');
const block = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

const istText = (date) => `${date.toLocaleString('en-IN', {
  timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short',
})} IST`;

// Reads the name and email that both forms need. Answers 400 itself when they are wrong.
function readSender(req, res) {
  const name = line(req.body?.name, 120);
  const email = line(req.body?.email, 200);
  if (!name || !email) {
    res.status(400).json({ error: 'Please fill in your name and email.' });
    return null;
  }
  if (!EMAIL_RE.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return null;
  }
  return { name, email };
}

router.use(publicFormLimit());

router.post('/demo-request', async (req, res) => {
  const sender = readSender(req, res);
  if (!sender) return undefined;

  const slot = line(req.body.slot, 40);
  const slotDate = slot ? new Date(slot) : null;
  if (slotDate && (Number.isNaN(slotDate.getTime()) || slotDate <= new Date())) {
    return res.status(400).json({ error: 'Please pick a time in the future.' });
  }
  const request = {
    ...sender,
    school: line(req.body.school, 200) || null,
    role: line(req.body.role, 100) || null,
    team_size: line(req.body.size, 60) || null,
    message: block(req.body.message, 5000) || null,
    preferred_times: slotDate ? istText(slotDate) : null,
  };

  // Saved and emailed separately, so one of them failing does not lose the request.
  const [saved, emailed] = await Promise.allSettled([
    supabase.from('demo_requests').insert({
      ...request,
      requested_slot: slotDate ? slotDate.toISOString() : null,
      status: 'pending',
      confirm_token: crypto.randomBytes(24).toString('hex'),
    }).then(({ error }) => { if (error) throw new Error(error.message); }),
    sendDemoRequestToFounder({ req: request }).then((sent) => {
      if (!sent) throw new Error('no email provider configured');
    }),
  ]);
  if (saved.status === 'rejected') console.error('[demo-request] not saved:', saved.reason.message);
  if (emailed.status === 'rejected') console.error('[demo-request] not emailed:', emailed.reason.message);
  if (saved.status === 'rejected' && emailed.status === 'rejected') {
    return res.status(500).json({ error: 'Could not send your request. Please try again later.' });
  }
  return res.json({ ok: true });
});

router.post('/contact', async (req, res) => {
  const sender = readSender(req, res);
  if (!sender) return undefined;
  const message = block(req.body.message, 5001);
  if (!message) return res.status(400).json({ error: 'Please write a message.' });
  if (message.length > 5000) return res.status(400).json({ error: 'Message is too long.' });

  try {
    const sent = await sendContactEmail({ ...sender, message, topic: line(req.body.topic, 60) || undefined });
    if (!sent) throw new Error('no email provider configured');
    return res.json({ ok: true });
  } catch (err) {
    console.error('[contact] not emailed:', err.message);
    return res.status(500).json({ error: 'Could not send your message. Please try again later.' });
  }
});

module.exports = router;
