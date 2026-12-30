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
 * A student the teacher linked or added themselves (subject MANUAL_LINK, written
 * by students-service) is shown from any class of the same school.
 * Students of those classes who have no link yet are added, so the dashboard
 * lists the same class as Attendance and My Classes. Their link is saved too
 * (saveClassLinks): messages and class assignments only work for linked
 * students, and joining a class later does not create one. Archived students are left
 * out, as they are there.
 * Read on every request, so removed access ends on the next one. Teachers
 * without a school (independent accounts) keep their links as before.
 */
const { isTestAccount } = require('../../shared/testAccounts');
const supabase = require('./supabase');

const MANUAL_LINK = 'Linked by teacher'; // same value as students-service services/teacherClasses.js

const key = (v) => String(v || '').trim().toLowerCase();
const classKey = (g, s) => `${key(g)}|${key(s)}`;

/** Map of "grade|section" key -> { grade, section, subjects } as stored; subjects are the link subjects the class gives. */
async function allowedClasses(teacher) {
  const classes = new Map();
  const add = (grade, section, subject) => {
    const k = classKey(grade, section);
    if (!classes.has(k)) classes.set(k, { grade, section, subjects: new Set() });
    if (subject) classes.get(k).subjects.add(subject);
  };
  const [{ data: school }, { data: assigned }, { data: timetables }] = await Promise.all([
    supabase.from('schools').select('academic_structure').eq('id', teacher.school_id).maybeSingle(),
    supabase.from('teacher_class_assignments').select('grade, section, subject').eq('school_id', teacher.school_id).eq('teacher_id', teacher.id).eq('status', 'active'),
    supabase.from('class_timetables').select('id, grade, section').eq('school_id', teacher.school_id),
  ]);
  for (const g of school?.academic_structure?.grades || []) {
    if (g?.archived) continue;
    for (const s of g?.sections || []) {
      if (!s?.archived && key(s.classTeacherEmail) && key(s.classTeacherEmail) === key(teacher.email)) add(g.name, s.name, 'Homeroom');
    }
  }
  for (const a of assigned || []) add(a.grade, a.section, String(a.subject || '').trim());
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

/** A student with no school_id yet counts by school name. */
function sameSchool(teacher, student) {
  if (student.school_id) return student.school_id === teacher.school_id;
  return !!key(student.school) && key(student.school) === key(teacher.school);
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
 * Saves the links the school admin's class screens create (Homeroom, or the
 * assigned subject) for students who joined the class afterwards. Those screens
 * also remove them. Classes known only from the timetable give no link.
 */
async function saveClassLinks(teacherId, students, classes) {
  const rows = students.flatMap((s) => [...classes.get(classKey(s.grade, s.section)).subjects]
    .map((subject) => ({ teacher_id: teacherId, student_id: s.id, subject })));
  if (!rows.length) return;
  const { error } = await supabase.from('teacher_student')
    .upsert(rows, { onConflict: 'teacher_id,student_id,subject', ignoreDuplicates: true });
  if (error) console.error('[teacherScope] saving class links failed:', error.message);
}

/**
 * links: [{ student_id, subject, ... }] -> the links this teacher may see now, plus
 * { student_id, subject: null, users } for classmates who have no link.
 */
async function scopeLinks(teacherId, links) {
  const list = links || [];
  if (!teacherId) return list;
  const { data: teacher } = await supabase.from('users').select('id, email, school, school_id').eq('id', teacherId).maybeSingle();
  if (!teacher || !teacher.school_id) return list;
  const linked = new Set(list.map((l) => l.student_id));
  const manual = new Set(list.filter((l) => l.subject === MANUAL_LINK).map((l) => l.student_id));
  const [classes, { data: linkedRows }] = await Promise.all([
    allowedClasses(teacher),
    linked.size
      ? supabase.from('users').select('id, name, email, school, school_id, grade, section, status').in('id', [...linked])
      : { data: [] },
  ]);
  // Our own automatic checks use pretend students; real teachers do not see them.
  const hide = (s) => !isTestAccount(teacher) && isTestAccount(s);
  const ok = new Set((linkedRows || [])
    .filter((s) => !hide(s) && s.status !== 'archived' && (
      (s.school_id === teacher.school_id && classes.has(classKey(s.grade, s.section)))
      || (manual.has(s.id) && sameSchool(teacher, s))))
    .map((s) => s.id));
  const unlinked = (await classStudents(teacher.school_id, classes)).filter((s) => !linked.has(s.id));
  await saveClassLinks(teacher.id, unlinked, classes);
  return [
    ...list.filter((l) => ok.has(l.student_id)),
    ...unlinked.filter((s) => !hide(s)).map((s) => ({ student_id: s.id, subject: null, users: s })),
  ];
}

/**
 * The teacher's role in one class (My Classes → a class → Student Progress):
 *   home      → Home Class teacher (academic_structure classTeacherEmail): every subject
 *   subjects  → Teaching Class: only the subjects assigned to them in THIS class
 *               (teacher_class_assignments, plus their published timetable periods)
 * Same rules as school-admin-service services/classAccess.js teacherClassRole.
 */
async function teacherClassRole(teacherId, grade, section) {
  const none = { home: false, subjects: [], allowed: false };
  const g = String(grade || '').trim();
  const s = String(section || '').trim();
  if (!teacherId || !g) return none;
  const { data: teacher } = await supabase.from('users').select('id, email, school_id').eq('id', teacherId).maybeSingle();
  if (!teacher || !teacher.school_id) return none;

  const [{ data: school }, { data: assigned }, { data: timetable }] = await Promise.all([
    supabase.from('schools').select('academic_structure').eq('id', teacher.school_id).maybeSingle(),
    supabase.from('teacher_class_assignments').select('grade, section, subject')
      .eq('school_id', teacher.school_id).eq('teacher_id', teacher.id).eq('status', 'active'),
    supabase.from('class_timetables').select('id').eq('school_id', teacher.school_id).eq('grade', g).eq('section', s).maybeSingle(),
  ]);
  const gradeEntry = (school?.academic_structure?.grades || []).find((x) => key(x?.name) === key(g));
  if (gradeEntry?.archived) return none;
  const sectionEntry = (gradeEntry?.sections || []).find((x) => key(x?.name) === key(s));
  if (sectionEntry?.archived) return none;
  const home = !!sectionEntry && !!key(teacher.email) && key(sectionEntry.classTeacherEmail) === key(teacher.email);

  const subjects = new Map();
  const addSubject = (name) => { const v = String(name || '').trim(); if (v && !subjects.has(v.toLowerCase())) subjects.set(v.toLowerCase(), v); };
  for (const a of assigned || []) if (classKey(a.grade, a.section) === classKey(g, s)) addSubject(a.subject);
  if (timetable?.id) {
    const { data: slots } = await supabase.from('timetable_slots').select('subject_name')
      .eq('timetable_id', timetable.id).eq('teacher_id', teacher.id);
    for (const sl of slots || []) addSubject(sl.subject_name);
  }
  const list = [...subjects.values()].sort((a, b) => a.localeCompare(b));
  return { home, subjects: list, allowed: home || list.length > 0 };
}

module.exports = { scopeLinks, allowedClasses, teacherClassRole, classKey };
