const { makeSupabaseMock } = require('../helpers/supabaseMock');
const mockSb = makeSupabaseMock();
jest.mock('../../services/supabase', () => mockSb.supabase);
jest.mock('../../services/firebaseAdmin', () => ({ auth: () => ({ verifyIdToken: async (token) => ({ email: token }) }) }));
const request = require('supertest');
const app = require('../../index');
const { shownStreak } = require('../../services/streak');

const get = () => request(app).get('/parent/mum@x.com/children/kid-1/learning-summary').set('Authorization', 'Bearer mum@x.com');
beforeEach(() => mockSb.reset());

describe('learning summary for a parent', () => {
  test('counts real tests, AI questions, study time and topics', async () => {
    mockSb.setTable('parent_children', { data: { child_id: 'kid-1', users: { email: 'kid@x.com' } }, error: null });
    mockSb.setTable('student_stats', { data: { study_time_minutes: 90, completed_topics: ['Fractions'] }, error: null });
    mockSb.setTable('topic_attempts', { data: [
      { topic: 'fractions', score: 100, total_questions: 0 }, // a finished topic, not a test
      { topic: 'Fractions', score: 50, total_questions: 5 },
      { topic: 'Decimals', score: 81, total_questions: 5 },
    ], error: null });
    mockSb.setTable('analytics_events', { data: null, count: 7, error: null });
    const res = await get();
    expect(res.body).toEqual({ totalMinutes: 90, totalAIChats: 7, avgScore: 66, topicCount: 2 });
  });

  test('a child with nothing yet has no average, not 0%', async () => {
    mockSb.setTable('parent_children', { data: { child_id: 'kid-1', users: { email: 'kid@x.com' } }, error: null });
    mockSb.setTable('topic_attempts', { data: [], error: null });
    expect((await get()).body).toEqual({ totalMinutes: 0, totalAIChats: 0, avgScore: null, topicCount: 0 });
  });

  test("another parent's child is refused", async () => {
    mockSb.setTable('parent_children', { data: null, error: null });
    expect((await get()).status).toBe(403);
  });
});

describe('looking at a child does not count as study', () => {
  const day = (ago) => new Date(Date.now() - ago * 86400000).toISOString().split('T')[0];

  test.each([[0, 5], [1, 5], [2, 0], [40, 0]])('last active %i days ago shows a streak of %i', (ago, streak) => {
    expect(shownStreak({ current_streak: 5, last_active_date: day(ago) })).toBe(streak);
  });

  test('GET /student/:id saves nothing and does not show an old day as today', async () => {
    mockSb.setTable('users', { data: { curriculum: 'CBSE', grade: 'Grade 5' }, error: null });
    mockSb.setTable('student_stats', { data: { student_id: 'kid-1', current_streak: 5, last_active_date: day(3), today_study_minutes: 30, today_xp: 10 }, error: null });
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ totalTopics: 4 }) });
    mockSb.supabase.from.mockClear();
    const res = await request(app).get('/student/kid-1');
    expect(res.body).toMatchObject({ currentStreak: 0, todayStudyMinutes: 0, todayXP: 0, lastActiveDate: day(3), totalTopics: 4 });
    for (const { value } of mockSb.supabase.from.mock.results) {
      for (const op of ['update', 'insert', 'upsert']) expect(value[op]).not.toHaveBeenCalled();
    }
  });
});
