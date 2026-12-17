/**
 * Which students a teacher should see now, as teacher_student links.
 *
 * teacher_student rows can be stale (a student moved section or school) or too
 * wide (older automatic linking matched curriculum + grade across schools). For
 * a teacher who belongs to a school, a student is shown only when they are in
 * the same school and currently in one of the teacher's classes:
 *   - their Home Class (schools.academic_structure classTeacherEmail),
 *   - their Teaching Classes (teacher_class_assignments, aivorah-db 0041),
 *   - a class whose published timetable has one of their periods.
 * Students of those classes who have no link yet are added, so the dashboard
 * lists the same class as Attendance and My Classes. Archived students are left
 * out, as they are there.
 * Read on every request, so removed access ends on the next one. Teachers
 * without a school (independent accounts) keep their links as before.
 */
const supabase = require('./supabase');

const key = (v) => String(v || '').trim().toLowerCase();
const classKey = (g, s) => `${key(g)}|${key(s)}`;

/** Map of "grade|section" key -> { grade, section } as stored. */
async function allowedClasses(teacher) {
  const classes = new Map();
  const add = (grade, section) => classes.set(classKey(grade, section), { grade, section });
  const [{ data: school }, { data: assigned }, { data: timetables }] = await Promise.all([
    supabase.from('schools').select('academic_structure').eq('id', teacher.school_id).maybeSingle(),
    supabase.from('teacher_class_assignments').select('grade, section').eq('school_id', teacher.school_id).eq('teacher_id', teacher.id).eq('status', 'active'),
    supabase.from('class_timetables').select('id, grade, section').eq('school_id', teacher.school_id),
  ]);
  for (const g of school?.academic_structure?.grades || []) {
    if (g?.archived) continue;
    for (const s of g?.sections || []) {
      if (!s?.archived && key(s.classTeacherEmail) && key(s.classTeacherEmail) === key(teacher.email)) add(g.name, s.name);
    }
  }
  for (const a of assigned || []) add(a.grade, a.section);
  if (timetables?.length) {
    const byId = new Map(timetables.map((t) => [t.id, t]));
    const { data: slots } = await supabase.from('timetable_slots').select('timetable_id')
      .eq('teacher_id', teacher.id).in('timetable_id', [...byId.keys()]);
    for (const s of slots || []) {
      const t = byId.get(s.timetable_id);
      if (t) add(t.grade, t.section);
    }
  }
  return classes;
}

const STUDENT_COLUMNS = 'id, name, email, grade, section, class, school, curriculum, photo_url, created_at';

/** Active students of these classes. */
async function classStudents(schoolId, classes) {
  if (!classes.size) return [];
  const list = [...classes.values()];
  const { data } = await supabase.from('users').select(STUDENT_COLUMNS)
    .eq('school_id', schoolId).eq('role', 'student').neq('status', 'archived')
    .in('grade', [...new Set(list.map((c) => c.grade))]);
  return (data || []).filter((s) => classes.has(classKey(s.grade, s.section)));
}

/**
 * links: [{ student_id, ... }] -> the links this teacher may see now, plus
 * { student_id, subject: null, users } for classmates who have no link.
 */
async function scopeLinks(teacherId, links) {
  const list = links || [];
  if (!teacherId) return list;
  const { data: teacher } = await supabase.from('users').select('id, email, school_id').eq('id', teacherId).maybeSingle();
  if (!teacher || !teacher.school_id) return list;
  const linked = new Set(list.map((l) => l.student_id));
  const [classes, { data: linkedRows }] = await Promise.all([
    allowedClasses(teacher),
    linked.size
      ? supabase.from('users').select('id, school_id, grade, section, status').in('id', [...linked])
      : { data: [] },
  ]);
  const ok = new Set((linkedRows || [])
    .filter((s) => s.school_id === teacher.school_id && s.status !== 'archived' && classes.has(classKey(s.grade, s.section)))
    .map((s) => s.id));
  const students = await classStudents(teacher.school_id, classes);
  return [
    ...list.filter((l) => ok.has(l.student_id)),
    ...students.filter((s) => !linked.has(s.id)).map((s) => ({ student_id: s.id, subject: null, users: s })),
  ];
}

module.exports = { scopeLinks, allowedClasses };
