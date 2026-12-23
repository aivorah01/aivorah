// scopeLinks: a school teacher sees the students who are in the same school and
// currently in one of the teacher's classes, linked or not.
const rows = {};
const mockSaved = [];
jest.mock('../../services/supabase', () => {
  const make = (table) => {
    const q = { _f: {} };
    for (const m of ['select', 'order']) q[m] = jest.fn(() => q);
    q.eq = jest.fn((c, v) => { q._f[c] = v; return q; });
    q.in = jest.fn((c, v) => { q._f[c] = v; return q; });
    q.neq = jest.fn((c, v) => { q._f[`not_${c}`] = v; return q; });
    const result = () => (typeof rows[table] === 'function' ? rows[table](q._f) : rows[table]) || { data: [], error: null };
    q.upsert = jest.fn((r) => { mockSaved.push(...r); return q; });
    q.maybeSingle = jest.fn(async () => result());
    q.then = (resolve) => resolve(result());
    return q;
  };
  return { from: jest.fn((t) => make(t)) };
});
const { scopeLinks, teacherClassRole } = require('../../services/teacherScope');

const STUDENTS = [
  { id: 'home', school_id: 's1', grade: 'Grade 3', section: 'A' },
  { id: 'assigned', school_id: 's1', grade: 'Grade 5', section: 'B' },
  { id: 'timetable', school_id: 's1', grade: 'Grade 6', section: 'A' },
  { id: 'otherSection', school_id: 's1', grade: 'Grade 5', section: 'A' },
  { id: 'otherSchool', school_id: 's2', grade: 'Grade 5', section: 'B' },
];
// The users table, answering the two student lookups: by id, and by class.
let people = STUDENTS;
const usersMatching = (f) => ({
  data: people.filter((s) => (f.id ? f.id.includes(s.id)
    : s.school_id === f.school_id && f.grade.includes(s.grade) && s.status !== f.not_status)),
});
beforeEach(() => {
  people = STUDENTS;
  mockSaved.length = 0;
  rows.users = (f) => (f.id === 't1' ? { data: { id: 't1', email: 'priya@s.test', school_id: 's1' } }
    : f.id === 'free' ? { data: { id: 'free', email: 'f@x', school_id: null } } : usersMatching(f));
  rows.schools = { data: { academic_structure: { grades: [{ name: 'Grade 3', sections: [{ name: 'A', classTeacherEmail: 'Priya@s.test' }] }] } } };
  rows.teacher_class_assignments = { data: [{ grade: 'Grade 5', section: 'B', subject: 'Mathematics' }] };
  rows.class_timetables = { data: [{ id: 'tt6', grade: 'Grade 6', section: 'A' }] };
  rows.timetable_slots = { data: [{ timetable_id: 'tt6' }] };
});

test('home class, teaching class and timetable class students stay; other sections and schools go', async () => {
  const links = STUDENTS.map((s) => ({ student_id: s.id }));
  expect((await scopeLinks('t1', links)).map((l) => l.student_id)).toEqual(['home', 'assigned', 'timetable']);
});

test('a student the teacher linked themselves shows from any class of the same school', async () => {
  const subject = 'Linked by teacher';
  const links = [{ student_id: 'otherSection', subject }, { student_id: 'otherSchool', subject }];
  const ids = (await scopeLinks('t1', links)).map((l) => l.student_id);
  expect(ids).toContain('otherSection');
  expect(ids).not.toContain('otherSchool');
  // An old automatic link (curriculum name) still does not count.
  expect((await scopeLinks('t1', [{ student_id: 'otherSection', subject: 'CBSE' }])).map((l) => l.student_id)).not.toContain('otherSection');
  people = STUDENTS.map((s) => ({ ...s, status: 'archived' }));
  expect(await scopeLinks('t1', links)).toEqual([]);
});

test('a teacher without a school keeps their links', async () => {
  const links = [{ student_id: 'otherSchool' }];
  expect(await scopeLinks('free', links)).toEqual(links);
});

test('a classmate with no link is added, so the list matches Attendance', async () => {
  const links = [{ student_id: 'home', subject: 'Homeroom' }];
  const out = await scopeLinks('t1', links);
  expect(out[0]).toEqual(links[0]);
  expect(out.slice(1).map((l) => l.student_id)).toEqual(['assigned', 'timetable']);
  expect(out[1]).toMatchObject({ subject: null, users: { id: 'assigned', grade: 'Grade 5' } });
});

test('the missing links of a class are saved, so messages and class assignments work', async () => {
  await scopeLinks('t1', []);
  expect(mockSaved).toEqual([
    { teacher_id: 't1', student_id: 'home', subject: 'Homeroom' },
    { teacher_id: 't1', student_id: 'assigned', subject: 'Mathematics' },
  ]);
  mockSaved.length = 0;
  await scopeLinks('t1', [{ student_id: 'home' }, { student_id: 'assigned' }]);
  expect(mockSaved).toEqual([]);
});

test('a teacher whose class has no links at all still sees the class', async () => {
  expect((await scopeLinks('t1', [])).map((l) => l.student_id)).toEqual(['home', 'assigned', 'timetable']);
});

test('archived students are left out, linked or not', async () => {
  people = STUDENTS.map((s) => (['home', 'assigned'].includes(s.id) ? { ...s, status: 'archived' } : s));
  expect((await scopeLinks('t1', [{ student_id: 'home' }])).map((l) => l.student_id)).toEqual(['timetable']);
});

describe('teacherClassRole (one class: Home Class or Teaching Class)', () => {
  beforeEach(() => {
    rows.teacher_class_assignments = { data: [
      { grade: 'Grade 5', section: 'B', subject: 'Mathematics' },
      { grade: 'Grade 5', section: 'A', subject: 'Science' },
    ] };
    rows.class_timetables = { data: null };
  });

  test('Home Class teacher → home, allowed', async () => {
    expect(await teacherClassRole('t1', 'Grade 3', 'A')).toEqual({ home: true, subjects: [], allowed: true });
  });

  test('Teaching Class → only the subjects assigned in THAT section', async () => {
    expect(await teacherClassRole('t1', 'Grade 5', 'B')).toEqual({ home: false, subjects: ['Mathematics'], allowed: true });
  });

  test('timetable periods in the class count as subjects taught there', async () => {
    rows.class_timetables = { data: { id: 'tt6' } };
    rows.timetable_slots = { data: [{ subject_name: 'English' }] };
    expect(await teacherClassRole('t1', 'Grade 6', 'A')).toEqual({ home: false, subjects: ['English'], allowed: true });
  });

  test('no role in the class → not allowed', async () => {
    expect((await teacherClassRole('t1', 'Grade 9', 'C')).allowed).toBe(false);
    expect((await teacherClassRole('free', 'Grade 5', 'B')).allowed).toBe(false);
  });
});
