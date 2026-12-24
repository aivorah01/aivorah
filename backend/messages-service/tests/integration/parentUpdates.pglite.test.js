// The parent's weekly report and tips on a real Postgres (PGlite) with every
// migration in database/. Run with `npm run test:db`; skipped otherwise.
const path = require('path');

const MIGRATIONS = path.join(__dirname, '..', '..', '..', '..', 'database', 'supabase', 'migrations');
const READY = `${process.execArgv.join(' ')} ${process.env.NODE_OPTIONS || ''}`.includes('--experimental-vm-modules');

const mockDb = { client: null };
jest.mock('../../services/supabase', () => ({ from: (...a) => mockDb.client.from(...a), rpc: (...a) => mockDb.client.rpc(...a) }));
jest.mock('../../services/firebaseAdmin', () => ({ auth: () => ({ verifyIdToken: async (email) => ({ uid: email, email }) }) }));

const request = require('supertest');
const { createPgliteSupabase } = require('../../../school-admin-service/tests/helpers/pgliteSupabase');
const updates = require('../../services/parentUpdates');
const app = require('../../index');

const id = (n) => `aaaaaaaa-0000-4000-8000-00000000000${n}`;
const PARENT = { userId: id(1), email: 'mom@x.test', role: 'parent' };
const NOW = new Date('2026-12-24T11:00:00Z');
const wrong = JSON.stringify(Array(5).fill({ type: 'mcq', isCorrect: false, attempts: 2, hintShown: true }));
const db = (sql) => mockDb.client.db.query(sql).then((r) => r.rows);
const made = () => db('select recipient_id, type, child_id, title, body, data from notifications order by type desc, title');
const online = (who = PARENT, now = NOW) => { updates.__reset(); return updates.parentOnline(who, now); };

(READY ? describe : describe.skip)('weekly report and tips for parents', () => {
  jest.setTimeout(60000);
  beforeAll(async () => {
    mockDb.client = await createPgliteSupabase(MIGRATIONS);
    await mockDb.client.db.exec(`
      insert into users (id, name, email, role, status, created_at) values
        ('${id(1)}', 'Mom', 'mom@x.test', 'parent', 'active', '2026-10-01'), ('${id(2)}', 'Asha', 'asha@x.test', 'student', 'active', '2026-10-01'),
        ('${id(3)}', 'Bala', 'bala@x.test', 'student', 'active', '2026-12-23'), ('${id(4)}', 'Other', 'other@x.test', 'student', 'active', '2026-10-01');
      insert into parent_children (parent_email, child_id) values ('mom@x.test', '${id(2)}'), ('mom@x.test', '${id(3)}');
      insert into topic_attempts (student_id, topic, subject, grade, total_questions, correct_answers, score, per_question_results, created_at) values
        ('${id(2)}', 'Decimals', 'Mathematics', '5', 5, 0, 0, '${wrong}', '2026-12-18T06:00:00Z'),
        ('${id(4)}', 'Light', 'Science', '5', 5, 0, 0, '${wrong}', '2026-12-18T06:00:00Z');`);
  });
  beforeEach(async () => { await db('delete from notifications'); await db('delete from user_preferences'); });

  test('makes one report and one tip, only about the own child, however often the app calls', async () => {
    await online(); await online(); await Promise.all([online(), online()]);
    const rows = await made();
    // Bala joined after that week ended and has not practised: nothing to say yet.
    expect(rows.map((r) => [r.recipient_id, r.type, r.child_id])).toEqual([[id(1), 'weekly_report', id(2)], [id(1), 'progress_nudge', id(2)]]);
    expect(rows[0].body).toContain('1 practice test, average 0%');
    expect(rows[1]).toMatchObject({ title: 'Asha needs help with Decimals', data: { childId: id(2), topic: 'Decimals' } });
    // The next day: the same test is not told again. The next week: a new report for each child.
    await online(PARENT, new Date('2026-12-25T05:00:00Z'));
    await expect(made()).resolves.toHaveLength(2);
    await online(PARENT, new Date('2026-12-28T05:00:00Z'));
    expect((await made()).filter((r) => r.type === 'weekly_report').map((r) => r.title)).toEqual(['Weekly report: Asha', 'Weekly report: Asha', 'Weekly report: Bala']);
  });

  test.each([['weeklyReport', ['progress_nudge']], ['progressNudges', ['weekly_report']]])('%s off: that one is not made', async (off, left) => {
    await db(`insert into user_preferences (user_email, data) values ('mom@x.test', '{"${off}": false}')`);
    await online();
    expect((await made()).map((r) => r.type)).toEqual(left);
  });

  test('students get none, and the check runs once in 15 minutes', async () => {
    await online({ userId: id(2), email: 'asha@x.test', role: 'student' });
    await online();
    await db('delete from notifications');
    await updates.parentOnline(PARENT, new Date(NOW.getTime() + updates.EVERY_MS - 1));
    await expect(made()).resolves.toHaveLength(0);
    await updates.parentOnline(PARENT, new Date(NOW.getTime() + updates.EVERY_MS));
    await expect(made()).resolves.toHaveLength(2);
  });

  test('the bell call makes them and then lists them', async () => {
    updates.__reset();
    const bell = () => request(app).get('/notifications').set({ Authorization: 'Bearer mom@x.test' });
    expect((await bell()).status).toBe(200);
    for (let i = 0; i < 50 && !(await made()).length; i += 1) await new Promise((r) => setTimeout(r, 20));
    expect((await bell()).body.items.map((n) => n.type)).toContain('weekly_report');
  });
});
