const { makeSupabaseMock } = require('../helpers/supabaseMock');
const mockSb = makeSupabaseMock();
jest.mock('../../services/supabase', () => mockSb.supabase);
jest.mock('../../services/firebaseToken', () => ({
  verifyIdToken: async (t) => { if (!t?.includes('@')) throw new Error('bad token'); return { email: t }; },
}));

const request = require('supertest');
const app = require('../../index');

const KID = 'Bearer kid@x.com';
const ask = (body) => request(app).post('/school-access/request').set('Authorization', KID).send(body);
// Every row written to a table, by any query in the test.
const written = (table, op) => mockSb.supabase.from.mock.results
  .filter((_r, i) => mockSb.supabase.from.mock.calls[i][0] === table)
  .flatMap((r) => r.value[op].mock.calls.map((c) => c[0]));

beforeEach(() => {
  mockSb.reset();
  jest.clearAllMocks();
  mockSb.setTable('users', { data: { id: 'u1', school_id: null }, error: null });
  mockSb.setTable('schools', { data: { id: 's1', name: 'Green Valley' }, error: null });
});

test.each([['get', '/school-access/schools'], ['get', '/school-access/structure?schoolId=s1'], ['post', '/school-access/request']])(
  '%s %s needs a sign-in', async (method, url) => {
    expect((await request(app)[method](url)).status).toBe(401);
    expect((await request(app)[method](url).set('Authorization', 'Bearer bad')).status).toBe(401);
    expect(mockSb.supabase.from).not.toHaveBeenCalled();
  });

test('lists the schools', async () => {
  mockSb.setTable('schools', { data: [{ id: 's1', name: 'Green Valley' }], error: null });
  const res = await request(app).get('/school-access/schools').set('Authorization', KID);
  expect(res.body).toEqual([{ id: 's1', name: 'Green Valley' }]);
});

test('lists grades and sections, without archived ones or student counts', async () => {
  mockSb.setTable('schools', { data: { academic_structure: { grades: [
    { name: 'Grade 5', sections: [{ name: 'A', classTeacherEmail: 't@x.com' }, { name: 'Old', archived: true }] },
    { name: 'Grade 9', archived: true, sections: [] },
  ] } }, error: null });
  mockSb.setTable('users', { data: [], error: null });
  const res = await request(app).get('/school-access/structure?schoolId=s1').set('Authorization', KID);
  expect(res.body).toEqual({ grades: [{ name: 'Grade 5', sections: ['A'] }] });
});

test('saves a pending request for the signed-in person, whoever the body names', async () => {
  const res = await ask({ schoolId: 's1', grade: 'Grade 5', section: 'A', email: 'other@x.com' });
  expect(res.status).toBe(201);
  expect(res.body).toEqual({ ok: true, status: 'pending', schoolName: 'Green Valley' });
  expect(written('school_access_requests', 'insert')).toEqual([
    { user_email: 'kid@x.com', school_id: 's1', grade: 'Grade 5', section: 'A', status: 'pending' }]);
});

test('asking again changes the waiting request instead of adding one', async () => {
  mockSb.setTable('school_access_requests', { data: { id: 'r1' }, error: null });
  expect((await ask({ schoolId: 's1', grade: 'Grade 6' })).status).toBe(200);
  expect(written('school_access_requests', 'insert')).toEqual([]);
  expect(written('school_access_requests', 'update')).toEqual([{ grade: 'Grade 6', section: null }]);
});

test('a parent email is noted for the admin and links nobody', async () => {
  mockSb.setTable('user_preferences', { data: { data: { theme: 'dark' } }, error: null });
  expect((await ask({ schoolId: 's1', parentEmail: 'Mum@X.com' })).status).toBe(201);
  expect(written('user_preferences', 'upsert')).toEqual([{ user_email: 'kid@x.com', data: { theme: 'dark', requestedParentEmail: 'mum@x.com' } }]);
  expect(mockSb.supabase.from).not.toHaveBeenCalledWith('parent_children');
});

test('refuses someone who already has a school', async () => {
  mockSb.setTable('users', { data: { id: 'u1', school_id: 's9' }, error: null });
  expect((await ask({ schoolId: 's1' })).status).toBe(409);
});

test('a student archived by their old school may ask a new one', async () => {
  mockSb.setTable('users', { data: { id: 'u1', school_id: 's9', status: 'archived' }, error: null });
  expect((await ask({ schoolId: 's1' })).status).toBe(201);
});

test('a failed read of preferences saves nothing over them', async () => {
  mockSb.setTable('user_preferences', { data: null, error: { message: 'down' } });
  expect((await ask({ schoolId: 's1', parentEmail: 'mum@x.com' })).status).toBe(500);
  expect(written('user_preferences', 'upsert')).toEqual([]);
});
