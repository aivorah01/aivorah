/**
 * Connects students with the teachers of the class they are in, as
 * teacher_student links (the student list, messages and class assignments all
 * use them). Call it after anything that sets a student's school, grade or
 * section. Also used by students-service and platform-admin-service, so the
 * Supabase client is passed in.
 *
 *   Home Class teacher (schools.academic_structure)  -> subject "Homeroom"
 *   Teaching Classes (teacher_class_assignments)     -> the assigned subject
 *
 * A student who left a class loses that class's links. Links a teacher made
 * themselves, and any other link, are left alone.
 * Never throws: the student is already saved when this runs, and the teacher's
 * student list adds a missing link later (teacher-dashboard-service teacherScope.js).
 */
const HOMEROOM = 'Homeroom';
const CHUNK = 150; // keeps the request URL short

const key = (v) => String(v || '').trim().toLowerCase();
const classKey = (grade, section) => `${key(grade)}|${key(section)}`;
const linkKey = (teacherId, subject) => `${teacherId}|${key(subject)}`;

async function rows(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data || [];
}

/** Map of classKey -> [{ teacherId, subject }] for one school, plus every link its classes give. */
async function classTeachers(supabase, schoolId) {
  const [schools, teachers, assigned] = await Promise.all([
    rows(supabase.from('schools').select('academic_structure').eq('id', schoolId)),
    rows(supabase.from('users').select('id, email').eq('school_id', schoolId).eq('role', 'teacher')),
    rows(supabase.from('teacher_class_assignments').select('teacher_id, grade, section, subject').eq('school_id', schoolId).eq('status', 'active')),
  ]);
  const idByEmail = new Map(teachers.map((t) => [key(t.email), t.id]));
  const byClass = new Map();
  const add = (grade, section, teacherId, subject) => {
    if (!teacherId || !key(subject)) return;
    const k = classKey(grade, section);
    if (!byClass.has(k)) byClass.set(k, []);
    byClass.get(k).push({ teacherId, subject: String(subject).trim() });
  };
  for (const g of schools[0]?.academic_structure?.grades || []) {
    if (g?.archived) continue;
    for (const s of g?.sections || []) {
      if (!s?.archived && key(s.classTeacherEmail)) add(g.name, s.name, idByEmail.get(key(s.classTeacherEmail)), HOMEROOM);
    }
  }
  for (const a of assigned) add(a.grade, a.section, a.teacher_id, a.subject);
  const given = new Set([...byClass.values()].flat().map((l) => linkKey(l.teacherId, l.subject)));
  return { byClass, given };
}

async function syncChunk(supabase, ids, schools) {
  const [students, links] = await Promise.all([
    rows(supabase.from('users').select('id, role, school_id, grade, section, status').in('id', ids)),
    rows(supabase.from('teacher_student').select('teacher_id, student_id, subject').in('student_id', ids)),
  ]);
  const missing = [];
  const stale = new Map(); // "teacher|subject" -> { teacherId, subject, ids }
  for (const st of students) {
    if (st.role !== 'student' || !st.school_id || st.status === 'archived') continue;
    if (!schools.has(st.school_id)) schools.set(st.school_id, await classTeachers(supabase, st.school_id));
    const { byClass, given } = schools.get(st.school_id);
    const wanted = byClass.get(classKey(st.grade, st.section)) || [];
    const wantedKeys = new Set(wanted.map((l) => linkKey(l.teacherId, l.subject)));
    const have = links.filter((l) => l.student_id === st.id);
    const haveKeys = new Set(have.map((l) => linkKey(l.teacher_id, l.subject)));
    for (const l of wanted) {
      if (haveKeys.has(linkKey(l.teacherId, l.subject))) continue;
      missing.push({ teacher_id: l.teacherId, student_id: st.id, subject: l.subject });
    }
    for (const l of have) {
      const k = linkKey(l.teacher_id, l.subject);
      if (wantedKeys.has(k) || !(given.has(k) || key(l.subject) === key(HOMEROOM))) continue;
      if (!stale.has(k)) stale.set(k, { teacherId: l.teacher_id, subject: l.subject, ids: [] });
      stale.get(k).ids.push(st.id);
    }
  }
  if (missing.length) {
    await rows(supabase.from('teacher_student').upsert(missing, { onConflict: 'teacher_id,student_id,subject', ignoreDuplicates: true }));
  }
  for (const s of stale.values()) {
    await rows(supabase.from('teacher_student').delete().eq('teacher_id', s.teacherId).eq('subject', s.subject).in('student_id', s.ids));
  }
}

async function syncClassLinks(supabase, studentIds) {
  const ids = [...new Set([].concat(studentIds).filter(Boolean))];
  const schools = new Map();
  try {
    for (let i = 0; i < ids.length; i += CHUNK) await syncChunk(supabase, ids.slice(i, i + CHUNK), schools);
  } catch (err) {
    console.error('[classLinks] connecting students with their class teachers failed:', err.message);
  }
}

module.exports = { syncClassLinks };
