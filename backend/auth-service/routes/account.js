// Account-identity mutation routes — ported from the monolith
// (ai-mentor/server/routes/user.js) 2026-08-27. See services/accountManagement.js.
const express = require('express');
const router = express.Router();
const { requireRecentSelf, requireSignIn } = require('../middleware/tokenCheck');
const {
  sendEmailOtp, verifyEmailOtp, deleteAccount, sendRecoveryCode, saveRecoveryEmail,
} = require('../services/accountManagement');

router.post('/email-otp/send', sendEmailOtp);
router.post('/email-otp/verify', verifyEmailOtp);
// An account's email is its identity and never changes. Kept as a clear refusal for open old pages.
router.post(['/change-email', '/change-email-google'], (_req, res) => res.status(403).json({
  error: 'The email address of an account cannot be changed.', code: 'EMAIL_LOCKED',
}));
router.post('/recovery-email/send-code', requireSignIn, sendRecoveryCode);
router.patch('/recovery-email', requireSignIn, saveRecoveryEmail);
router.delete('/delete-account', requireRecentSelf, deleteAccount);

module.exports = router;
