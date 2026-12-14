import { ApiError, NETWORK_MESSAGE, fetchOverview, publishDrafts } from '../api';
import { stubFetch } from '../testUtils';

jest.mock('../../../services/authHeader', () => ({ authHeader: async () => ({ Authorization: 'Bearer t' }) }));

test('"Failed to fetch" becomes a clear network error (status 0) instead of the raw browser text', async () => {
  (global as any).fetch = jest.fn(async () => { throw new TypeError('Failed to fetch'); });
  await expect(fetchOverview()).rejects.toMatchObject({ status: 0, message: NETWORK_MESSAGE });
});

test('server errors keep their status and body (blocking problems, stale drafts)', async () => {
  stubFetch((url) => (url.endsWith('/publish') ? { status: 422, body: { error: 'Fix the blocking problems before publishing.', validation: { ok: false } } } : undefined));
  const err: ApiError = await publishDrafts([{ id: 'd', revision: 1 }], false).catch((e) => e);
  expect(err).toBeInstanceOf(ApiError);
  expect(err.status).toBe(422);
  expect(err.body.validation).toEqual({ ok: false });
});

test('a 500 without a message gets a readable one', async () => {
  stubFetch(() => ({ status: 502, body: null }));
  await expect(fetchOverview()).rejects.toThrow('The timetable service had a problem. Please try again.');
});
