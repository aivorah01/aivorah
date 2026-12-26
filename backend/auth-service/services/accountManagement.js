// Email-OTP verify/delete-account — ported from the monolith
// (ai-mentor/server/routes/user.js) 2026-08-27. Grouped here (separate from
// auth-service.js's login/signup/verification domain) because these are all
// account-identity MUTATIONS a signed-in user makes to their own account,
// not the sign-in flow itself.
const supabase = require('./supabase');
const firebaseAdmin = require('./firebaseAdmin');
const otpStore = require('./otpStore');
const { sendEmailOtpCode, sendRecoveryOtpEmail, sendRecoveryEmailConfirmation } = require('./mailer');
const crypto = require('crypto');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function sendEmailOtp(req, res) {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = req.body?.name ? String(req.body.name) : 'there';
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    await otpStore.setOtp(email, 'email_verify', { otp });
    await sendEmailOtpCode({ to: email, otp, name });
    res.json({ ok: true });
  } catch (err) {
    console.error('[email-otp/send]', err.message);
    res.status(500).json({ error: 'Could not send the verification code. Please try again.' });
  }
}

async function verifyEmailOtp(req, res) {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const otp = String(req.body?.otp || '').trim();
    const stored = await otpStore.getOtp(email, 'email_verify');
    if (!stored) return res.status(400).json({ error: 'No code requested. Please send a code first.' });
    if (Date.now() > stored.expiresAt) {
      await otpStore.deleteOtp(email, 'email_verify');
      return res.status(400).json({ error: 'Code expired. Please request a new one.' });
    }
    if (stored.otp !== otp) return res.status(400).json({ error: 'Incorrect code. Please try again.' });
    await otpStore.deleteOtp(email, 'email_verify');
    res.json({ verified: true });
  } catch (err) {
    console.error('[email-otp/verify]', err.message);
    res.status(500).json({ error: 'Verification failed. Please try again.' });
  }
}

// Recovery email: a code goes to the new address, and only that code saves it.
// The account always comes from the sign-in (req.authEmail), never from the body.
const MAX_WRONG_CODES = 5;
const wrongCodes = new Map(); // account email -> wrong tries on its current code

async function sendRecoveryCode(req, res) {
  try {
    const recoveryEmail = String(req.body?.recoveryEmail || '').trim().toLowerCase();
    if (!EMAIL_RE.test(recoveryEmail)) return res.status(400).json({ error: 'Please enter a valid email address.' });
    if (recoveryEmail === req.authEmail) return res.status(400).json({ error: 'Please use a different email from the one you sign in with.' });
    const otp = String(crypto.randomInt(100000, 1000000));
    await otpStore.setOtp(req.authEmail, 'recovery', { otp, recoveryEmail });
    wrongCodes.delete(req.authEmail);
    await sendRecoveryOtpEmail({ to: recoveryEmail, otp });
    res.json({ ok: true });
  } catch (err) {
    console.error('[recovery-email/send-code]', err.message);
    res.status(500).json({ error: 'Could not send the verification code. Please try again.' });
  }
}

async function saveRecoveryEmail(req, res) {
  try {
    const email = req.authEmail;
    const stored = await otpStore.getOtp(email, 'recovery');
    if (!stored) return res.status(400).json({ error: 'No code requested. Please send a code first.' });
    if (Date.now() > stored.expiresAt) {
      await otpStore.deleteOtp(email, 'recovery');
      return res.status(400).json({ error: 'Code expired. Please request a new one.' });
    }
    if (stored.otp !== String(req.body?.otp || '').trim()) {
      const wrong = (wrongCodes.get(email) || 0) + 1;
      wrongCodes.set(email, wrong);
      if (wrong >= MAX_WRONG_CODES) {
        wrongCodes.delete(email);
        await otpStore.deleteOtp(email, 'recovery');
        return res.status(400).json({ error: 'Too many wrong codes. Please request a new one.' });
      }
      return res.status(400).json({ error: 'Incorrect code. Please try again.' });
    }

    const { data: pref, error: readErr } = await supabase.from('user_preferences').select('data').eq('user_email', email).maybeSingle();
    if (readErr) throw readErr; // never save over preferences that could not be read
    const { error: saveErr } = await supabase.from('user_preferences').upsert(
      { user_email: email, data: { ...(pref?.data || {}), recoveryEmail: stored.recoveryEmail }, updated_at: new Date().toISOString() },
      { onConflict: 'user_email' },
    );
    if (saveErr) throw saveErr;
    wrongCodes.delete(email);
    await otpStore.deleteOtp(email, 'recovery');

    const { data: user } = await supabase.from('users').select('name').eq('email', email).maybeSingle();
    sendRecoveryEmailConfirmation({ to: stored.recoveryEmail, accountEmail: email, accountName: user?.name || '' }).catch(() => {});
    res.json({ ok: true, recoveryEmail: stored.recoveryEmail });
  } catch (err) {
    console.error('[recovery-email]', err.message);
    res.status(500).json({ error: 'Could not save the recovery email. Please try again.' });
  }
}

async function deleteAccount(req, res) {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ error: 'email required' });
    const emailLc = email.trim().toLowerCase();

    const { data: userRow } = await supabase.from('users').select('id').eq('email', emailLc).maybeSingle();
    await supabase.from('parent_children').delete().eq('parent_email', emailLc);
    // parent_children has no child_email column (only child_id, FK to users.id)
    // — this used to filter on a nonexistent column and silently no-op.
    if (userRow?.id) await supabase.from('parent_children').delete().eq('child_id', userRow.id);
    await supabase.from('student_stats').delete().eq('student_id', userRow?.id || '');
    await supabase.from('user_preferences').delete().eq('user_email', emailLc);
    // messages/message_reactions are keyed by email, not user id (see
    // aivorah-messages-service/routes/messages.js) — never cleaned up here,
    // so re-registering with the same email immediately resurrected the old
    // conversation history. message_reactions cascades on message delete.
    await supabase.from('messages').delete().eq('sender_email', emailLc);
    await supabase.from('messages').delete().eq('recipient_email', emailLc);
    await supabase.from('users').delete().eq('email', emailLc);

    try {
      if (firebaseAdmin) {
        const fbUser = await firebaseAdmin.auth().getUserByEmail(emailLc).catch(() => null);
        if (fbUser) await firebaseAdmin.auth().deleteUser(fbUser.uid);
      }
    } catch (fbErr) {
      console.warn('[delete-account] firebase delete skipped:', fbErr.message);
    }

    res.json({ ok: true });
  } catch (err) {
    console.error('[delete-account]', err.message);
    res.status(500).json({ error: err.message });
  }
}

module.exports = { sendEmailOtp, verifyEmailOtp, deleteAccount, sendRecoveryCode, saveRecoveryEmail };
