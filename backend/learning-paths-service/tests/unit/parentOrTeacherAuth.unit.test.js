// One account can be a parent and a teacher: both links must count.
let mockUser; let mockRoles;
jest.mock('../../services/firebaseAdmin', () => ({ auth: () => ({ verifyIdToken: async () => ({ uid: 'fb1', email: 'both@x.com' }) }) }));
jest.mock('../../services/supabase', () => ({
  from: (table) => {
    const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: table === 'users' ? mockUser : { data: { roles: mockRoles } }, error: null }) };
    return q;
  },
}));
const { requireParentOrTeacherAuth } = require('../../middleware/auth');

async function run() {
  const req = { headers: { authorization: 'Bearer t' } };
  const res = { status: jest.fn(() => res), json: jest.fn(() => res) };
  const next = jest.fn();
  await requireParentOrTeacherAuth(req, res, next);
  return { auth: req.auth, passed: next.mock.calls.length === 1, res };
}

test('a teacher who is also a parent keeps the teacher id', async () => {
  mockUser = { id: 'u1', role: 'teacher' }; mockRoles = ['teacher', 'parent'];
  expect(await run()).toMatchObject({ passed: true, auth: { role: 'parent', userId: 'u1', teacherId: 'u1' } });
});

test('a parent who is not a teacher gets no teacher id', async () => {
  mockUser = { id: 'u2', role: 'parent' }; mockRoles = ['parent'];
  const { auth, passed } = await run();
  expect(passed).toBe(true);
  expect(auth.teacherId).toBeUndefined();
});

test('a student is refused', async () => {
  mockUser = { id: 'u3', role: 'student' }; mockRoles = ['student'];
  const { passed, res } = await run();
  expect(passed).toBe(false);
  expect(res.status).toHaveBeenCalledWith(403);
});
