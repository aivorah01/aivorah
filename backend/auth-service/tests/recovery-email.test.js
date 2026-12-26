const mockCodes = new Map();
jest.mock('../services/otpStore', () => ({
  setOtp: async (email, purpose, v) => { mockCodes.set(`${purpose}:${email}`, { ...v, expiresAt: Date.now() + 60000 }); },
  getOtp: async (email, purpose) => mockCodes.get(`${purpose}:${email}`) || null,
  deleteOtp: async (email, purpose) => { mockCodes.delete(`${purpose}:${email}`); },
}));
const mockSendCode = jest.fn().mockResolvedValue(undefined);
jest.mock('../services/mailer', () => ({ sendRecoveryOtpEmail: (...a) => mockSendCode(...a), sendRecoveryEmailConfirmation: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../services/firebaseAdmin', () => ({
  auth: () => ({ verifyIdToken: async (t) => { if (!t.includes('@')) throw new Error('bad'); return { email: t }; } }),
}));
let mockPrefs; const mockUpsert = jest.fn(async () => ({ error: null }));
jest.mock('../services/supabase', () => ({
  from: () => { const q = { select: () => q, eq: () => q, maybeSingle: async () => mockPrefs, upsert: (...a) => mockUpsert(...a) }; return q; },
}));

const request = require('supertest');
const app = require('../index');

const ME = 'Bearer me@x.com';
const sendCode = (recoveryEmail) => request(app).post('/user/recovery-email/send-code').set('Authorization', ME).send({ email: 'victim@x.com', recoveryEmail });
const save = (otp) => request(app).patch('/user/recovery-email').set('Authorization', ME).send({ email: 'victim@x.com', otp });
const code = () => mockSendCode.mock.calls.at(-1)[0].otp;

beforeEach(() => { mockCodes.clear(); jest.clearAllMocks(); mockPrefs = { data: { data: { theme: 'dark' } }, error: null }; });

test('needs a sign-in', async () => {
  expect((await request(app).post('/user/recovery-email/send-code').send({ email: 'me@x.com', recoveryEmail: 'b@x.com' })).status).toBe(401);
  expect((await request(app).patch('/user/recovery-email').set('Authorization', 'Bearer bad').send({ otp: '1' })).status).toBe(401);
  expect(mockSendCode).not.toHaveBeenCalled();
});

test('the code goes to the new address and saves it for the signed-in account only', async () => {
  expect((await sendCode('Backup@X.com')).status).toBe(200);
  expect(mockSendCode).toHaveBeenCalledWith({ to: 'backup@x.com', otp: expect.stringMatching(/^\d{6}$/) });
  const res = await save(code());
  expect(res.body).toEqual({ ok: true, recoveryEmail: 'backup@x.com' });
  expect(mockUpsert.mock.calls).toEqual([[expect.objectContaining({ user_email: 'me@x.com', data: { theme: 'dark', recoveryEmail: 'backup@x.com' } }), { onConflict: 'user_email' }]]);
  expect((await save(code())).status).toBe(400); // used once
});

test.each(['nope', '', 'me@x.com'])('refuses %p as a recovery email', async (email) => {
  expect((await sendCode(email)).status).toBe(400);
});

test('five wrong codes end it, so the code cannot be guessed', async () => {
  await sendCode('b@x.com');
  for (let i = 0; i < 5; i++) expect((await save('000000')).status).toBe(400);
  expect((await save(code())).status).toBe(400);
  expect(mockUpsert).not.toHaveBeenCalled();
});

test('unreadable preferences are not saved over', async () => {
  await sendCode('b@x.com');
  mockPrefs = { data: null, error: { message: 'down' } };
  expect((await save(code())).status).toBe(500);
  expect(mockUpsert).not.toHaveBeenCalled();
});
