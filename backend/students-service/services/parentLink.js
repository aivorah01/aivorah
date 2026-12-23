// Proof that a student agrees before a parent can link their existing account.
// A 6-digit code goes to the student's own email; the parent enters it to finish.
// Without this, anyone signed in as a parent could link any student by email and
// then read the student's saved password and results.
const { randomInt } = require('crypto');
const otpStore = require('./otpStore');
const { sendParentLinkCode } = require('./mailer');

const TTL_MS = 30 * 60 * 1000;
const RESEND_AFTER_MS = 60 * 1000;
const MAX_TRIES = 5;
// Login IDs made by Aivorah. No inbox exists, so only the school can link them.
const NO_INBOX = /@aivorah\.(student|demo)$/i;

const purpose = (parentEmail) => `parent_link:${parentEmail}`;
const checking = new Set(); // one check at a time per code, so tries cannot be raced past the limit

const hasInbox = (email) => !NO_INBOX.test(email);

/** Emails the student a code for this parent. A code sent in the last minute is not replaced. */
async function sendCode({ parentEmail, child }) {
  const now = Date.now();
  const last = await otpStore.getOtp(child.email, purpose(parentEmail));
  if (last && last.expiresAt - now > TTL_MS - RESEND_AFTER_MS) return;
  const code = String(randomInt(100000, 1000000));
  await sendParentLinkCode({ to: child.email, code, name: child.name, parentEmail });
  await otpStore.setOtp(child.email, purpose(parentEmail), { otp: `${code}|0`, ttlMs: TTL_MS });
}

/** Null when the code is right (it is then used up), otherwise the message to show. */
async function checkCode({ parentEmail, childEmail, code }) {
  const p = purpose(parentEmail);
  const key = `${p}|${childEmail}`;
  if (checking.has(key)) return 'Please wait a moment and try again.';
  checking.add(key);
  try {
    const saved = await otpStore.getOtp(childEmail, p);
    if (!saved) return 'No code was requested. Please send a code first.';
    if (Date.now() > saved.expiresAt) {
      await otpStore.deleteOtp(childEmail, p);
      return 'This code has expired. Please send a new one.';
    }
    const [right, tries] = saved.otp.split('|');
    if (right === String(code).trim()) {
      await otpStore.deleteOtp(childEmail, p);
      return null;
    }
    const used = Number(tries) + 1;
    if (used >= MAX_TRIES) {
      await otpStore.deleteOtp(childEmail, p);
      return 'Too many wrong codes. Please send a new one.';
    }
    await otpStore.setOtp(childEmail, p, { otp: `${right}|${used}`, ttlMs: saved.expiresAt - Date.now() });
    return 'This code is not correct. Please try again.';
  } finally {
    checking.delete(key);
  }
}

module.exports = { hasInbox, sendCode, checkCode };
