// Which learners an adult may see. Read on every request, so removed access
// ends at once. Teacher classes follow teacher-dashboard-service
// services/teacherScope.js: Home Class, Teaching Classes, timetable periods,
// plus students the teacher linked themselves, always inside one school.
const supabase = require('./supabase');
const { ApiError, must } = require('./errors');
const { tenantOf } = require('../middleware/auth');

const MANUAL_LINK = 'Linked by teacher';
const COLUMNS = 'id, name, role, grade, section, school_id, status';
const key = (v) => String(v || '').trim().toLowerCase();
// The users table holds both "Grade 3" and "3" for the same class.
const gradeKey = (g) => key(g).replace(/^(?:grade|class)\s*(?=\d+$)/, '');
const classKey = (g, s) => `${gradeKey(g)}|${key(s)}`;

async function teacherClasses(teacher) {
  const [school, assigned, timetables] = await Promise.all([
    supabase.from('schools').select('academic_structure').eq('id', teacher.school_id).maybeSingle().then(must),
    supabase.from('teacher_class_assignments').select('grade, section').eq('school_id', teacher.school_id).eq('teacher_id', teacher.id).eq('status', 'active').then(must),
    supabase.from('class_timetables').select('id, grade, section').eq('school_id', teacher.school_id).then(must),
  ]);
  const classes = new Set(assigned.map((a) => classKey(a.grade, a.section)));
  for (const g of school?.academic_structure?.grades || []) {
    if (g?.archived) continue;
    for (const s of g?.sections || []) if (!s?.archived && key(s.classTeacherEmail) && key(s.classTeacherEmail) === key(teacher.email)) classes.add(classKey(g.name, s.name));
  }
  if (timetables.length) {
    const slots = must(await supabase.from('timetable_slots').select('timetable_id').eq('teacher_id', teacher.id).in('timetable_id', timetables.map((t) => t.id)));
    const mine = new Set(slots.map((s) => s.timetable_id));
    for (const t of timetables) if (mine.has(t.id)) classes.add(classKey(t.grade, t.section));
  }
  return classes;
}

/** Reads every page: the database gives at most 1000 rows at a time. */
async function allRows(query) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const rows = must(await query().range(from, from + 999));
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

async function visibleLearners(actor) {
  if (actor.role === 'parent') {
    const links = must(await supabase.from('parent_children').select('child_id').eq('parent_email', key(actor.email)));
    if (!links.length) return [];
    const kids = must(await supabase.from('users').select(COLUMNS).in('id', links.map((l) => l.child_id)));
    return kids.filter((k) => k.role === 'student' && k.status !== 'archived');
  }
  if (!['teacher', 'school_admin'].includes(actor.role)) return [];
  if (!actor.school_id) throw new ApiError(403, 'no_tenant', 'Your account is not linked to a school yet.');
  const students = await allRows(() => supabase.from('users').select(COLUMNS).eq('school_id', actor.school_id).eq('role', 'student').neq('status', 'archived').order('id'));
  if (actor.role === 'school_admin') return students;
  const [classes, manual] = await Promise.all([
    teacherClasses(actor),
    supabase.from('teacher_student').select('student_id').eq('teacher_id', actor.id).eq('subject', MANUAL_LINK).then(must),
  ]);
  const linked = new Set(manual.map((m) => m.student_id));
  return students.filter((s) => classes.has(classKey(s.grade, s.section)) || linked.has(s.id));
}

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/** The learner, or 404. A learner you may not see looks the same as one who does not exist. */
async function requireLearner(actor, learnerId) {
  const found = UUID.test(learnerId) && (await visibleLearners(actor)).find((l) => l.id === learnerId);
  if (!found) throw new ApiError(404, 'learner_not_found', 'Student not found.');
  return { ...found, tenantKey: tenantOf(found) };
}

module.exports = { visibleLearners, requireLearner, allRows, UUID };
