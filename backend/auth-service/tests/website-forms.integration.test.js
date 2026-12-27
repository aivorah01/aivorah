// The public website forms. Database and email are mocked: nothing is sent.
const mockInsert = jest.fn();
const mockDemoEmail = jest.fn();
const mockContactEmail = jest.fn();
jest.mock('../services/supabase', () => ({ from: jest.fn(() => ({ insert: (row) => mockInsert(row) })) }));
jest.mock('../services/mailer', () => ({
  sendDemoRequestToFounder: (a) => mockDemoEmail(a),
  sendContactEmail: (a) => mockContactEmail(a),
}));

const request = require('supertest');
const express = require('express');
const { publicFormLimit } = require('../middleware/publicFormLimit');
const app = require('../index');

const future = new Date(Date.now() + 3 * 86400000).toISOString();
const demo = { name: 'Asha', email: 'asha@school.test', school: 'Test School', role: 'Principal', size: '200', slot: future, message: 'Hi' };
let visitor = 0;
const post = (path, body) => request(app).post(`/website/${path}`).set('X-Forwarded-For', `10.0.0.${++visitor}`).send(body);

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockInsert.mockReset().mockResolvedValue({ error: null });
  mockDemoEmail.mockReset().mockResolvedValue({ id: '1' });
  mockContactEmail.mockReset().mockResolvedValue({ id: '1' });
});
afterEach(() => jest.restoreAllMocks());

test('a demo request is saved and emailed', async () => {
  const res = await post('demo-request', demo);
  expect([res.status, res.body]).toEqual([200, { ok: true }]);
  expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({
    name: 'Asha', email: 'asha@school.test', team_size: '200', requested_slot: future, status: 'pending',
    confirm_token: expect.stringMatching(/^[0-9a-f]{48}$/), preferred_times: expect.stringContaining('IST'),
  }));
  expect(mockDemoEmail).toHaveBeenCalledTimes(1);
});

test('one of the two failing does not lose the request; both failing is reported', async () => {
  mockInsert.mockResolvedValue({ error: { message: 'down' } });
  expect((await post('demo-request', demo)).status).toBe(200);
  mockDemoEmail.mockResolvedValue(undefined); // what the mailer gives with no provider set up
  expect((await post('demo-request', demo)).status).toBe(500);
  mockInsert.mockResolvedValue({ error: null });
  expect((await post('demo-request', demo)).status).toBe(200);
});

test.each([
  ['no name', { ...demo, name: ' ' }],
  ['bad email', { ...demo, email: 'nope' }],
  ['quote in the email', { ...demo, email: 'a"b@c.test' }],
  ['name is not text', { ...demo, name: { a: 1 } }],
  ['past time', { ...demo, slot: '2020-01-01T10:00:00+05:30' }],
  ['bad time', { ...demo, slot: 'soon' }],
])('demo request refused: %s', async (_, body) => {
  const res = await post('demo-request', body);
  expect(res.status).toBe(400);
  expect(res.body.error).toBeTruthy();
  expect(mockInsert).not.toHaveBeenCalled();
});

test('line breaks cannot get into the email headers', async () => {
  await post('demo-request', { ...demo, name: 'A\r\nBcc: x@y.test' });
  expect(mockDemoEmail.mock.calls[0][0].req.name).toBe('A Bcc: x@y.test');
});

test('a contact message is emailed, and a failure is reported', async () => {
  const body = { name: 'Asha', email: 'asha@school.test', message: 'Hello', topic: 'Careers' };
  expect((await post('contact', body)).body).toEqual({ ok: true });
  expect(mockContactEmail).toHaveBeenCalledWith(body);
  expect((await post('contact', { ...body, message: '' })).status).toBe(400);
  expect((await post('contact', { ...body, message: 'x'.repeat(5001) })).status).toBe(400);
  mockContactEmail.mockRejectedValue(new Error('down'));
  expect((await post('contact', body)).status).toBe(500);
});

test('the limit holds per visitor and for everyone, then opens again', async () => {
  let t = 0;
  const limited = express();
  limited.use(publicFormLimit({ perVisitor: 1, overall: 2, windowMs: 1000, now: () => t }));
  limited.get('/', (req, res) => res.json({}));
  const hit = async (ip) => (await request(limited).get('/').set('X-Forwarded-For', ip)).status;
  expect([await hit('1'), await hit('1'), await hit('2'), await hit('3')]).toEqual([200, 429, 200, 429]);
  t = 1000;
  expect(await hit('1')).toBe(200);
});
