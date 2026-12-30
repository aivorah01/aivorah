/** The people each role can message (GET /messages/contacts). */
const supabase = require('./supabase');
const { isTestAccount } = require('../../shared/testAccounts');

const uniq = (list) => [...new Set(list.filter(Boolean))];
const card = (user, role, context) => ({ id: user.id, name: user.name || user.email, email: user.email, role, context });
const classLabel = (u) => [u.grade, u.section].filter(Boolean).join(' ');

async function rows(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data || [];
}

const PERSON = 'id, name, email, role, school_id, grade, section';
const CHUNK = 150; // keeps the request URL short for big schools
async function usersIn(column, values) {
  const list = uniq(values);
  const out = [];
  for (let i = 0; i < list.length; i += CHUNK) {
    out.push(...await rows(supabase.from('users').select(PERSON).in(column, list.slice(i, i + CHUNK))));
  }
  return out;
}

async function parentsOf(students) {
  const nameById = new Map(students.map((s) => [s.id, s.name]));
  const ids = uniq(students.map((s) => s.id));
  const kids = new Map();
  for (let i = 0; i < ids.length; i += CHUNK) {
    const links = await rows(supabase.from('parent_children').select('parent_email, child_id').in('child_id', ids.slice(i, i + CHUNK)));
    for (const l of links) {
      if (!kids.has(l.parent_email)) kids.set(l.parent_email, []);
      kids.get(l.parent_email).push(nameById.get(l.child_id));
    }
  }
  if (!kids.size) return [];
  const parents = await usersIn('email', [...kids.keys()]);
  return parents.map((p) => card(p, 'parent', `Parent of ${uniq(kids.get(p.email) || []).join(', ')}`));
}

async function staffOf(me, roles) {
  if (!me.school_id) return [];
  const staff = await rows(supabase.from('users').select(PERSON)
    .eq('school_id', me.school_id).in('role', roles).neq('email', me.email));
  return staff.map((s) => card(s, s.role, s.role === 'school_admin' ? 'School Administrator' : 'Teacher'));
}

async function forParent(me, verified) {
  const links = await rows(supabase.from('parent_children').select('child_id').eq('parent_email', me.email));
  if (!links.length) return staffOf(me, ['school_admin']);
  const children = await usersIn('id', links.map((l) => l.child_id));
  const childName = new Map(children.map((c) => [c.id, c.name || 'Your child']));

  const teaches = new Map();
  for (const t of await rows(supabase.from('teacher_student').select('teacher_id, student_id').in('student_id', [...childName.keys()]))) {
    if (!teaches.has(t.teacher_id)) teaches.set(t.teacher_id, []);
    teaches.get(t.teacher_id).push(childName.get(t.student_id));
  }
  const out = teaches.size
    ? (await usersIn('id', [...teaches.keys()])).map((t) => card(t, 'teacher', `Teacher of ${uniq(teaches.get(t.id) || []).join(', ')}`))
    : [];
  for (const school_id of uniq([me.school_id, ...children.map((c) => c.school_id)])) {
    out.push(...await staffOf({ ...me, school_id }, ['school_admin']));
  }
  if (verified) out.push(...children.filter((c) => c.email).map((c) => card(c, 'student', 'Your child')));
  return out;
}

async function forTeacher(me, verified) {
  const links = await rows(supabase.from('teacher_student').select('student_id').eq('teacher_id', me.id));
  const students = links.length ? await usersIn('id', links.map((l) => l.student_id)) : [];
  const out = students.length ? await parentsOf(students) : [];
  out.push(...await staffOf(me, ['teacher', 'school_admin']));
  if (verified) out.push(...students.filter((s) => s.email).map((s) => card(s, 'student', `Your student${classLabel(s) ? ` · ${classLabel(s)}` : ''}`)));
  return out;
}

async function forSchoolAdmin(me, verified) {
  if (!me.school_id) return [];
  const out = await staffOf(me, ['teacher', 'school_admin']);
  if (!verified) return out;
  const students = [];
  for (let from = 0; ; from += 1000) { // Supabase returns at most 1000 rows at a time
    const page = await rows(supabase.from('users').select(PERSON).eq('school_id', me.school_id)
      .eq('role', 'student').neq('status', 'archived').order('name').order('id').range(from, from + 999));
    students.push(...page);
    if (page.length < 1000) break;
  }
  out.push(...await parentsOf(students));
  out.push(...students.filter((s) => s.email).map((s) => card(s, 'student', `Student${classLabel(s) ? ` · ${classLabel(s)}` : ''}`)));
  return out;
}

async function forStudent(me) {
  const out = [];
  if (me.school_id && me.grade) {
    let q = supabase.from('users').select(PERSON).eq('school_id', me.school_id)
      .eq('role', 'student').eq('grade', me.grade).neq('status', 'archived').neq('email', me.email);
    q = me.section ? q.eq('section', me.section) : q.is('section', null);
    out.push(...(await rows(q.order('name'))).filter((s) => s.email).map((s) => card(s, 'student', 'Classmate')));
  }
  const teacherLinks = await rows(supabase.from('teacher_student').select('teacher_id').eq('student_id', me.id));
  if (teacherLinks.length) out.push(...(await usersIn('id', teacherLinks.map((l) => l.teacher_id))).map((t) => card(t, 'teacher', 'Your teacher')));
  const parentLinks = await rows(supabase.from('parent_children').select('parent_email').eq('child_id', me.id));
  if (parentLinks.length) out.push(...(await usersIn('email', parentLinks.map((l) => l.parent_email))).map((p) => card(p, 'parent', 'Your parent')));
  out.push(...await staffOf(me, ['school_admin']));
  return out;
}

const BY_ROLE = { parent: forParent, teacher: forTeacher, school_admin: forSchoolAdmin, student: forStudent };

/** verified: the caller proved who they are. Without it, no student is ever listed. */
async function contactsFor(me, role, verified) {
  const list = BY_ROLE[role] ? await BY_ROLE[role](me, verified) : [];
  const seen = new Set();
  const hideTests = !isTestAccount(me);
  const self = String(me.email || '').trim().toLowerCase();
  return list.filter((c) => c.email && String(c.email).trim().toLowerCase() !== self && !(hideTests && isTestAccount(c)) && !seen.has(c.email) && seen.add(c.email));
}

module.exports = { contactsFor };
