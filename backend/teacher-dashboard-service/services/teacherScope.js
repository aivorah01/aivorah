/**
 * Which of a teacher's teacher_student links may still be shown.
 *
 * teacher_student rows can be stale (a student moved section or school) or too
 * wide (older automatic linking matched curriculum + grade across schools). For
 * a teacher who belongs to a school, a student is shown only when they are in
 * the same school and currently in one of the teacher's classes:
 *   - their Home Class (schools.academic_structure classTeacherEmail),
 *   - their Teaching Classes (teacher_class_assignments, aivorah-db 0041),
 *   - a class whose published timetable has one of their periods.
 * Read on every request, so removed access ends on the next one. Teachers
 * without a school (independent accounts) keep their links as before.
 */
const supabase = require('./supabase');

const key = (v) => String(v || '').trim().toLowerCase();
const classKey = (g, s) => `${key(g)}|${key(s)}`;

async function allowedClasses(teacher) {
  const classes = new Set();
  const [{ data: school }, { data: assigned }, { data: timetables }] = await Promise.all([
    supabase.from('schools').select('academic_structure').eq('id', teacher.school_id).maybeSingle(),
    supabase.from('teacher_class_assignments').select('grade, section').eq('school_id', teacher.school_id).eq('teacher_id', teacher.id).eq('status', 'active'),
    supabase.from('class_timetables').select('id, grade, section').eq('school_id', teacher.school_id),
  ]);
  for (const g of school?.academic_structure?.grades || []) {
    if (g?.archived) continue;
    for (const s of g?.sections || []) {
      if (!s?.archived && key(s.classTeacherEmail) && key(s.classTeacherEmail) === key(teacher.email)) classes.add(classKey(g.name, s.name));
    }
  }
  for (const a of assigned || []) classes.add(classKey(a.grade, a.section));
  if (timetables?.length) {
    const byId = new Map(timetables.map((t) => [t.id, t]));
    const { data: slots } = await supabase.from('timetable_slots').select('timetable_id')
      .eq('teacher_id', teacher.id).in('timetable_id', [...byId.keys()]);
    for (const s of slots || []) {
      const t = byId.get(s.timetable_id);
      if (t) classes.add(classKey(t.grade, t.section));
    }
  }
  return classes;
}

/** links: [{ student_id, ... }] -> only the links this teacher may see now. */
async function scopeLinks(teacherId, links) {
  const list = links || [];
  if (!list.length || !teacherId) return list;
  const { data: teacher } = await supabase.from('users').select('id, email, school_id').eq('id', teacherId).maybeSingle();
  if (!teacher || !teacher.school_id) return list;
  const [classes, { data: students }] = await Promise.all([
    allowedClasses(teacher),
    supabase.from('users').select('id, school_id, grade, section').in('id', [...new Set(list.map((l) => l.student_id))]),
  ]);
  const ok = new Set((students || [])
    .filter((s) => s.school_id === teacher.school_id && classes.has(classKey(s.grade, s.section)))
    .map((s) => s.id));
  return list.filter((l) => ok.has(l.student_id));
}

module.exports = { scopeLinks, allowedClasses };
