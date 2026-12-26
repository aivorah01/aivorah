const http = require('http');
const WebSocket = require('ws');
// The token is the email; anything without an @ is refused, like a bad token.
jest.mock('../../services/firebaseAdmin', () => ({
  auth: () => ({ verifyIdToken: async (t) => { if (!t.includes('@')) throw new Error('bad token'); return { email: t }; } }),
}));
const { attach, pushToUser } = require('../../services/realtime');

function waitFor(ws, event) {
  return new Promise((resolve) => ws.once(event, resolve));
}

describe('realtime messages service', () => {
  let server;
  let port;

  beforeAll((done) => {
    server = http.createServer((_req, res) => res.end());
    attach(server);
    server.listen(0, () => {
      port = server.address().port;
      done();
    });
  });

  afterAll((done) => {
    server.close(done);
  });

  test('delivers a pushToUser payload only to the authenticated recipient', async () => {
    const wsA = new WebSocket(`ws://localhost:${port}/messages/realtime`);
    const wsB = new WebSocket(`ws://localhost:${port}/messages/realtime`);
    await Promise.all([waitFor(wsA, 'open'), waitFor(wsB, 'open')]);

    wsA.send(JSON.stringify({ type: 'auth', token: 'a@x.com' }));
    wsB.send(JSON.stringify({ type: 'auth', token: 'b@x.com' }));
    await new Promise((r) => setTimeout(r, 100));

    const gotA = waitFor(wsA, 'message');
    const gotBTimeout = new Promise((resolve) => {
      const t = setTimeout(() => resolve('timeout'), 300);
      wsB.once('message', () => { clearTimeout(t); resolve('message'); });
    });

    pushToUser('a@x.com', { type: 'message', message: { id: 1 } });

    const payload = JSON.parse((await gotA).toString());
    expect(payload).toEqual({ type: 'message', message: { id: 1 } });
    expect(await gotBTimeout).toBe('timeout');

    wsA.close();
    wsB.close();
  });

  test.each([
    ['only an email', { email: 'a@x.com' }],
    ['a bad token and an email', { token: 'junk', email: 'a@x.com' }],
  ])('%s is not a sign-in: the connection is closed and hears nothing', async (_name, claim) => {
    const ws = new WebSocket(`ws://localhost:${port}/messages/realtime`);
    await waitFor(ws, 'open');
    const heard = jest.fn();
    ws.on('message', heard);
    const closed = waitFor(ws, 'close');
    ws.send(JSON.stringify({ type: 'auth', ...claim }));
    expect(await closed).toBe(4401);
    pushToUser('a@x.com', { type: 'message' });
    expect(heard).not.toHaveBeenCalled();
  });

  test('pushToUser is a no-op when the recipient has no open connection', () => {
    expect(() => pushToUser('nobody@x.com', { type: 'message', message: {} })).not.toThrow();
  });
});
