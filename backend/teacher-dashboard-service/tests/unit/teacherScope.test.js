// scopeLinks: a school teacher only sees linked students who are in the same
// school and currently in one of the teacher's classes.
const rows = {};
jest.mock('../../services/supabase', () => {
  const make = (table) => {
    const q = { _f: {} };
    for (const m of ['select', 'order']) q[m] = jest.fn(() => q);
    q.eq = jest.fn((c, v) => { q._f[c] = v; return q; });
    q.in = jest.fn((c, v) => { q._f[c] = v; return q; });
    const result = () => (typeof rows[table] === 'function' ? rows[table](q._f) : rows[table]) || { data: [], error: null };
    q.maybeSingle = jest.fn(async () => result());
    q.then = (resolve) => resolve(result());
    return q;
  };
  return { from: jest.fn((t) => make(t)) };
});
const { scopeLinks } = require('../../services/teacherScope');

const STUDENTS = [
  { id: 'home', school_id: 's1', grade: 'Grade 3', section: 'A' },
  { id: 'assigned', school_id: 's1', grade: 'Grade 5', section: 'B' },
  { id: 'timetable', school_id: 's1', grade: 'Grade 6', section: 'A' },
  { id: 'otherSection', school_id: 's1', grade: 'Grade 5', section: 'A' },
  { id: 'otherSchool', school_id: 's2', grade: 'Grade 5', section: 'B' },
];
beforeEach(() => {
  rows.users = (f) => (f.id === 't1' ? { data: { id: 't1', email: 'priya@s.test', school_id: 's1' } }
    : f.id === 'free' ? { data: { id: 'free', email: 'f@x', school_id: null } } : { data: STUDENTS });
  rows.schools = { data: { academic_structure: { grades: [{ name: 'Grade 3', sections: [{ name: 'A', classTeacherEmail: 'Priya@s.test' }] }] } } };
  rows.teacher_class_assignments = { data: [{ grade: 'Grade 5', section: 'B' }] };
  rows.class_timetables = { data: [{ id: 'tt6', grade: 'Grade 6', section: 'A' }] };
  rows.timetable_slots = { data: [{ timetable_id: 'tt6' }] };
});

test('home class, teaching class and timetable class students stay; other sections and schools go', async () => {
  const links = STUDENTS.map((s) => ({ student_id: s.id }));
  expect((await scopeLinks('t1', links)).map((l) => l.student_id)).toEqual(['home', 'assigned', 'timetable']);
});

test('a teacher without a school keeps their links', async () => {
  const links = [{ student_id: 'otherSchool' }];
  expect(await scopeLinks('free', links)).toEqual(links);
});
