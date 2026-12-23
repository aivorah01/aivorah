// What decides whether a linked student shows on a school teacher's roster.
// Same rules as teacher-dashboard-service services/teacherScope.js, which builds that roster.
const supabase = require('./supabase');

// teacher_student.subject for a student the teacher added or linked themselves. Older rows hold the
// curriculum name instead, the same as old automatic links, so the roster cannot trust those.
const MANUAL_LINK = 'Linked by teacher';

const key = (v) => String(v || '').trim().toLowerCase();
const classKey = (grade, section) => `${key(grade)}|${key(section)}`;

/** Set of classKey()s this teacher has: Home Class, Teaching Classes and published timetable periods. */
async function teacherClassKeys(teacher) {
  const keys = new Set();
  const [{ data: school }, { data: assigned }, { data: timetables }] = await Promise.all([
    supabase.from('schools').select('academic_structure').eq('id', teacher.school_id).maybeSingle(),
    supabase.from('teacher_class_assignments').select('grade, section').eq('school_id', teacher.school_id).eq('teacher_id', teacher.id).eq('status', 'active'),
    supabase.from('class_timetables').select('id, grade, section').eq('school_id', teacher.school_id),
  ]);
  for (const g of school?.academic_structure?.grades || []) {
    if (g?.archived) continue;
    for (const s of g?.sections || []) {
      if (!s?.archived && key(s.classTeacherEmail) && key(s.classTeacherEmail) === key(teacher.email)) keys.add(classKey(g.name, s.name));
    }
  }
  for (const a of assigned || []) keys.add(classKey(a.grade, a.section));
  if (timetables?.length) {
    const byId = new Map(timetables.map((t) => [t.id, t]));
    const { data: slots } = await supabase.from('timetable_slots').select('timetable_id')
      .eq('teacher_id', teacher.id).in('timetable_id', [...byId.keys()]);
    for (const s of slots || []) {
      const t = byId.get(s.timetable_id);
      if (t) keys.add(classKey(t.grade, t.section));
    }
  }
  return keys;
}

/** A student with no school_id yet counts by school name. */
function sameSchool(teacher, student) {
  if (student.school_id) return student.school_id === teacher.school_id;
  return !!key(student.school) && key(student.school) === key(teacher.school);
}

/**
 * The section for a student a teacher adds without choosing one: the teacher's
 * own Home Class of that grade, when there is exactly one. Otherwise null.
 */
async function homeSectionFor(schoolId, teacherEmail, grade) {
  if (!schoolId || !key(teacherEmail)) return null;
  const { data: school } = await supabase.from('schools').select('academic_structure').eq('id', schoolId).maybeSingle();
  const found = (school?.academic_structure?.grades || [])
    .filter((g) => !g?.archived && key(g?.name) === key(grade))
    .flatMap((g) => g.sections || [])
    .filter((s) => !s?.archived && key(s?.classTeacherEmail) === key(teacherEmail));
  return found.length === 1 ? found[0].name : null;
}

module.exports = { homeSectionFor, MANUAL_LINK, teacherClassKeys, classKey, sameSchool };
