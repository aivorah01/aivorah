// Only the signed-in parent may use the /parent/:parentEmail routes: they list
// children and return or reset their passwords.
const { makeSupabaseMock } = require('../helpers/supabaseMock');
const mockSb = makeSupabaseMock();
jest.mock('../../services/supabase', () => mockSb.supabase);
jest.mock('../../services/firebaseAdmin', () => ({
  auth: () => ({
    verifyIdToken: async (token) => {
      if (token === 'bad') throw new Error('invalid token');
      return token === 'no-email' ? {} : { email: token };
    },
  }),
}));

const request = require('supertest');
const app = require('../../index');
const parentRoutes = require('../../routes/parent');

const routes = parentRoutes.stack.filter((l) => l.route)
  .flatMap(({ route }) => [route.path].flat()
    .filter((path) => path.startsWith('/:parentEmail'))
    .flatMap((path) => Object.keys(route.methods).map((method) => [method, path])));
const url = (path) => `/parent${path.replace(':parentEmail', 'parent@a.com').replace(':childId', 'kid-1')}`;

beforeEach(() => { mockSb.reset(); mockSb.supabase.from.mockClear(); });

test('finds the parent routes, credentials included', () => {
  expect(routes).toHaveLength(11);
  expect(routes).toContainEqual(['get', '/:parentEmail/children/:childId/credentials']);
});

describe.each(routes)('%s %s', (method, path) => {
  test.each([
    ['no token', undefined, 401],
    ['a bad token', 'Bearer bad', 401],
    ['a token without an email', 'Bearer no-email', 403],
    ['another account', 'Bearer other@a.com', 403],
  ])('%s is refused before any data is read', async (_who, header, status) => {
    const req = request(app)[method](url(path));
    if (header) req.set('Authorization', header);
    const res = await req.send({});
    expect(res.status).toBe(status);
    expect(mockSb.supabase.from).not.toHaveBeenCalled();
  });
});

test('the parent reads their own list, whatever the letter case', async () => {
  mockSb.setTable('parent_children', { data: [], error: null });
  const res = await request(app).get('/parent/Parent@A.com/children').set('Authorization', 'Bearer parent@a.com');
  expect(res.status).toBe(200);
  expect(res.body).toEqual([]);
});
