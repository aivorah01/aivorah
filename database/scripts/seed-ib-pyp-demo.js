// IB PYP demo school: 16 teachers, 30 students, 22 parents in Grade 3 and Grade 5 (sections A, B, C).
//
//   node --env-file="%USERPROFILE%\aivorah-cloud-run-env\aivorah-backend.env" scripts/seed-ib-pyp-demo.js <command>
//
//   check              read-only: are the keys right, does any demo email already belong to someone else?
//   apply              create or update everything (safe to run again), then verify, then write the accounts file
//   verify             check every link in the database and sign in to every account on the live backend
//   cleanup            show what would be deleted
//   cleanup --confirm  delete the demo accounts and the demo school, nothing else
//
// The accounts file (names, emails, passwords) is written OUTSIDE this repository: ../demo-accounts/ next to it.
// Every demo account has a Firebase uid starting with UID_PREFIX and preferences.demoFixture = TAG. An account
// with a demo email but without those marks belongs to someone else: the script stops and changes nothing.
// Aivorah has one Firebase project, shared with real users, so these marks are what keeps real accounts safe.
const { randomInt, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DB_REF = 'xmwzifxlpmgsrxgxsgan'; // the "Test" database, which the live backend uses
const FIREBASE_PROJECT = 'ai-learning-platform-c1308';
const API = process.env.DEMO_API || 'https://aivorah-backend-345426001727.asia-south1.run.app'; // DEMO_API=http://localhost:4000 tests a local backend
const TAG = 'ib-pyp-demo';
const UID_PREFIX = `${TAG}-`;
const ACTOR = `${TAG}-script`;
const SCHOOL = { name: 'Aivorah Demo School', curriculum: 'IB PYP', academic_year: '2026-2027', contact_email: `${TAG}@example.com` };
const CURRICULUM = 'IB PYP';
const SECTIONS = ['A', 'B', 'C'];
const SUBJECTS = ['Units of Inquiry', 'English', 'Mathematics', 'Science', 'Social Studies', 'Arts', 'Physical Education', 'ICT'];
const HOME_SUBJECTS = ['Units of Inquiry', 'English', 'Mathematics']; // these teachers are home teachers of A, B, C
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
const PERIODS = [
  ['P1', '08:30', '09:10', 'class'], ['P2', '09:10', '09:50', 'class'], ['P3', '09:50', '10:30', 'class'],
  ['BRK', '10:30', '10:50', 'break'],
  ['P4', '10:50', '11:30', 'class'], ['P5', '11:30', '12:10', 'class'],
  ['LUN', '12:10', '12:50', 'lunch'],
  ['P6', '12:50', '13:30', 'class'], ['P7', '13:30', '14:10', 'class'], ['P8', '14:10', '14:50', 'class'],
].map(([code, start, end, type]) => ({ id: code, code, name: { BRK: 'Break', LUN: 'Lunch' }[code] || `Period ${code.slice(1)}`, start, end, type }));
const OUT_FILE = path.join(__dirname, '..', '..', '..', 'demo-accounts', 'aivorah-demo-accounts.csv');

// ------------------------------------------------------------------- people
const pad = (n) => String(n).padStart(2, '0');
const M = 'Male';
const F = 'Female';

// One teacher per subject, in SUBJECTS order.
const TEACHERS = {
  'Grade 3': [['Meenakshi Varadarajan', F], ['Catherine Pinto', F], ['Harish Bhandari', M], ['Devika Raghunath', F],
    ['Farhan Qureshi', M], ['Ishita Banerjee', F], ['Gurpreet Sandhu', M], ['Naveen Chowdary', M]],
  'Grade 5': [['Radhika Subramaniam', F], ['Joseph Mathew', M], ['Anand Kulkarni', M], ['Shabana Ansari', F],
    ['Pradeep Mishra', M], ['Leela Krishnamurthy', F], ['Vikrant Rathore', M], ['Swathi Gunturu', F]],
};
// Students 1-15 are Grade 3 (5 each in A, B, C); 16-30 are Grade 5.
const STUDENTS = [
  ['Advait Deshpande', M, '2018-04-12'], ['Anvi Deshpande', F, '2018-04-12'], ['Rudra Saxena', M, '2018-01-09'], ['Zoya Mirza', F, '2018-06-21'], ['Tanvi Kulkarni', F, '2018-08-03'],
  ['Navya Saxena', F, '2018-12-18'], ['Pranav Hegde', M, '2018-02-25'], ['Riya Thakur', F, '2018-05-30'], ['Samarth Jha', M, '2018-07-14'], ['Mishka Arora', F, '2018-10-06'],
  ['Vedant Pillai', M, '2018-03-17'], ['Aarohi Bhat', F, '2018-09-22'], ['Kian Rodrigues', M, '2018-11-11'], ['Trisha Goswami', F, '2018-04-28'], ['Yuvan Naidu', M, '2018-06-05'],
  ['Dhruv Shetty', M, '2016-05-19'], ['Disha Shetty', F, '2016-05-19'], ['Aisha Siddiqui', F, '2016-01-15'], ['Om Tripathi', M, '2016-08-27'], ['Sneha Wagh', F, '2016-10-02'],
  ['Ayaan Mirza', M, '2016-03-08'], ['Nikhil Raghunath', M, '2016-07-23'], ['Pari Chauhan', F, '2016-02-11'], ['Arnav Ghosh', M, '2016-09-16'], ['Tanya Gill', F, '2016-11-29'],
  ['Rehan Siddiqui', M, '2016-12-20'], ['Nandini Pillai', F, '2016-04-04'], ['Kavin Murugan', M, '2016-06-13'], ['Meher Bajaj', F, '2016-08-08'], ['Ritvik Acharya', M, '2016-01-31'],
];
// [name, gender, student numbers]
const PARENTS = [
  ['Manasi Deshpande', F, [1, 2]], ['Roopa Shetty', F, [16, 17]],     // both children in the same section
  ['Nitin Saxena', M, [3, 6]], ['Nazia Siddiqui', F, [18, 26]],       // different sections of the same class
  ['Imran Mirza', M, [4, 21]], ['Sudha Pillai', F, [11, 27]],         // one in Grade 3, one in Grade 5
  ['Sandhya Hegde', F, [7]], ['Ajay Thakur', M, [8]], ['Kiran Jha', F, [9]], ['Rajat Arora', M, [10]],
  ['Ganesh Bhat', M, [12]], ['Maria Rodrigues', F, [13]], ['Partha Goswami', M, [14]], ['Padma Naidu', F, [15]],
  ['Alok Tripathi', M, [19]], ['Vandana Wagh', F, [20]], ['Mahesh Chauhan', M, [23]], ['Sharmila Ghosh', F, [24]],
  ['Harpreet Gill', M, [25]], ['Selvi Murugan', F, [28]], ['Sameer Bajaj', M, [29]], ['Usha Acharya', F, [30]],
];
// Teachers who are also parents: one account with both roles (teacher + "Add a parent profile").
const TEACHER_CHILDREN = { teacher04: [22], teacher11: [5] };

const AVATARS = ['explorer', 'artist', 'scientist', 'gamer', 'scholar', 'creator', 'musician', 'dreamer', 'athlete', 'coder'];
const LEARNING = ['visual', 'reading', 'hands-on', 'auditory'];
const HOBBIES = [['Reading', 'Drawing'], ['Football', 'Space'], ['Music', 'Dance'], ['Animals', 'Nature'], ['Chess', 'Puzzles'], ['Cooking', 'Travel'], ['Swimming', 'Robots']];
const EXPERIENCE = ['3 - 5 years', '5 - 10 years', '10+ years'];

const studentKey = (n) => `student${pad(n)}`;
const emailOf = (key) => `${key}@example.com`;
let phoneNo = 0;

function buildAccounts() {
  phoneNo = 0;
  const list = [];
  const add = (a) => {
    const i = list.length;
    phoneNo += 1;
    list.push({
      ...a, email: emailOf(a.key), uid: UID_PREFIX + a.key,
      phone: `+91 00000 000${pad(phoneNo)}`, // no real number starts with 00000
      avatarStyle: AVATARS[i % AVATARS.length], interests: HOBBIES[i % HOBBIES.length],
      location: 'Hyderabad, India', state: 'Telangana', country: 'India',
    });
  };
  Object.entries(TEACHERS).forEach(([grade, people], g) => people.forEach(([name, gender], i) => {
    const key = `teacher${pad(g * 8 + i + 1)}`;
    const home = HOME_SUBJECTS.indexOf(SUBJECTS[i]);
    add({
      key, role: 'teacher', name, gender, dob: `${1978 + ((g * 8 + i) % 12)}-${pad((i % 12) + 1)}-${pad(10 + i)}`, grade, subject: SUBJECTS[i],
      homeSection: home >= 0 ? SECTIONS[home] : null, children: (TEACHER_CHILDREN[key] || []).map(studentKey),
      experience: EXPERIENCE[i % 3], bio: `${SUBJECTS[i]} teacher for ${grade} at ${SCHOOL.name}.`,
    });
  }));
  STUDENTS.forEach(([name, gender, dob], i) => add({
    key: studentKey(i + 1), role: 'student', name, gender, dob, grade: i < 15 ? 'Grade 3' : 'Grade 5', section: SECTIONS[Math.floor((i % 15) / 5)],
    admission: `ADS-${1001 + i}`, learningStyle: LEARNING[i % 4], children: [], bio: `I am in ${i < 15 ? 'Grade 3' : 'Grade 5'} and I enjoy learning new things.`,
  }));
  PARENTS.forEach(([name, gender, kids], i) => add({
    key: `parent${pad(i + 1)}`, role: 'parent', name, gender, dob: `${1980 + (i % 9)}-${pad((i % 12) + 1)}-${pad(5 + i)}`, children: kids.map(studentKey),
    bio: `Parent at ${SCHOOL.name}.`,
  }));
  return list;
}
const accounts = buildAccounts();
const byKey = new Map(accounts.map((a) => [a.key, a]));
const teachers = accounts.filter((a) => a.role === 'teacher');
const students = accounts.filter((a) => a.role === 'student');
const guardians = accounts.filter((a) => a.children.length);
const classes = Object.keys(TEACHERS).flatMap((grade) => SECTIONS.map((section) => ({ grade, section })));
const homeTeacher = (grade, section) => teachers.find((t) => t.grade === grade && t.homeSection === section);
const guardianOf = (key) => guardians.find((g) => g.children.includes(key));

// Every section has all 8 subjects every day. Within a class the sections run the same
// order shifted by 0, 3 and 5 places, so a teacher is never in two sections at once.
function lessonsFor(grade, section) {
  const g = Object.keys(TEACHERS).indexOf(grade) + 1;
  const n = grade.replace(/\D/g, '');
  const rooms = { 'Physical Education': `Sports Ground ${g}`, ICT: `ICT Lab ${g}`, Arts: `Art Studio ${g}`, Science: `Science Lab ${g}` };
  const teaching = PERIODS.filter((p) => p.type === 'class');
  return DAYS.flatMap((day, d) => teaching.map((p, i) => {
    const subject = SUBJECTS[(i + d * 3 + [0, 3, 5][SECTIONS.indexOf(section)]) % SUBJECTS.length];
    return { day, periodId: p.id, periodCode: p.code, type: 'class', subject, room: rooms[subject] || `Room ${n}${section}`,
      teacher: teachers.find((t) => t.grade === grade && t.subject === subject) };
  }));
}

// -------------------------------------------------------------- connections
let sb; let auth; let ops; let store; let encrypt;
function connect() {
  if (new URL(process.env.SUPABASE_URL || 'http://unset').hostname !== `${DB_REF}.supabase.co`) throw new Error('SUPABASE_URL is not the database this script is for. Nothing was changed.');
  const key = JSON.parse(Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_B64 || '', 'base64').toString('utf8') || '{}');
  if (key.project_id !== FIREBASE_PROJECT) throw new Error('The Firebase key is not for the expected project. Nothing was changed.');
  if (!process.env.ENCRYPTION_KEY || !process.env.FIREBASE_API_KEY) throw new Error('ENCRYPTION_KEY and FIREBASE_API_KEY are needed.');
  const backend = path.join(__dirname, '..', '..', 'backend');
  const fromBackend = require('node:module').createRequire(path.join(backend, 'auth-service', 'index.js'));
  const admin = fromBackend('firebase-admin');
  const app = admin.initializeApp({ credential: admin.credential.cert(key) }, TAG);
  auth = app.auth();
  sb = require(path.join(backend, 'school-admin-service/services/supabase'));
  ops = require(path.join(backend, 'timetable-resources-service/services/manageOps'));
  store = require(path.join(backend, 'timetable-resources-service/services/versionStore'));
  ({ encrypt } = require(path.join(backend, 'profile-service/utils/encryption')));
}
async function run(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}
async function pool(items, size, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: size }, async () => { while (queue.length) await fn(queue.shift()); }));
}
const emails = accounts.map((a) => a.email);

// Reads what exists and stops if any of it is not ours.
async function load() {
  const [users, prefs, fb, schools] = await Promise.all([
    run(sb.from('users').select('*').in('email', emails)),
    run(sb.from('user_preferences').select('user_email, data').in('user_email', emails)),
    auth.getUsers(accounts.map((a) => ({ email: a.email }))).then((r) => r.users),
    run(sb.from('schools').select('*').ilike('name', SCHOOL.name)),
  ]);
  const problems = [];
  const school = schools[0] || null;
  if (school && school.contact_email !== SCHOOL.contact_email) problems.push(`A school named "${SCHOOL.name}" exists that this script did not create.`);
  const state = new Map(accounts.map((a) => [a.key, {}]));
  const keyOf = (email) => email.split('@')[0];
  for (const p of prefs) {
    state.get(keyOf(p.user_email)).prefs = p.data;
    if (p.data?.demoFixture !== TAG) problems.push(`${p.user_email}: preferences belong to another account.`);
  }
  for (const u of users) {
    const s = state.get(keyOf(u.email));
    s.user = u;
    if (s.prefs?.demoFixture !== TAG || (u.school_id && u.school_id !== school?.id)) problems.push(`${u.email}: already used by another account.`);
  }
  for (const f of fb) {
    const a = byKey.get(keyOf(f.email));
    state.get(a.key).fb = f;
    if (f.uid !== a.uid) problems.push(`${f.email}: Firebase login belongs to another account.`);
  }
  if (school) {
    const others = (await run(sb.from('users').select('email').eq('school_id', school.id))).filter((u) => !emails.includes(u.email));
    if (others.length) problems.push(`${others.length} account(s) that are not demo accounts are in ${SCHOOL.name}.`);
  }
  if (problems.length) throw new Error(`Stopped, nothing was changed:\n  ${[...new Set(problems)].join('\n  ')}`);
  return { school, state };
}

// ------------------------------------------------------------------- create
function newPassword() {
  const pick = (chars, n) => Array.from({ length: n }, () => chars[randomInt(chars.length)]).join('');
  return `${pick('ABCDEFGHJKLMNPQRSTUVWXYZ', 1)}${pick('abcdefghijkmnpqrstuvwxyz', 4)}@${pick('23456789', 4)}`;
}
const ddmmyyyy = (iso) => iso.split('-').reverse().join('/');

async function saveAccount(a, school, { prefs, user, fb }) {
  const password = prefs?.initialPassword || newPassword();
  const children = a.children.map((k) => byKey.get(k));
  const phone = encrypt(a.phone);
  // Preferences go first: they carry the mark that says the account is ours.
  await run(sb.from('user_preferences').upsert({
    user_email: a.email, updated_at: new Date().toISOString(),
    data: {
      ...prefs, demoFixture: TAG, loginId: a.email, initialPassword: password, firebaseUid: a.uid, accountStatus: 'active', mustChangePassword: false,
      name: a.name, role: a.role, activeRole: a.role, roles: a.role === 'teacher' && children.length ? ['teacher', 'parent'] : [a.role],
      school: school.name, schoolId: school.id, gender: a.gender, dob: ddmmyyyy(a.dob), phone, location: a.location, state: a.state, country: a.country,
      avatarStyle: a.avatarStyle, interests: a.interests, bio: a.bio,
      ...(a.role !== 'parent' && { curriculum: CURRICULUM, grade: a.grade }),
      ...(a.role === 'student' && { studentName: a.name, section: a.section, learningStyle: a.learningStyle }),
      ...(a.role === 'teacher' && {
        teacherName: a.name, teacherRole: 'Teacher', experience: a.experience, teachCurriculum: CURRICULUM, teachGrade: a.grade,
        teaches: [{ curriculum: CURRICULUM, grade: a.grade, subjects: [a.subject] }],
      }),
      ...(a.role === 'parent' && { parentName: a.name }),
      ...(children.length && { children: children.map((c) => ({ name: c.name, email: c.email, grade: c.grade, curriculum: CURRICULUM })) }),
    },
  }, { onConflict: 'user_email' }));
  const login = { email: a.email, password, displayName: `${a.name}|${a.role}`, emailVerified: true, disabled: false };
  if (fb) await auth.updateUser(a.uid, login); else await auth.createUser({ uid: a.uid, ...login });
  const row = {
    name: a.name, role: a.role, school: school.name, school_id: school.id, status: 'active', onboarding_complete: true, phone,
    dob: a.dob, gender: a.gender, location: a.location, state: a.state, country: a.country, admin_notes: 'Demo account (seed-ib-pyp-demo.js)',
    ...(a.role !== 'parent' && { grade: a.grade, curriculum: CURRICULUM }),
    ...(a.role === 'student' && { section: a.section, admission_number: a.admission }),
  };
  a.id = user?.id || randomUUID();
  if (user) await run(sb.from('users').update(row).eq('id', user.id));
  else await run(sb.from('users').insert({ id: a.id, email: a.email, ...row }));
  a.password = password;
}

async function apply() {
  const { school: existing, state } = await load();
  // Home classes live in the school's structure, by teacher email.
  const academic_structure = { grades: Object.keys(TEACHERS).map((name) => ({ name, archived: false,
    sections: SECTIONS.map((s) => ({ name: s, archived: false, classTeacherEmail: homeTeacher(name, s).email })) })) };
  const school = existing
    ? await run(sb.from('schools').update({ ...SCHOOL, academic_structure }).eq('id', existing.id).select().single())
    : await run(sb.from('schools').insert({ ...SCHOOL, academic_structure }).select().single());
  console.log(`School ready: ${school.name}`);

  await pool(accounts, 6, (a) => saveAccount(a, school, state.get(a.key)));
  console.log(`Accounts ready: ${teachers.length} teachers, ${students.length} students, ${accounts.length - teachers.length - students.length} parents`);
  writeFile(); // passwords are safe on disk even if a later step fails

  await run(sb.from('student_stats').upsert(students.map((s) => ({ student_id: s.id })), { onConflict: 'student_id', ignoreDuplicates: true }));
  const linked = new Set((await run(sb.from('parent_children').select('parent_email, child_id').in('child_id', students.map((s) => s.id)))).map((l) => `${l.parent_email}|${l.child_id}`));
  const links = guardians.flatMap((g) => g.children.map((k) => ({ parent_email: g.email, child_id: byKey.get(k).id }))).filter((l) => !linked.has(`${l.parent_email}|${l.child_id}`));
  if (links.length) await run(sb.from('parent_children').insert(links));

  await saveTimetables(school);
  const { syncClassLinks } = require('../../backend/school-admin-service/services/classLinks');
  await syncClassLinks(sb, students.map((s) => s.id));
  console.log('Links ready: parents, home teachers and subject teachers');
}

const cellKey = (e) => [e.day, e.periodCode, e.subject, e.teacherId, e.room].join('|');
const sameLessons = (version, want) => !!version && version.entries.length === want.length
  && new Set([...version.entries, ...want].map(cellKey)).size === want.length;

async function saveTimetables(school) {
  if (!(await store.periodSettings(school.id)).some((s) => s.scope === '')) await store.savePeriodSettings(school.id, '', { workingDays: DAYS, periods: PERIODS }, null, ACTOR);
  let ctx = await ops.loadContext(school.id);
  const drafts = [];
  for (const c of classes) {
    const t = ops.resolveTarget(ctx, { kind: 'class', ...c });
    const want = lessonsFor(c.grade, c.section).map(({ teacher, ...l }) => ({ ...l, teacherId: teacher.id }));
    if (sameLessons(await store.liveVersion(school.id, t.targetKey), want)) continue;
    const { draft } = await ops.startDraft(ctx, t, { from: 'empty', actor: ACTOR });
    const { shapeEntries } = require('../../backend/timetable-resources-service/services/ttModel');
    drafts.push(await store.updateDraft(school.id, draft.id, draft.revision, { entries: shapeEntries('class', t.target, want, draft.periodDefs) }, ACTOR));
  }
  // Teaching Classes: one per teacher and section. ICT and Units of Inquiry are allowed because they are on the class timetable.
  const { allowedSubjects } = require('../../backend/school-admin-service/services/curriculumSubjects');
  const have = new Set(ctx.assignments.map((a) => `${a.teacherId}|${a.grade}|${a.section}|${a.subject}`));
  const rows = teachers.flatMap((t) => SECTIONS.map((section) => ({
    school_id: school.id, teacher_id: t.id, grade: t.grade, section, subject: t.subject, curriculum: CURRICULUM,
    academic_year: SCHOOL.academic_year, source: 'admin', created_by: ACTOR, updated_by: ACTOR,
  }))).filter((r) => !have.has(`${r.teacher_id}|${r.grade}|${r.section}|${r.subject}`));
  for (const r of rows) {
    const onTimetable = lessonsFor(r.grade, r.section).map((l) => l.subject);
    if (!allowedSubjects(SCHOOL.curriculum, r.grade, onTimetable).subjects.includes(r.subject)) throw new Error(`${r.subject} is not allowed in ${r.grade}`);
  }
  if (rows.length) await run(sb.from('teacher_class_assignments').insert(rows));
  if (drafts.length) {
    ctx = await ops.loadContext(school.id);
    const checked = await ops.validateDrafts(ctx, drafts); // the app's own conflict checks
    if (!checked.ok || checked.warnings.length) throw new Error(`Timetables not published: ${[...checked.errors, ...checked.warnings].slice(0, 5).map((e) => e.message).join(' ')}`);
    await store.publish(school.id, drafts.map((d) => ({ id: d.id, revision: d.revision })), checked.schoolRevision, ACTOR);
  }
  console.log(`Timetables ready: ${drafts.length} published, ${classes.length - drafts.length} already up to date`);
}

// ------------------------------------------------------------------- verify
async function verify() {
  const failures = [];
  const expect = (ok, message) => { if (!ok) failures.push(message); };
  const { school, state } = await load();
  if (!school) throw new Error('The demo school does not exist yet. Run apply first.');
  for (const a of accounts) {
    const s = state.get(a.key);
    a.id = s.user?.id;
    a.password = s.prefs?.initialPassword;
    expect(s.user && s.fb && a.password, `${a.email}: account is incomplete`);
    expect(s.fb?.emailVerified === true, `${a.email}: email is not verified in Firebase`);
    const needed = ['name', 'role', 'school', 'school_id', 'phone', 'dob', 'gender', 'location', 'state', 'country', ...(a.role === 'parent' ? [] : ['grade', 'curriculum']), ...(a.role === 'student' ? ['section', 'admission_number'] : [])];
    for (const f of needed) expect(s.user?.[f], `${a.email}: ${f} is empty`);
  }
  const sameSet = (got, want) => got.length === want.length && new Set([...got, ...want]).size === want.length;
  const ids = students.map((s) => s.id);
  const [pc, ts, tca, live, stats] = await Promise.all([
    run(sb.from('parent_children').select('parent_email, child_id').in('child_id', ids)),
    run(sb.from('teacher_student').select('teacher_id, student_id, subject').in('student_id', ids)),
    run(sb.from('teacher_class_assignments').select('teacher_id, grade, section, subject').eq('school_id', school.id).eq('status', 'active')),
    store.liveVersions(school.id, 'class'),
    run(sb.from('student_stats').select('student_id').in('student_id', ids)),
  ]);
  for (const s of students) {
    expect(sameSet(pc.filter((l) => l.child_id === s.id).map((l) => l.parent_email), [guardianOf(s.key).email]), `${s.email}: wrong parent link`);
    const want = [...teachers.filter((t) => t.grade === s.grade).map((t) => `${t.id}|${t.subject}`), `${homeTeacher(s.grade, s.section).id}|Homeroom`];
    expect(sameSet(ts.filter((l) => l.student_id === s.id).map((l) => `${l.teacher_id}|${l.subject}`), want), `${s.email}: wrong teacher links`);
  }
  expect(stats.length === students.length, 'some students have no stats row');
  expect(sameSet(tca.map((a) => `${a.teacher_id}|${a.grade}|${a.section}|${a.subject}`), teachers.flatMap((t) => SECTIONS.map((x) => `${t.id}|${t.grade}|${x}|${t.subject}`))), 'teaching classes do not match');
  for (const c of classes) {
    const home = school.academic_structure.grades.find((g) => g.name === c.grade)?.sections.find((x) => x.name === c.section)?.classTeacherEmail;
    expect(home === homeTeacher(c.grade, c.section).email, `${c.grade} ${c.section}: wrong home teacher`);
    const tt = live.find((v) => v.grade === c.grade && v.section === c.section);
    expect(tt?.entries.length === 40 && SUBJECTS.every((x) => tt.entries.some((e) => e.subject === x)), `${c.grade} ${c.section}: timetable is incomplete`);
  }
  const busy = new Set();
  for (const v of live) for (const e of v.entries) {
    const k = `${e.teacherId}|${e.day}|${e.periodCode}`;
    expect(!busy.has(k), `a teacher is in two sections on ${e.day} ${e.periodCode}`);
    busy.add(k);
  }
  const dataFailures = failures.length;
  console.log(`Database links and timetables: ${dataFailures ? `${dataFailures} problem(s)` : 'all correct'}`);

  let loginsOk = 0;
  await pool(accounts, 5, async (a) => {
    const before = failures.length;
    try { await verifyLogin(a, school, expect); } catch (err) { failures.push(`${a.email}: ${err.message}`); }
    if (failures.length === before) loginsOk += 1;
  });
  console.log(`Logins on ${API}: ${loginsOk} of ${accounts.length} passed`);
  writeFile();
  if (failures.length) { console.log(`FAILED (${failures.length}):\n  ${failures.join('\n  ')}`); process.exitCode = 1; } else console.log('Everything passed.');
}

// Signs in the way the app does, then opens what that role's dashboard needs.
async function verifyLogin(a, school, expect) {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${process.env.FIREBASE_API_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: a.email, password: a.password, returnSecureToken: true }), signal: AbortSignal.timeout(30_000) });
  const cred = await res.json();
  if (!cred.idToken) throw new Error(`sign-in failed (${cred.error?.message})`);
  const api = async (url, body) => {
    const r = await fetch(API + url, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${cred.idToken}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(60_000) });
    if (!r.ok) throw new Error(`${url.split('?')[0]} answered HTTP ${r.status}`);
    return r.json();
  };
  const p = await api('/auth/user/sync', { email: a.email });
  expect(p.role === a.role && p.name === a.name && p.schoolId === school.id && p.status === 'active', `${a.email}: wrong profile after login`);
  expect(p.onboardingComplete === true && p.accountStatus === 'active' && p.mustChangePassword === false, `${a.email}: would not go straight to the dashboard`);
  if (a.role === 'student') {
    const tt = await api('/timetable-resources/timetable/view/class');
    expect(tt.grade === a.grade && tt.section === a.section && tt.entries?.length === 40, `${a.email}: does not see the timetable of ${a.grade} ${a.section}`);
  }
  if (a.role === 'teacher') {
    const [mine, list] = await Promise.all([api('/timetable-resources/timetable/view/mine'), api(`/teacher-dashboard/student/by-teacher/${a.id}`)]);
    expect(mine.entries?.length === 15 && !mine.clashes?.length, `${a.email}: expected 15 lessons a week without clashes`);
    expect((mine.homerooms?.[0]?.section || null) === a.homeSection, `${a.email}: wrong home section`);
    const roster = Array.isArray(list) ? list : list.students || [];
    expect(roster.length === 15, `${a.email}: sees ${roster.length} students instead of 15`);
  }
  if (a.children.length) {
    const kids = await api(`/students/parent/${encodeURIComponent(a.email)}/children`);
    expect(kids.length === a.children.length && a.children.every((k) => kids.some((x) => x.email === emailOf(k))), `${a.email}: wrong children`);
    if (a.role === 'teacher') expect(p.roles?.includes('parent'), `${a.email}: parent role is missing`);
  }
}

// --------------------------------------------------------------- the file
function writeFile() {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const who = (a) => `${a.name} (${a.email})`;
  const rows = accounts.map((a) => {
    const linkedTo = a.role === 'student'
      ? [`Parent: ${who(guardianOf(a.key))}`, `Home teacher: ${who(homeTeacher(a.grade, a.section))}`, `Subject teachers: ${teachers.filter((t) => t.grade === a.grade).map((t) => `${t.subject} - ${who(t)}`).join(', ')}`]
      : [...(a.role === 'teacher' ? [`Students: all 15 in ${a.grade} (sections A, B, C)`] : []), ...(a.children.length ? [`Children: ${a.children.map((k) => byKey.get(k)).map((c) => `${who(c)} ${c.grade} ${c.section}`).join(', ')}`] : [])];
    return [a.name, a.role === 'teacher' && a.children.length ? 'teacher + parent' : a.role, a.email, a.password, a.grade || '', a.role === 'teacher' ? 'A, B, C' : a.section || '',
      a.subject || '', a.homeSection ? `${a.grade} ${a.homeSection}` : '', linkedTo.join('; ')].map(q).join(',');
  });
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, `\ufeff${['Name,Role,Email,Password,Class,Section,Subject,Home class of,Linked accounts', ...rows].join('\r\n')}\r\n`);
}

// ------------------------------------------------------------------ cleanup
async function cleanup(confirmed) {
  const { school, state } = await load(); // stops if anything is not a demo account
  const users = accounts.map((a) => state.get(a.key).user).filter(Boolean);
  const logins = accounts.map((a) => state.get(a.key).fb).filter(Boolean);
  console.log(`${confirmed ? 'Deleting' : 'Would delete'}: ${logins.length} Firebase logins, ${users.length} accounts, ${school ? `the school "${school.name}"` : 'no school'}`);
  if (!confirmed) return console.log('Nothing was deleted. Add --confirm to delete.');
  const ids = users.map((u) => u.id);
  // Rows that would block the delete or be left behind. The rest goes with the user or the school.
  const rows = [['class_portfolio_comments', 'user_id'], ['class_portfolio_likes', 'user_id'], ['class_portfolio_tags', 'student_id'], ['announcement_targets', 'teacher_id'],
    ['assignment_submissions', 'student_id'], ['assignments', 'student_id'], ['assignments', 'created_by_id'], ['challenge_assignments', 'student_id'], ['topic_attempts', 'student_id'],
    ['messages', 'student_id'], ['student_daily_log', 'student_id'], ['student_subject_time', 'student_id'], ['student_stats', 'student_id'], ['parent_children', 'child_id'], ['teacher_student', 'student_id']];
  if (ids.length) for (const [table, column] of rows) await run(sb.from(table).delete().in(column, ids)).catch((e) => console.warn(`  ${table}: ${e.message}`));
  if (school) for (const table of ['class_portfolio_posts', 'announcement_targets', 'import_runs', 'class_timetables', 'timetable_versions']) await run(sb.from(table).delete().eq('school_id', school.id)).catch((e) => console.warn(`  ${table}: ${e.message}`));
  await run(sb.from('parent_children').delete().in('parent_email', emails));
  if (ids.length) await run(sb.from('users').delete().in('id', ids));
  if (school) await run(sb.from('schools').delete().eq('id', school.id));
  if (logins.length) {
    const result = await auth.deleteUsers(logins.map((u) => u.uid));
    if (result.failureCount) throw new Error(`${result.failureCount} Firebase logins were not deleted. Run cleanup again.`);
  }
  await run(sb.from('user_preferences').delete().in('user_email', emails)); // last: it carries the mark
  fs.rmSync(OUT_FILE, { force: true });
  console.log('Demo accounts and school deleted.');
}

async function main([command, flag]) {
  if (!['check', 'apply', 'verify', 'cleanup'].includes(command)) throw new Error('Usage: seed-ib-pyp-demo.js <check|apply|verify|cleanup [--confirm]>');
  connect();
  if (command === 'check') {
    const { school, state } = await load();
    console.log(`No clashes. School exists: ${school ? 'yes' : 'no'}. Demo accounts that exist: ${[...state.values()].filter((s) => s.user).length} of ${accounts.length}.`);
  } else if (command === 'apply') { await apply(); await verify(); } else if (command === 'verify') await verify(); else await cleanup(flag === '--confirm');
}

if (require.main === module) main(process.argv.slice(2)).catch((err) => { console.error(`ERROR: ${err.message}`); process.exitCode = 1; }).finally(() => setTimeout(() => process.exit(), 500));
module.exports = { accounts, teachers, students, guardians, classes, lessonsFor, guardianOf, homeTeacher, SUBJECTS, SECTIONS };
