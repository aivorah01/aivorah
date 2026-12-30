// The gate in shared/access.js: who may call what.
const { test } = require('node:test');
const assert = require('node:assert');
const { Readable } = require('node:stream');
const { createAccess, withInternalKey, INTERNAL_HEADER } = require('../shared/access');

const id = (n) => `00000000-0000-0000-0000-00000000000${n}`;
const USERS = [
  { id: id(1), email: 'kid@x.com', role: 'student', school_id: 'A' },
  { id: id(2), email: 'other@x.com', role: 'student', school_id: 'B' },
  { id: id(3), email: 'parent@x.com', role: 'parent', school_id: null },
  { id: id(4), email: 'teacher@x.com', role: 'teacher', school_id: 'A' },
  { id: id(5), email: 'tutor@x.com', role: 'teacher', school_id: null },
  { id: id(6), email: 'head@x.com', role: 'school_admin', school_id: 'A' },
  { id: id(7), email: 'boss@x.com', role: 'super_admin', school_id: null },
];
function make(extra = {}) {
  const db = {
    users: USERS.map((u) => ({ ...u })),
    parent_children: [{ parent_email: 'parent@x.com', child_id: id(1) }],
    teacher_student: [{ teacher_id: id(5), student_id: id(2) }],
    assignments: [{ id: 'as1', created_by_id: id(4), student_id: id(1) }],
    schedule_events: [{ id: 'ev1', student_id: id(1), created_by_id: id(4) }],
    parent_daily_tasks: [],
    ...extra,
  };
  const from = (table) => {
    let rows = db[table];
    const chain = {
      select: () => chain, limit: () => chain,
      eq: (k, v) => { rows = rows.filter((r) => r[k] === v); return chain; },
      maybeSingle: async () => ({ data: rows[0] || null, error: null }),
      then: (ok, no) => Promise.resolve({ data: rows, error: null }).then(ok, no),
    };
    return chain;
  };
  const check = createAccess({
    supabase: { from },
    adminEmails: () => new Set(['admin@x.com']),
    verifyIdToken: async (t) => {
      if (t === 'down') throw new Error('cert fetch failed: 500');
      if (!t.includes('@')) throw new Error('bad token');
      return { email: t };
    },
  });
  /** Answers the status: 200 when the request may go on. */
  const ask = async (who, line, body, headers = {}) => {
    const [method, full] = line.split(' ');
    const m = /^\/([a-z-]+)(.*)$/.exec(full);
    const text = body === undefined ? '' : JSON.stringify(body);
    const req = Readable.from(text ? [Buffer.from(text)] : []);
    Object.assign(req, { method, url: full, socket: {}, headers: {
      ...(who ? { authorization: `Bearer ${who}` } : {}),
      ...(text ? { 'content-type': 'application/json', 'content-length': String(text.length) } : {}), ...headers,
    } });
    const refused = await check(req, {}, m[1], m[2] || '/');
    ask.body = req.body;
    return refused ? refused.status : 200;
  };
  return { db, ask };
}

test('without a sign-in only the public routes answer', async () => {
  const { ask } = make();
  for (const line of [
    `GET /students/student/${id(1)}`, 'GET /students/teacher/teacher@x.com/students/template.csv',
    'GET /profile/user/preferences?email=kid@x.com', 'PATCH /profile/user/profile', 'GET /challenges/challenges',
    'GET /assignments/assignments', 'GET /learning-paths/anything', 'GET /auth/user/anything',
    'GET /school-admin/overview?adminEmail=head@x.com',
  ]) assert.equal(await ask(null, line), 401, line);
  assert.equal(await ask('rubbish', 'GET /challenges/challenges'), 401);
  assert.equal(await ask('down', 'GET /challenges/challenges'), 503, 'Google not reachable is not "signed out"');
  for (const line of [
    'GET /auth/health', 'GET /auth/user/role?email=a@b.c', 'POST /auth/user/send-password-reset',
    'POST /auth/website/demo-request', 'GET /bedtime-stories/sounds/rain.mp3', 'GET /learning-paths/papers/pdf?x=1',
    'POST /assignments/quiz/grade-answer', 'OPTIONS /profile/user/profile',
  ]) assert.equal(await ask(null, line), 200, line);
});

test('a public route has a limit per address', async () => {
  const { ask } = make();
  const from = (ip) => ({ 'x-forwarded-for': `1.1.1.1, ${ip}` });
  for (let i = 0; i < 60; i++) assert.equal(await ask(null, 'POST /auth/user/send-password-reset', undefined, from('9.9.9.9')), 200);
  assert.equal(await ask(null, 'POST /auth/user/send-password-reset', undefined, from('9.9.9.9')), 429);
  assert.equal(await ask(null, 'POST /auth/user/send-password-reset', undefined, from('8.8.8.8')), 200);
});

test('a student is seen by themselves, their parent, their teachers and admins only', async () => {
  const { ask } = make();
  const seen = { 'kid@x.com': 200, 'parent@x.com': 200, 'teacher@x.com': 200, 'head@x.com': 200, 'boss@x.com': 200, 'admin@x.com': 200, 'other@x.com': 403, 'tutor@x.com': 403, 'nobody@x.com': 403 };
  for (const [who, status] of Object.entries(seen)) {
    assert.equal(await ask(who, `GET /students/student/${id(1)}`), status, who);
    assert.equal(await ask(who, 'GET /profile/user/preferences?email=kid%40x.com'), status, who);
    assert.equal(await ask(who, `GET /leaderboard/student/${id(1)}/stats`), status, who);
  }
  assert.equal(await ask('tutor@x.com', `GET /students/student/${id(2)}`), 200, 'linked by hand, no school');
});

test('nobody changes another account', async () => {
  const { ask } = make();
  assert.equal(await ask('kid@x.com', 'PATCH /profile/user/profile', { email: 'KID@x.com', name: 'K' }), 200);
  assert.deepEqual(ask.body, { email: 'KID@x.com', name: 'K' }, 'the service still gets the body');
  for (const who of ['other@x.com', 'parent@x.com', 'teacher@x.com', 'boss@x.com']) {
    assert.equal(await ask(who, 'PATCH /profile/user/profile', { email: 'kid@x.com' }), 403, who);
  }
  assert.equal(await ask('kid@x.com', 'PATCH /profile/user/profile'), 403, 'no body');
  assert.equal(await ask('parent@x.com', 'GET /parental-controls/parent/teacher@x.com/settings'), 403);
});

test('teacher pages need that teacher, not a student', async () => {
  const { ask } = make();
  assert.equal(await ask('teacher@x.com', 'GET /students/teacher/teacher@x.com/students'), 200);
  assert.equal(await ask('tutor@x.com', 'GET /students/teacher/teacher@x.com/students'), 403);
  assert.equal(await ask('kid@x.com', 'POST /students/teacher/kid@x.com/students'), 403);
});

test('assignments and events are changed by the person who made them', async () => {
  const { ask } = make();
  assert.equal(await ask('teacher@x.com', 'DELETE /assignments/assignments/as1'), 200);
  assert.equal(await ask('tutor@x.com', 'DELETE /assignments/assignments/as1'), 403);
  assert.equal(await ask('teacher@x.com', 'PUT /assignments/assignments/as1/complete', {}), 200);
  assert.equal(await ask('kid@x.com', 'PUT /assignments/assignments/as1/complete', { studentId: id(1) }), 200);
  assert.equal(await ask('kid@x.com', 'PUT /assignments/assignments/as1/complete', { studentId: id(2) }), 403);
  assert.equal(await ask('kid@x.com', 'DELETE /schedule/schedule/ev1'), 403);
  assert.equal(await ask('kid@x.com', 'GET /schedule/schedule/event/ev1'), 200);
  assert.equal(await ask('other@x.com', 'GET /schedule/schedule/event/ev1'), 403);
  assert.equal(await ask('parent@x.com', 'POST /daily-habits/habits/parent-tasks', { parentEmail: 'parent@x.com', childId: id(2) }), 403);
  assert.equal(await ask('tutor@x.com', 'POST /daily-habits/habits/parent-tasks', { parentEmail: 'parent@x.com', childId: id(2) }), 403);
  assert.equal(await ask('kid@x.com', 'GET /students/student/available-to-link?teacherEmail=teacher@x.com'), 403);
  assert.equal(await ask('teacher@x.com', 'DELETE /schedule/schedule/ev1'), 200);
});

test('a new link or role counts at once', async () => {
  const { db, ask } = make();
  assert.equal(await ask('parent@x.com', `GET /students/student/${id(2)}`), 403);
  db.parent_children.push({ parent_email: 'parent@x.com', child_id: id(2) });
  assert.equal(await ask('parent@x.com', `GET /students/student/${id(2)}`), 200);
  db.users.push({ id: id(8), email: 'new@x.com', role: null, school_id: null });
  assert.equal(await ask('new@x.com', 'GET /students/teacher/new@x.com/students'), 403);
  db.users.at(-1).role = 'teacher';
  assert.equal(await ask('new@x.com', 'GET /students/teacher/new@x.com/students'), 200);
});

test('tricks with the address do not help', async () => {
  const { ask } = make();
  assert.equal(await ask('other@x.com', 'GET /profile/user/preferences?email=other@x.com&email=kid@x.com'), 400);
  assert.equal(await ask('other@x.com', 'GET /profile/user/preferences?email[]=kid@x.com'), 400);
  assert.equal(await ask('other@x.com', `GET /students/STUDENT/${id(1)}`), 403);
  assert.equal(await ask('other@x.com', `GET /students/student/${id(1)}/`), 403);
  assert.equal(await ask('other@x.com', `GET /students/student//${id(1)}`), 400);
  assert.equal(await ask('other@x.com', 'GET /students/student/%E0%A4%A'), 400);
});

test('our own services may call each other, and only they', async () => {
  const { ask } = make();
  assert.equal(await ask(null, 'GET /challenges/challenges', undefined, { [INTERNAL_HEADER]: 'guess' }), 401);
  const calls = [];
  const f = withInternalKey((url, init) => calls.push([url, new Headers(init?.headers).get(INTERNAL_HEADER)]), 'http://127.0.0.1:4000');
  f('http://127.0.0.1:4000/auth/x'); f('http://127.0.0.1:40001/x'); f('https://example.com/');
  assert.ok(calls[0][1]); assert.equal(calls[1][1], null); assert.equal(calls[2][1], null);
  assert.equal(await ask(null, 'GET /challenges/challenges', undefined, { [INTERNAL_HEADER]: calls[0][1] }), 200);
});
