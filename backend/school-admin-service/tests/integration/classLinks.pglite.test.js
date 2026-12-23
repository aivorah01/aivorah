// Putting a student in a class connects them with that class's teachers at once,
// whichever way it is done (school admin, teacher or platform admin), on a real
// Postgres (PGlite) with every migration. Nothing here opens a teacher's student list.
//
// Run: npm run test:db (see teacherAssignments.pglite.test.js). Skipped otherwise.
const fs = require('fs');
const path = require('path');

const DB_DIR = process.env.AIVORAH_DB_DIR || path.join(__dirname, '..', '..', '..', '..', 'database');
const MIGRATIONS = path.join(DB_DIR, 'supabase', 'migrations');
const VM_MODULES = `${process.execArgv.join(' ')} ${process.env.NODE_OPTIONS || ''}`.includes('--experimental-vm-modules');
const READY = VM_MODULES && fs.existsSync(path.join(MIGRATIONS, '0041_teacher_class_assignments.sql'));

process.env.GROQ_API_KEY = process.env.GROQ_API_KEY || 'test';
const mockDb = { client: null };
const mockSupabase = { from: (...a) => mockDb.client.from(...a), rpc: (...a) => mockDb.client.rpc(...a) };
const mockNoMail = () => new Proxy({}, { get: () => async () => ({}) });
const mockFirebase = { auth: () => ({
  verifyIdToken: async (t) => ({ email: t }),
  getUserByEmail: async () => { throw Object.assign(new Error('none'), { code: 'auth/user-not-found' }); },
  createUser: async () => ({ uid: `fb-${Math.random()}` }),
  deleteUser: async () => {},
  generatePasswordResetLink: async () => 'https://example.test/reset',
}) };
jest.mock('../../services/supabase', () => mockSupabase);
jest.mock('../../../students-service/services/supabase', () => mockSupabase);
jest.mock('../../../messages-service/services/supabase', () => mockSupabase);
jest.mock('../../../platform-admin-service/services/supabase', () => mockSupabase);
jest.mock('../../services/mailer', () => mockNoMail());
jest.mock('../../../students-service/services/mailer', () => mockNoMail());
jest.mock('../../../platform-admin-service/services/mailer', () => mockNoMail());
jest.mock('../../../students-service/services/firebaseAdmin', () => mockFirebase);
jest.mock('../../../messages-service/services/firebaseAdmin', () => mockFirebase);
jest.mock('../../../platform-admin-service/services/firebaseAdmin', () => mockFirebase);
jest.mock('../../services/firebaseToken', () => ({ verifyIdToken: async (token) => ({ email: token }) }));
jest.mock('../../services/accountProvisioning', () => ({
  provisionAccount: async ({ email, generate, insertUser }) => {
    const login = email || await generate({ attempt: 0 });
    await insertUser(login);
    return { email: login, firebaseUid: 'fb', deleteFirebaseAccount: async () => {} };
  },
}));

const request = require('supertest');
const { createPgliteSupabase } = require('../helpers/pgliteSupabase');

const S = 'aaaaaaaa-0000-4000-8000-000000000001';
const HOME_A = '20000000-0000-4000-8000-000000000001'; // Home Class 8A
const HOME_B = '20000000-0000-4000-8000-000000000002'; // Home Class 8B
const MATHS = '20000000-0000-4000-8000-000000000003'; // Mathematics in 8A and 8B
const SCIENCE = '20000000-0000-4000-8000-000000000004'; // Science in 8A only
const KID = '10000000-0000-4000-8000-000000000001';
const ADMIN = 'admin@alpha.test';
const as = (email) => ({ Authorization: `Bearer ${email}` });
const q = async (sql, p) => (await mockDb.client.db.query(sql, p)).rows;

const IN_A = ['home.a: Homeroom', 'maths: Mathematics', 'science: Science'];
const IN_B = ['home.b: Homeroom', 'maths: Mathematics'];
const teachersOf = async (email) => (await q(
  `select split_part(t.email, '@', 1) || ': ' || l.subject as x from teacher_student l
   join users t on t.id = l.teacher_id join users s on s.id = l.student_id where s.email = $1 order by 1`, [email])).map((r) => r.x);

const describeDb = READY ? describe : describe.skip;
if (!READY) console.warn('classLinks.pglite: skipped (run `npm run test:db`)');

describeDb('a student put in a class is connected with its teachers', () => {
  jest.setTimeout(60000);
  let admin; let teacher; let messages; let platform;

  beforeAll(async () => {
    mockDb.client = await createPgliteSupabase(MIGRATIONS);
    await mockDb.client.db.exec(`
      insert into schools (id, name, curriculum, academic_structure) values ('${S}', 'Alpha', 'CBSE',
        '{"grades":[{"name":"Grade 8","sections":[{"name":"A","classTeacherEmail":"Home.A@alpha.test"},{"name":"B","classTeacherEmail":"home.b@alpha.test"}]}]}');
      insert into users (id, name, email, role, school, school_id, curriculum, status) values
        ('${HOME_A}', 'Home A', 'home.a@alpha.test', 'teacher', 'Alpha', '${S}', 'CBSE', 'active'),
        ('${HOME_B}', 'Home B', 'home.b@alpha.test', 'teacher', 'Alpha', '${S}', 'CBSE', 'active'),
        ('${MATHS}', 'Maths', 'maths@alpha.test', 'teacher', 'Alpha', '${S}', 'CBSE', 'active'),
        ('${SCIENCE}', 'Science', 'science@alpha.test', 'teacher', 'Alpha', '${S}', 'CBSE', 'active');
      insert into users (name, email, role, school_id, status) values
        ('Admin', '${ADMIN}', 'school_admin', '${S}', 'active'), ('Parent', 'parent@alpha.test', 'parent', '${S}', 'active');
      insert into users (id, name, email, role, school, school_id, grade, curriculum, status) values
        ('${KID}', 'Kid', 'kid@alpha.test', 'student', 'Alpha', '${S}', 'Grade 8', 'CBSE', 'active');
      insert into parent_children (parent_email, child_id) values ('parent@alpha.test', '${KID}');
      insert into teacher_class_assignments (school_id, teacher_id, grade, section, subject, status) values
        ('${S}', '${MATHS}', 'Grade 8', 'A', 'Mathematics', 'active'), ('${S}', '${MATHS}', 'Grade 8', 'B', 'Mathematics', 'active'),
        ('${S}', '${SCIENCE}', 'Grade 8', 'A', 'Science', 'active');
    `);
    admin = require('../../index');
    teacher = require('../../../students-service/index');
    messages = require('../../../messages-service/index');
    platform = {
      ...require('../../../platform-admin-service/services/adminUsers'),
      ...require('../../../platform-admin-service/services/bulkImport'),
    };
  });

  const edit = (body) => request(admin).patch(`/school-admin/students/${KID}`).set(as(ADMIN)).send({ adminEmail: ADMIN, ...body });
  const canMessage = async (from, to, senderRole) => (await request(messages).post('/messages').set(as(from))
    .send({ senderEmail: from, senderRole, recipientEmail: to, content: 'Hello' })).status;

  test('school admin sets the section: student, parent and every class teacher can reach each other', async () => {
    expect(await canMessage('home.a@alpha.test', 'kid@alpha.test', 'teacher')).toBe(403);
    expect((await edit({ section: 'A' })).status).toBe(200);
    expect(await teachersOf('kid@alpha.test')).toEqual(IN_A);
    for (const t of ['home.a', 'maths', 'science']) {
      expect(await canMessage(`${t}@alpha.test`, 'kid@alpha.test', 'teacher')).toBe(200);
      expect(await canMessage('kid@alpha.test', `${t}@alpha.test`, 'student')).toBe(200);
      const theirs = (await request(messages).get(`/messages/contacts?userEmail=${t}@alpha.test&role=teacher`).set(as(`${t}@alpha.test`))).body;
      expect(theirs.map((c) => c.email)).toEqual(expect.arrayContaining(['kid@alpha.test', 'parent@alpha.test']));
    }
    const parents = (await request(messages).get('/messages/contacts?userEmail=parent@alpha.test&role=parent').set(as('parent@alpha.test'))).body;
    expect(parents.map((c) => c.email)).toEqual(expect.arrayContaining(['home.a@alpha.test', 'maths@alpha.test', 'science@alpha.test']));
  });

  test('moving to another section: new teachers connected, old ones not; a link made by hand stays', async () => {
    await q(`insert into teacher_student values ('${SCIENCE}', '${KID}', 'Linked by teacher')`);
    expect((await edit({ section: 'B' })).status).toBe(200);
    expect(await teachersOf('kid@alpha.test')).toEqual([...IN_B, 'science: Linked by teacher']);
    expect(await canMessage('home.a@alpha.test', 'kid@alpha.test', 'teacher')).toBe(403);
    await q(`delete from teacher_student where subject = 'Linked by teacher'`);
  });

  test('school admin: promote, add one student, bulk import, approve a join request', async () => {
    const move = await request(admin).post('/school-admin/students/bulk-grade').set(as(ADMIN)).send({ adminEmail: ADMIN, studentIds: [KID], grade: 'Grade 8', section: 'A' });
    expect(move.body.promoted).toBe(1);
    expect(await teachersOf('kid@alpha.test')).toEqual(IN_A);

    const added = await request(admin).post('/school-admin/students').set(as(ADMIN)).send({ adminEmail: ADMIN, firstName: 'New', lastName: 'Kid', grade: 'Grade 8', section: 'A', email: 'new@alpha.test' });
    expect(added.status).toBe(201);
    expect(await teachersOf('new@alpha.test')).toEqual(IN_A);

    const bulk = await request(admin).post('/school-admin/students/bulk').set(as(ADMIN)).send({ adminEmail: ADMIN, rows: [{ studentName: 'Bulk Kid', studentEmail: 'bulk@alpha.test', grade: 'Grade 8', section: 'B' }] });
    expect(bulk.body.created).toBe(1);
    expect(await teachersOf('bulk@alpha.test')).toEqual(IN_B);

    await q(`insert into users (name, email, role, status) values ('Joiner', 'join@alpha.test', 'student', 'active')`);
    const [r] = await q(`insert into school_access_requests (user_email, school_id, grade, section, status) values ('join@alpha.test', '${S}', 'Grade 8', 'A', 'pending') returning id`);
    expect((await request(admin).post(`/school-admin/access-requests/${r.id}/approve`).set(as(ADMIN)).send({ adminEmail: ADMIN })).status).toBe(200);
    expect(await teachersOf('join@alpha.test')).toEqual(IN_A);
  });

  test('Home Class teacher adds a student: placed in their class, all its teachers connected', async () => {
    const made = await request(teacher).post('/teacher/home.a@alpha.test/students/link-created')
      .send({ firebaseUid: 'x', name: 'Teacher Kid', email: 'tkid@alpha.test', grade: 'Grade 8', curriculum: 'CBSE' });
    expect(made.status).toBe(200);
    expect(await q(`select grade, section from users where email = 'tkid@alpha.test'`)).toEqual([{ grade: 'Grade 8', section: 'A' }]);
    expect(await teachersOf('tkid@alpha.test')).toEqual(['home.a: Homeroom', 'home.a: Linked by teacher', 'maths: Mathematics', 'science: Science']);

    const invited = await request(teacher).post('/teacher/home.b@alpha.test/students/invite')
      .send({ name: 'Invited Kid', email: 'invited@gmail.com', grade: 'Grade 8', curriculum: 'CBSE' });
    expect(invited.status).toBe(200);
    expect(await teachersOf('invited@gmail.com')).toEqual(['home.b: Homeroom', 'home.b: Linked by teacher', 'maths: Mathematics']);
  });

  test('a teacher who has no Home Class in the grade: linked to them, no section guessed', async () => {
    await request(teacher).post('/teacher/maths@alpha.test/students/link-created')
      .send({ firebaseUid: 'y', name: 'No Section', email: 'nosec@alpha.test', grade: 'Grade 8', curriculum: 'CBSE' });
    expect(await q(`select section from users where email = 'nosec@alpha.test'`)).toEqual([{ section: null }]);
    expect(await teachersOf('nosec@alpha.test')).toEqual(['maths: Linked by teacher']);
  });

  test('teacher moves a student to another section', async () => {
    const res = await request(teacher).post('/teacher/home.a@alpha.test/students/promote').send({ studentIds: [KID], grade: 'Grade 8', section: 'B' });
    expect(res.body.promoted).toBe(1);
    expect(await teachersOf('kid@alpha.test')).toEqual(IN_B);
  });

  test('platform admin edits the section', async () => {
    await platform.updateUser(KID, { section: 'A' }, 'team@aivorah.test');
    expect(await teachersOf('kid@alpha.test')).toEqual(IN_A);
  });
});
