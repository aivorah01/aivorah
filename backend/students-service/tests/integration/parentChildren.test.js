// GET /parent/:parentEmail/children — ported from the monolith
// (ai-mentor/server/routes/parent.js) as part of the parent/child-linkage
// domain migration. totalTopics comes from aivorah-learning-paths-service
// over HTTP (curriculum domain owns Qdrant), not computed in this service -
// that outbound call is mocked here via global.fetch.

const { makeSupabaseMock } = require('../helpers/supabaseMock');
const mockSb = makeSupabaseMock();
jest.mock('../../services/supabase', () => mockSb.supabase);
jest.mock('../../services/firebaseAdmin', () => ({ auth: () => ({ verifyIdToken: async (token) => ({ email: token }) }) }));

const mockSendParentLinkCode = jest.fn().mockResolvedValue(undefined);
jest.mock('../../services/mailer', () => ({ ...jest.requireActual('../../services/mailer'), sendParentLinkCode: (...a) => mockSendParentLinkCode(...a) }));
const mockCodes = new Map();
jest.mock('../../services/otpStore', () => ({
  setOtp: async (email, purpose, { otp, ttlMs }) => { mockCodes.set(`${purpose}:${email}`, { otp, expiresAt: Date.now() + ttlMs }); },
  getOtp: async (email, purpose) => mockCodes.get(`${purpose}:${email}`) || null,
  deleteOtp: async (email, purpose) => { mockCodes.delete(`${purpose}:${email}`); },
}));

const request = require('supertest');
const app = require('../../index');

beforeEach(() => {
  mockSb.reset();
  global.fetch = jest.fn();
});

describe('POST /parent/:parentEmail/children (link an existing student)', () => {
  const KID = { id: 's1', name: 'Kid', email: 'kid@example.com', grade: 'Grade 5', school: 'Green Valley', role: 'student' };
  const link = (body, parent = 'parent@example.com') => request(app)
    .post(`/parent/${parent}/children`).set('Authorization', `Bearer ${parent}`).send(body);
  const inserts = () => mockSb.supabase.from.mock.results
    .filter((r, i) => mockSb.supabase.from.mock.calls[i][0] === 'parent_children')
    .flatMap((r) => r.value.insert.mock.calls.map(([row]) => row));

  beforeEach(() => {
    mockCodes.clear();
    mockSendParentLinkCode.mockClear();
    mockSb.supabase.from.mockClear();
    mockSb.setTable('users', { data: KID, error: null });
    mockSb.setTable('parent_children', { data: null, error: null });
  });
  const sentCode = () => mockSendParentLinkCode.mock.calls.at(-1)[0].code;

  test('the first request links nothing: the student is emailed a code that names the parent', async () => {
    const res = await link({ childEmail: 'kid@example.com' });
    expect(res.status).toBe(202);
    expect(res.body.codeRequired).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain(sentCode());
    expect(mockSendParentLinkCode).toHaveBeenCalledWith(expect.objectContaining({ to: 'kid@example.com', parentEmail: 'parent@example.com' }));
    expect(sentCode()).toMatch(/^\d{6}$/);
    expect(inserts()).toEqual([]);
  });

  test('the right code links, with the parent email in lower case, and works once', async () => {
    await link({ childEmail: 'kid@example.com' }, 'Parent@Example.com');
    const code = sentCode();
    const res = await link({ childEmail: 'kid@example.com', code }, 'Parent@Example.com');
    expect(res.status).toBe(200);
    expect(inserts()).toEqual([{ parent_email: 'parent@example.com', child_id: 's1' }]);
    expect((await link({ childEmail: 'kid@example.com', code })).status).toBe(400);
  });

  test('a code for one parent does not work for another parent', async () => {
    await link({ childEmail: 'kid@example.com' });
    const res = await link({ childEmail: 'kid@example.com', code: sentCode() }, 'stranger@example.com');
    expect(res.status).toBe(400);
    expect(inserts()).toEqual([]);
  });

  test('five wrong codes end it, even if the next one is right', async () => {
    await link({ childEmail: 'kid@example.com' });
    const code = sentCode();
    for (let i = 0; i < 5; i += 1) expect((await link({ childEmail: 'kid@example.com', code: '000000' })).status).toBe(400);
    expect((await link({ childEmail: 'kid@example.com', code })).status).toBe(400);
    expect(inserts()).toEqual([]);
  });

  test('many guesses at the same moment do not get more tries', async () => {
    await link({ childEmail: 'kid@example.com' });
    const code = sentCode();
    const all = await Promise.all([...Array(20).fill('000000'), code].map((c) => link({ childEmail: 'kid@example.com', code: c })));
    expect(all.filter((r) => r.body.error === 'This code is not correct. Please try again.').length).toBeLessThan(5);
  });

  test('an expired code is refused', async () => {
    await link({ childEmail: 'kid@example.com' });
    const code = sentCode();
    for (const v of mockCodes.values()) v.expiresAt = Date.now() - 1;
    expect((await link({ childEmail: 'kid@example.com', code })).body.error).toMatch(/expired/);
    expect(inserts()).toEqual([]);
  });

  test('asking again within a minute does not send a second email', async () => {
    await link({ childEmail: 'kid@example.com' });
    expect((await link({ childEmail: 'kid@example.com' })).status).toBe(202);
    expect(mockSendParentLinkCode).toHaveBeenCalledTimes(1);
  });

  test.each(['kid_ch1@aivorah.student', 's1@aivorah.demo'])('%s has no inbox: only the school can link it', async (email) => {
    mockSb.setTable('users', { data: { ...KID, email }, error: null });
    const res = await link({ childEmail: email });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/ask the school/);
    expect(mockSendParentLinkCode).not.toHaveBeenCalled();
    expect(inserts()).toEqual([]);
  });

  test('an already linked child -> 409, no email', async () => {
    mockSb.setTable('parent_children', { data: { child_id: 's1' }, error: null });
    expect((await link({ childEmail: 'kid@example.com' })).status).toBe(409);
    expect(mockSendParentLinkCode).not.toHaveBeenCalled();
  });

  test('link-created (new accounts) refuses the email of someone else’s student and changes nothing', async () => {
    const res = await request(app).post('/parent/stranger@example.com/children/link-created').set('Authorization', 'Bearer stranger@example.com')
      .send({ firebaseUid: 'x', name: 'New', email: 'kid@example.com', grade: 'Grade 3', curriculum: 'CBSE' });
    expect(res.status).toBe(409);
    expect(inserts()).toEqual([]);
    const upserts = mockSb.supabase.from.mock.results.flatMap((r) => r.value.upsert.mock.calls);
    expect(upserts).toEqual([]);
  });

  // Regression: this route used to look up childEmail with a plain
  // .eq('email', ...).single() and NO role filter — any registered account
  // (a teacher's, another parent's) linked successfully as if it were a
  // child. Same bug independently found and fixed in the monolith's copy.
  test('a real TEACHER email is rejected as "not found", not linked as a child', async () => {
    mockSb.setTable('users', { data: { id: 't1', name: 'Teacher', email: 'teacher@example.com', grade: null, school: 'X', role: 'teacher' }, error: null });

    const res = await request(app)
      .post('/parent/parent@example.com/children').set('Authorization', 'Bearer parent@example.com')
      .send({ childEmail: 'teacher@example.com' });

    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/no student found/i);
  });

  test('a real PARENT email is rejected as "not found", not linked as a child', async () => {
    mockSb.setTable('users', { data: { id: 'p2', name: 'Other Parent', email: 'other-parent@example.com', grade: null, school: 'X', role: 'parent' }, error: null });

    const res = await request(app)
      .post('/parent/parent@example.com/children').set('Authorization', 'Bearer parent@example.com')
      .send({ childEmail: 'other-parent@example.com' });

    expect(res.status).toBe(404);
  });

  test('a genuinely unregistered email is rejected as "not found"', async () => {
    mockSb.setTable('users', { data: null, error: null });

    const res = await request(app)
      .post('/parent/parent@example.com/children').set('Authorization', 'Bearer parent@example.com')
      .send({ childEmail: 'nobody@example.com' });

    expect(res.status).toBe(404);
  });
});

describe('GET /parent/:parentEmail/children', () => {
  test('no linked children -> empty array', async () => {
    mockSb.setTable('parent_children', { data: [], error: null });

    const res = await request(app).get('/parent/parent@example.com/children').set('Authorization', 'Bearer parent@example.com');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('returns each linked child with stats and totalTopics from learning-paths-service', async () => {
    mockSb.setTable('parent_children', {
      data: [
        {
          child_id: 'child-1',
          added_at: '2026-01-01T00:00:00.000Z',
          users: { id: 'child-1', name: 'Riya', email: 'riya@example.com', grade: 'Grade 11', curriculum: 'CBSE', school: 'Hyderabad International' },
        },
      ],
      error: null,
    });
    mockSb.setTable('student_stats', {
      data: [{ student_id: 'child-1', xp_points: 500, level: 2, current_streak: 4, study_time_minutes: 120, completed_topics: ['a', 'b'], last_active_date: new Date().toISOString().split('T')[0] }],
      error: null,
    });
    global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ totalTopics: 17 }) });

    const res = await request(app).get('/parent/parent@example.com/children').set('Authorization', 'Bearer parent@example.com');

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({
      id: 'child-1',
      name: 'Riya',
      email: 'riya@example.com',
      grade: 'Grade 11',
      curriculum: 'CBSE',
      profileGrade: 'Grade 11',
      profileCurriculum: 'CBSE',
      school: 'Hyderabad International',
      totalTopics: 17,
      xpPoints: 500,
      level: 2,
      currentStreak: 4,
      studyTimeMinutes: 120,
      completedTopics: ['a', 'b'],
    });
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/curriculum/topic-count?curriculum=CBSE&grade=Grade%2011'),
    );
  });

  test('learning-paths-service unreachable -> totalTopics falls back to 0, list still returns', async () => {
    mockSb.setTable('parent_children', {
      data: [{ child_id: 'child-1', added_at: null, users: { id: 'child-1', name: 'Kai', email: 'kai@example.com', grade: 'Grade 3', curriculum: 'IB PYP', school: '' } }],
      error: null,
    });
    mockSb.setTable('student_stats', { data: [], error: null });
    global.fetch.mockRejectedValueOnce(new Error('network error'));

    const res = await request(app).get('/parent/parent@example.com/children').set('Authorization', 'Bearer parent@example.com');

    expect(res.status).toBe(200);
    expect(res.body[0].totalTopics).toBe(0);
  });

  test('unset grade/curriculum -> defaults stay, but profileGrade/profileCurriculum are empty', async () => {
    mockSb.setTable('parent_children', {
      data: [{ child_id: 'child-1', added_at: null, users: { id: 'child-1', name: 'New', email: 'new@example.com', grade: null, curriculum: null, school: '' } }],
      error: null,
    });
    mockSb.setTable('student_stats', { data: [], error: null });
    global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ totalTopics: 0 }) });

    const res = await request(app).get('/parent/parent@example.com/children').set('Authorization', 'Bearer parent@example.com');

    expect(res.status).toBe(200);
    expect(res.body[0]).toMatchObject({ grade: 'Grade 3', curriculum: 'IB PYP', profileGrade: '', profileCurriculum: '' });
  });

  test('legacy NCERT on the users row -> profileCurriculum is CBSE', async () => {
    mockSb.setTable('parent_children', {
      data: [{ child_id: 'child-1', added_at: null, users: { id: 'child-1', name: 'Asha', email: 'asha@example.com', grade: 'Grade 8', curriculum: 'NCERT', school: '' } }],
      error: null,
    });
    mockSb.setTable('student_stats', { data: [], error: null });
    global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ totalTopics: 0 }) });

    const res = await request(app).get('/parent/parent@example.com/children').set('Authorization', 'Bearer parent@example.com');

    expect(res.status).toBe(200);
    expect(res.body[0]).toMatchObject({ curriculum: 'CBSE', profileCurriculum: 'CBSE', profileGrade: 'Grade 8' });
  });

  test('supabase error on the parent_children lookup -> 500', async () => {
    mockSb.setTable('parent_children', { data: null, error: { message: 'db down' } });

    const res = await request(app).get('/parent/parent@example.com/children').set('Authorization', 'Bearer parent@example.com');

    expect(res.status).toBe(500);
  });
});
