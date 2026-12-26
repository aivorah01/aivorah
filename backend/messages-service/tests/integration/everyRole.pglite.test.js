// Who can message whom, and support tickets, on a real Postgres (PGlite) with
// every migration in database/. Run with `npm run test:db`; skipped otherwise.
const path = require('path');

const MIGRATIONS = path.join(__dirname, '..', '..', '..', '..', 'database', 'supabase', 'migrations');
const READY = `${process.execArgv.join(' ')} ${process.env.NODE_OPTIONS || ''}`.includes('--experimental-vm-modules');

const mockDb = { client: null };
jest.mock('../../services/supabase', () => ({ from: (...a) => mockDb.client.from(...a), rpc: (...a) => mockDb.client.rpc(...a) }));
// The token is the email, so every request says plainly who is signed in.
const mockAuth = { auth: () => ({ verifyIdToken: async (email) => ({ uid: email, email }) }) };
jest.mock('../../services/firebaseAdmin', () => mockAuth);
jest.mock('../../../platform-admin-service/services/firebaseAdmin', () => mockAuth);
jest.mock('../../services/push', () => ({ sendPush: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../services/realtime', () => ({ pushToUser: jest.fn(), attach: jest.fn() }));

const request = require('supertest');
const { createPgliteSupabase } = require('../../../school-admin-service/tests/helpers/pgliteSupabase');
const { pushToUser } = require('../../services/realtime');
const app = require('../../index');

const as = (email) => ({ Authorization: `Bearer ${email}` });
const send = (from, to, extra = {}, signedIn = from) => {
  const r = request(app).post('/messages');
  if (signedIn) r.set(as(signedIn));
  return r.send({ senderEmail: from, senderName: 'Typed name', senderRole: 'teacher', recipientEmail: to, content: `hello from ${from}`, ...extra });
};
const thread = (me, other, signedIn = me) => {
  const r = request(app).get(`/messages/thread?userEmail=${me}&otherEmail=${other}`);
  return signedIn ? r.set(as(signedIn)) : r;
};
const contacts = async (me, role) => (await request(app).get(`/messages/contacts?userEmail=${me}&role=${role}`).set(as(me))).body;

const ASHA = 'asha@s.test';       // student, 5 A
const BALA = 'bala@s.test';       // student, 5 A (classmate)
const CHITRA = 'chitra@s.test';   // student, 5 B
const DEV = 'dev@other.test';     // student, 5 A at another school
const TARA = 'tara@s.test';       // teaches Asha
const UMA = 'uma@s.test';         // teacher, same school, does not teach Asha
const PAVAN = 'pavan@s.test';     // Asha's parent
const QADIR = 'qadir@s.test';     // Bala's parent
const HEAD = 'head@s.test';       // school admin
const TEAM = 'team@support.test'; // Aivorah team

(READY ? describe : describe.skip)('messages and support for every role', () => {
  jest.setTimeout(60000);

  beforeAll(async () => {
    process.env.ADMIN_EMAILS = TEAM;
    mockDb.client = await createPgliteSupabase(MIGRATIONS);
    await mockDb.client.db.exec(`
      insert into schools (id, name) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Alpha'), ('aaaaaaaa-0000-4000-8000-000000000002', 'Beta');
      insert into users (name, email, role, school_id, grade, section, status)
      select v.name, v.email, v.role, v.school::uuid, v.grade, v.section, 'active' from (values
        ('Asha',   '${ASHA}',   'student', 'aaaaaaaa-0000-4000-8000-000000000001', 'Grade 5', 'A'),
        ('Bala',   '${BALA}',   'student', 'aaaaaaaa-0000-4000-8000-000000000001', 'Grade 5', 'A'),
        ('Chitra', '${CHITRA}', 'student', 'aaaaaaaa-0000-4000-8000-000000000001', 'Grade 5', 'B'),
        ('Dev',    '${DEV}',    'student', 'aaaaaaaa-0000-4000-8000-000000000002', 'Grade 5', 'A'),
        ('Tara',   '${TARA}',   'teacher', 'aaaaaaaa-0000-4000-8000-000000000001', null, null),
        ('Uma',    '${UMA}',    'teacher', 'aaaaaaaa-0000-4000-8000-000000000001', null, null),
        ('Pavan',  '${PAVAN}',  'parent',  'aaaaaaaa-0000-4000-8000-000000000001', null, null),
        ('Qadir',  '${QADIR}',  'parent',  'aaaaaaaa-0000-4000-8000-000000000001', null, null),
        ('Head',   '${HEAD}',   'school_admin', 'aaaaaaaa-0000-4000-8000-000000000001', null, null)
      ) as v(name, email, role, school, grade, section);
      insert into teacher_student (teacher_id, student_id, subject) select t.id, s.id, 'Maths' from users t, users s where t.email = '${TARA}' and s.email in ('${ASHA}', '${BALA}');
      insert into parent_children (parent_email, child_id) select '${PAVAN}', id from users where email = '${ASHA}';
      insert into parent_children (parent_email, child_id) select '${QADIR}', id from users where email = '${BALA}';`);
  });

  const PAIRS = [
    ['student', ASHA, 'student', BALA], ['student', ASHA, 'teacher', TARA], ['student', ASHA, 'parent', PAVAN],
    ['student', ASHA, 'school_admin', HEAD], ['teacher', TARA, 'parent', PAVAN], ['teacher', TARA, 'teacher', UMA],
    ['teacher', TARA, 'school_admin', HEAD], ['parent', PAVAN, 'school_admin', HEAD],
  ];

  test.each(PAIRS)('%s %s and %s %s find each other, write both ways, and the messages stay', async (roleA, a, roleB, b) => {
    expect((await contacts(a, roleA)).map((c) => c.email)).toContain(b);
    expect((await contacts(b, roleB)).map((c) => c.email)).toContain(a);
    expect((await send(a, b)).status).toBe(200);
    expect((await send(b, a)).status).toBe(200);
    for (const [me, role, other] of [[a, roleA, b], [b, roleB, a]]) {
      expect((await thread(me, other)).body.map((m) => m.content)).toEqual([`hello from ${a}`, `hello from ${b}`]);
      const list = (await request(app).get(`/messages/conversations?userEmail=${me}&role=${role}`).set(as(me))).body;
      expect(list.find((c) => c.otherEmail === other)).toMatchObject({ unreadCount: 1 });
    }
  });

  test.each([
    ['a student in another section', ASHA, CHITRA], ['a student at another school', ASHA, DEV],
    ["a classmate's parent", ASHA, QADIR], ['a teacher who does not teach them', ASHA, UMA], ['a stranger with no account', ASHA, 'nobody@x.test'],
  ])('a student cannot message %s, and is not messaged by them', async (_who, student, other) => {
    expect((await contacts(student, 'student')).map((c) => c.email)).not.toContain(other);
    expect((await send(student, other)).status).toBe(403);
    expect((await send(other, student)).status).toBe(403);
  });

  test('nobody can read or write a student conversation without being signed in as one of the two', async () => {
    const [m] = (await thread(ASHA, BALA)).body;
    for (const who of [null, TARA]) {
      expect((await send(ASHA, BALA, {}, who)).status).toBe(401);
      expect((await thread(ASHA, BALA, who)).status).toBe(401);
      const edit = request(app).patch(`/messages/${m.id}`).send({ senderEmail: ASHA, content: 'changed' });
      expect((await (who ? edit.set(as(who)) : edit)).status).toBe(401);
      const del = request(app).delete(`/messages/${m.id}`).send({ senderEmail: ASHA });
      expect((await (who ? del.set(as(who)) : del)).status).toBe(401);
    }
    // Signed in, but not one of the two people in it.
    expect((await request(app).post(`/messages/${m.id}/react`).set(as(TARA)).send({ userEmail: TARA, emoji: '👍' })).status).toBe(401);
    expect((await request(app).get(`/messages/conversations?userEmail=${ASHA}&role=student`)).status).toBe(401);
    expect((await request(app).get(`/messages/contacts?userEmail=${ASHA}&role=teacher`)).status).toBe(401);
    expect((await request(app).get(`/messages/contacts?userEmail=${TARA}&role=teacher`)).status).toBe(401);
    expect((await request(app).get(`/messages/unread-count?userEmail=${BALA}`)).status).toBe(401);
  });

  test('a student message uses the account name and role, sends no text over the live socket, and no files between students', async () => {
    pushToUser.mockClear();
    const { body } = await send(ASHA, BALA);
    expect(body).toMatchObject({ sender_name: 'Asha', sender_role: 'student', recipient_name: 'Bala' });
    expect(pushToUser).toHaveBeenCalledWith(BALA, { type: 'message' });
    const file = { attachmentUrl: 'https://x/f.png', attachmentName: 'f.png' };
    expect((await send(ASHA, BALA, file)).status).toBe(403);
    expect((await send(ASHA, TARA, file)).status).toBe(200);
  });

  test('adults message each other signed in only, and a student can write to Aivorah', async () => {
    expect((await send(TARA, PAVAN)).status).toBe(200);
    for (const who of [null, UMA]) {
      expect((await send(TARA, PAVAN, {}, who)).status).toBe(401);
      expect((await thread(TARA, PAVAN, who)).status).toBe(401);
    }
    expect((await send(ASHA, 'system@aivorah.com')).status).toBe(200);
  });

  test.each([['student', ASHA], ['teacher', TARA], ['parent', PAVAN], ['school admin', HEAD]])('a %s ticket is saved, answered, reopened and closed', async (_role, me) => {
    const made = await request(app).post('/support/tickets').set(as(me)).send({ subject: ' Login ', message: 'It broke' });
    expect(made.status).toBe(201);
    const { id, number } = made.body.ticket;
    expect(made.body.ticket).toMatchObject({ subject: 'Login', status: 'open', messages: [{ from: 'user', body: 'It broke' }] });

    const all = await request(app).get('/support/admin/tickets?status=open').set(as(TEAM));
    expect(all.body.tickets.find((t) => t.id === id).user.email).toBe(me);
    const reply = await request(app).post(`/support/admin/tickets/${id}/messages`).set(as(TEAM)).send({ message: 'Fixed now' });
    expect(reply.body.ticket.status).toBe('answered');

    const mine = (await request(app).get('/support/tickets').set(as(me))).body.tickets.find((t) => t.id === id);
    expect(mine.messages.map((m) => [m.from, m.body])).toEqual([['user', 'It broke'], ['team', 'Fixed now']]);
    expect(JSON.stringify(mine)).not.toContain(TEAM); // the team member stays private
    const bell = (await thread(me, 'system@aivorah.com')).body.map((m) => m.content).join('\n');
    expect(bell).toContain(`Support replied to ticket #${number}`);

    const again = await request(app).post(`/support/tickets/${id}/messages`).set(as(me)).send({ message: 'Still broken' });
    expect(again.body.ticket.status).toBe('open');
    expect((await request(app).post(`/support/tickets/${id}/close`).set(as(me))).body.ticket.status).toBe('closed');
  });

  test('support ticks: sent while the other side is away, delivered when their app opens, seen when they open the ticket', async () => {
    const ticks = require('../../services/supportTicks');
    const now = jest.spyOn(Date, 'now');
    const later = () => { const t = Date.now() + ticks.ONLINE_MS + 1; now.mockReturnValue(t); };
    const ticketFor = async (who, path, id) => (await request(app).get(path).set(as(who))).body.tickets.find((t) => t.id === id);
    const mine = (id) => ticketFor(PAVAN, '/support/tickets', id);
    const teams = (id) => ticketFor(TEAM, '/support/admin/tickets', id);
    try {
      ticks.__reset();
      const { id, messages } = (await request(app).post('/support/tickets').set(as(PAVAN)).send({ subject: 'Ticks', message: 'one' })).body.ticket;
      expect(messages[0]).toMatchObject({ deliveredAt: null, seenAt: null });
      expect((await mine(id)).messages[0].deliveredAt).toBeNull(); // looking at it yourself changes nothing

      await teams(id); // the team opens its page
      expect((await mine(id)).messages[0]).toMatchObject({ deliveredAt: expect.any(String), seenAt: null });
      expect((await request(app).post(`/support/admin/tickets/${id}/seen`).set(as(TEAM))).status).toBe(200);
      expect((await mine(id)).messages[0].seenAt).toEqual(expect.any(String));

      // The parent is online, so a reply is delivered at once but not seen.
      const online = (await request(app).post(`/support/admin/tickets/${id}/messages`).set(as(TEAM)).send({ message: 'two' })).body.ticket;
      expect(online.messages[1]).toMatchObject({ deliveredAt: expect.any(String), seenAt: null });

      later(); // the parent closes the app
      const away = (await request(app).post(`/support/admin/tickets/${id}/messages`).set(as(TEAM)).send({ message: 'three' })).body.ticket;
      expect(away.messages[2]).toMatchObject({ deliveredAt: null, seenAt: null });

      await request(app).get('/notifications/unread-count').set(as(PAVAN)); // opens the app, on any page
      let reply;
      for (let i = 0; i < 50 && !reply?.deliveredAt; i += 1) reply = (await teams(id)).messages[2];
      expect(reply).toMatchObject({ deliveredAt: expect.any(String), seenAt: null });

      expect((await request(app).post(`/support/tickets/${id}/seen`).set(as(UMA))).status).toBe(404); // not her ticket
      expect((await request(app).post(`/support/admin/tickets/${id}/seen`).set(as(PAVAN))).status).toBe(403);
      expect((await teams(id)).messages[2].seenAt).toBeNull();
      await request(app).post(`/support/tickets/${id}/seen`).set(as(PAVAN));
      expect((await teams(id)).messages.every((m) => m.seenAt)).toBe(true);
    } finally {
      now.mockRestore();
      ticks.__reset();
    }
  });

  test('tickets are private to their owner, and the team pages are for the team only', async () => {
    const { id } = (await request(app).get('/support/tickets').set(as(TARA))).body.tickets[0];
    expect((await request(app).post(`/support/tickets/${id}/messages`).set(as(UMA)).send({ message: 'x' })).status).toBe(404);
    expect((await request(app).post(`/support/tickets/${id}/close`).set(as(UMA))).status).toBe(404);
    expect((await request(app).get('/support/tickets').set(as(UMA))).body.tickets).toEqual([]);
    expect((await request(app).get('/support/tickets')).status).toBe(401);
    expect((await request(app).get('/support/admin/tickets').set(as(HEAD))).status).toBe(403);
    expect((await request(app).post(`/support/admin/tickets/${id}/messages`).set(as(HEAD)).send({ message: 'x' })).status).toBe(403);
    expect((await request(app).post('/support/tickets').set(as(TARA)).send({ subject: 'x', message: ' ' })).status).toBe(400);
  });
});
