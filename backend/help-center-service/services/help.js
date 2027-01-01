const Groq = require('groq-sdk');
const nodemailer = require('nodemailer');
const { Resend } = require('resend');

const groq = new Groq({ fetch: require('../../shared/groqKeys').groqFetch, apiKey: process.env.GROQ_API_KEY });
const SUPPORT_TEAM_EMAIL = 'aivorah24@gmail.com';

// Resend (HTTP API) primary, Gmail SMTP fallback - same pattern already
// proven working in aivorah-students-service/services/mailer.js. Raw Gmail
// SMTP alone was found to hang/fail on Render (outbound SMTP appears
// blocked on this platform's free tier) via a real E2E test timing out at
// 60s+; Resend is HTTP-based and unaffected by that restriction.
const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const FROM_EMAIL = 'Aivorah <noreply@aivorah.ai>';

const SYSTEM_PROMPT = `You are Aivorah's 24/7 Support Assistant — a friendly, helpful support agent for the Aivorah learning platform.

Your job is to answer questions about how the Aivorah platform works. You are NOT a subject tutor — do not teach maths, science, or any academic content.

Rules:
- Be friendly, concise and clear. Answer in 2-5 short sentences. Plain text, no markdown.
- The user is a {ROLE}. Only describe what a {ROLE} can do.
- The HELP ANSWERS below are the only facts you have about the platform. When one covers the question, give its exact steps and button names.
- Never invent a menu, button, setting, number or feature. If the HELP ANSWERS do not cover the question, say you are not sure and suggest: "Please submit a support ticket and our team will help you."
- To ask a person at school (a teacher, classmate, parent or school admin), tell them to open Messages from the sidebar.
- Tickets are saved: replies appear in Help Center under "My tickets".
- If asked about academic subjects (maths, science, etc.) say: "For academic questions, please use the AI Coach from the sidebar!" (students), or that this assistant only covers the platform (everyone else).
- Use the earlier messages to understand follow-up questions.`;

// What we say when the app sent no help answers (older app versions).
const DEFAULT_FACTS = [
  { q: 'Where is AI help for school subjects?', a: 'Students can open AI Coach from the sidebar.' },
  { q: 'How are XP and levels earned?', a: 'XP is earned by completing lessons (+50 XP), assignments (+75 XP) and challenges (+100 XP). The level rises as XP grows.' },
  { q: 'How do streaks work?', a: 'Complete at least one lesson or challenge every day. Missing a day resets the streak to 0.' },
  { q: 'How do I change the avatar or theme?', a: 'The avatar is in Profile. Dark, Light and Auto themes are available.' },
  { q: 'How do I contact support?', a: 'Open Help Center and submit a ticket.' },
];
const ROLE_NAMES = { student: 'student', parent: 'parent', teacher: 'teacher', school_admin: 'school administrator' };
const clip = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

function buildChatMessages(message, { role, history, facts } = {}) {
  const known = (Array.isArray(facts) ? facts : []).slice(0, 40)
    .map((f) => ({ q: clip(f?.q, 200), a: clip(f?.a, 700) })).filter((f) => f.q && f.a);
  const answers = (known.length ? known : DEFAULT_FACTS).map((f) => `Q: ${f.q}\nA: ${f.a}`).join('\n\n');
  const system = SYSTEM_PROMPT.replaceAll('{ROLE}', Object.hasOwn(ROLE_NAMES, role) ? ROLE_NAMES[role] : 'user');
  const earlier = (Array.isArray(history) ? history : []).slice(-10)
    .map((m) => ({ role: m?.role === 'ai' ? 'assistant' : 'user', content: clip(m?.text, 1000) })).filter((m) => m.content);
  return [{ role: 'system', content: `${system}\n\nHELP ANSWERS\n${answers}` }, ...earlier, { role: 'user', content: clip(message, 2000) }];
}

async function getChatReply(message, context) {
  try {
    const response = await groq.chat.completions.create({
      model: 'openai/gpt-oss-20b',
      messages: buildChatMessages(message, context),
      temperature: 0.2,
      // The model thinks before it answers, and that counts towards the limit.
      max_tokens: 900,
      reasoning_effort: 'low',
    });
    const reply = response.choices[0]?.message?.content?.trim();
    if (!reply) throw new Error('empty reply');
    return { reply };
  } catch (err) {
    console.error('Help chat error:', err.message);
    return { error: 'Support chat unavailable. Please try again.' };
  }
}

/** Saves the ticket under the signed-in account. { ticket } | { invalid } | {} when it could not be saved. */
async function saveTicket(authorization, { subject, message }) {
  if (!authorization || !process.env.MESSAGES_SERVICE_URL) return {};
  try {
    const res = await fetch(`${process.env.MESSAGES_SERVICE_URL}/support/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authorization },
      body: JSON.stringify({ subject, message }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ticket) return { ticket: data.ticket };
    if (res.status === 400) return { invalid: data.error || 'Please check your ticket.' };
    console.error('Support ticket not saved:', res.status, data.error);
  } catch (err) {
    console.error('Support ticket not saved:', err.message);
  }
  return {};
}

async function sendSupportTicket({ senderEmail, subject, message, number }) {
  const { EMAIL_USER, EMAIL_PASS } = process.env;
  if (!resend && (!EMAIL_USER || !EMAIL_PASS)) {
    return { success: false, error: 'Email service not configured. Set RESEND_API_KEY (or EMAIL_USER/EMAIL_PASS).' };
  }

  const timestamp = new Date().toISOString();
  const bodyText = [
    number ? `New support ticket #${number}. Reply in the Admin console under Support so the user sees it.` : 'New support ticket submitted.',
    '',
    `Sender Email: ${senderEmail || 'Not provided'}`,
    `Subject: ${subject}`,
    'Message:',
    message,
    '',
    `Timestamp: ${timestamp}`,
  ].join('\n');

  if (resend) {
    try {
      const { error } = await resend.emails.send({
        from: FROM_EMAIL,
        to: SUPPORT_TEAM_EMAIL,
        replyTo: senderEmail || undefined,
        subject: `[Aivorah Support Ticket] ${subject}`,
        text: bodyText,
      });
      if (error) throw new Error(error.message);
      return { success: true, message: 'Support ticket submitted successfully.' };
    } catch (err) {
      console.error('Support ticket email error (resend):', err.message);
      if (!EMAIL_USER || !EMAIL_PASS) {
        return { success: false, error: 'Failed to submit support ticket. Please try again.' };
      }
      // fall through to Gmail SMTP fallback below
    }
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: EMAIL_USER, pass: EMAIL_PASS },
    // Nodemailer's default connectionTimeout is 2 minutes - found via a
    // real E2E test hanging for 60s+ with no response at all. If outbound
    // SMTP is blocked/slow (common on hosting platforms) or the Gmail App
    // Password is wrong, this now fails in ~10s with a real error instead
    // of hanging the whole request indefinitely.
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 10000,
  });

  try {
    await transporter.sendMail({
      from: `"Aivorah Support" <${EMAIL_USER}>`,
      to: SUPPORT_TEAM_EMAIL,
      replyTo: senderEmail || undefined,
      subject: `[Aivorah Support Ticket] ${subject}`,
      text: bodyText,
    });

    return { success: true, message: 'Support ticket submitted successfully.' };
  } catch (err) {
    console.error('Support ticket email error (gmail):', err.message);
    return { success: false, error: 'Failed to submit support ticket. Please try again.' };
  }
}

module.exports = { getChatReply, buildChatMessages, sendSupportTicket, saveTicket };
