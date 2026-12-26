const { makeSupabaseMock } = require('../helpers/supabaseMock');
const mockSb = makeSupabaseMock();
jest.mock('../../services/supabase', () => mockSb.supabase);
jest.mock('../../services/firebaseToken', () => ({ verifyIdToken: async (token) => ({ email: token }) }));

const request = require('supertest');
const app = require('../../index');

const TEACHER = { data: { id: 't1', role: 'teacher', school_id: 's1' }, error: null };
beforeEach(() => { mockSb.reset(); mockSb.supabase.from.mockClear(); });

test.each(['/school-admin/students', '/announcements/admin/all'])('%s: an admin email without a sign-in gets nothing', async (url) => {
  const res = await request(app).get(`${url}?adminEmail=admin@school.test`);
  expect(res.status).toBe(401);
  expect(mockSb.supabase.from).not.toHaveBeenCalled();
});

test.each(['students', 'teachers', 'parents', 'classes', 'people', 'overview', 'access-requests'])(
  'a signed-in teacher cannot read %s of any school', async (page) => {
    mockSb.setTable('users', TEACHER);
    const res = await request(app).get(`/school-admin/${page}?schoolId=s2`).set('Authorization', 'Bearer t@school.test');
    expect(res.status).toBe(403);
  });

test('a teacher can still open their own announcements', async () => {
  mockSb.setTable('users', TEACHER);
  const res = await request(app).get('/announcements/admin/all').set('Authorization', 'Bearer t@school.test');
  expect(res.status).toBe(200);
});
