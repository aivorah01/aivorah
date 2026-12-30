import { withAuthToken, isOwnServiceUrl } from '../authFetch';

function setup(user: { getIdToken: () => Promise<string> } | null) {
  const base = jest.fn(async () => new Response('{}')) as unknown as jest.Mock & typeof fetch;
  const f = withAuthToken(base, () => ({ currentUser: user, authStateReady: async () => {} }));
  const sentHeaders = () => new Headers((base.mock.calls[0][1] as RequestInit | undefined)?.headers);
  return { base, f, sentHeaders };
}
const user = { getIdToken: async () => 'tok123' };

test('matches only our own service hosts', () => {
  expect(isOwnServiceUrl('https://aivorah-auth-service.onrender.com/user/sync')).toBe(true);
  expect(isOwnServiceUrl('https://aivorah-school-admin-w0xk.onrender.com/x')).toBe(true);
  expect(isOwnServiceUrl('http://localhost:4001/user/sync')).toBe(true);
  expect(isOwnServiceUrl('https://api.cloudinary.com/v1/upload')).toBe(false);
  expect(isOwnServiceUrl('https://evil.com/?u=https://aivorah-auth-service.onrender.com')).toBe(false);
  expect(isOwnServiceUrl('https://aivorah-auth-service.onrender.com.evil.com/x')).toBe(false);
});

test('adds the bearer token to own-service calls and keeps existing headers', async () => {
  const { f, sentHeaders } = setup(user);
  await f('https://aivorah-auth-service.onrender.com/user/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
  expect(sentHeaders().get('authorization')).toBe('Bearer tok123');
  expect(sentHeaders().get('content-type')).toBe('application/json');
});

test('never sends the token to third-party URLs', async () => {
  const { f, base } = setup(user);
  await f('https://api.cloudinary.com/v1/upload', { method: 'POST' });
  expect(base).toHaveBeenCalledWith('https://api.cloudinary.com/v1/upload', { method: 'POST' });
});

test('keeps an Authorization header the caller already set', async () => {
  const { f, base } = setup(user);
  const init = { headers: { Authorization: 'Bearer explicit' } };
  await f('https://aivorah-platform-admin-service.onrender.com/overview', init);
  expect(base).toHaveBeenCalledWith('https://aivorah-platform-admin-service.onrender.com/overview', init);
});

test('signed out: request goes through unchanged', async () => {
  const { f, base } = setup(null);
  await f('https://aivorah-auth-service.onrender.com/user/role?email=a');
  expect(base).toHaveBeenCalledWith('https://aivorah-auth-service.onrender.com/user/role?email=a', undefined);
});

test('token error: request still goes through unchanged', async () => {
  const { f, base } = setup({ getIdToken: async () => { throw new Error('offline'); } });
  await f('https://aivorah-auth-service.onrender.com/user/sync', { method: 'POST' });
  expect(base).toHaveBeenCalledWith('https://aivorah-auth-service.onrender.com/user/sync', { method: 'POST' });
});

test('slow sign-in restore: a refused request is sent again once the sign-in is there', async () => {
  jest.useFakeTimers();
  try {
    const auth: any = { currentUser: null, authStateReady: () => new Promise<void>((r) => setTimeout(() => { auth.currentUser = user; r(); }, 5600)) };
    const ready = auth.authStateReady();
    auth.authStateReady = () => ready;
    const base = jest.fn(async (_u: any, init?: RequestInit) => new Response('{}', { status: new Headers(init?.headers).has('authorization') ? 200 : 401 }));
    const pending = withAuthToken(base as any, () => auth)('https://aivorah-auth-service.onrender.com/user/sync');
    await jest.advanceTimersByTimeAsync(6000);
    expect((await pending).status).toBe(200);
    expect(base).toHaveBeenCalledTimes(2);
  } finally { jest.useRealTimers(); }
});

test('signed out: a refused request is not repeated', async () => {
  const base = jest.fn(async () => new Response('{}', { status: 401 }));
  const f = withAuthToken(base as any, () => ({ currentUser: null, authStateReady: async () => {} }));
  expect((await f('https://aivorah-auth-service.onrender.com/user/sync')).status).toBe(401);
  expect(base).toHaveBeenCalledTimes(1);
});
