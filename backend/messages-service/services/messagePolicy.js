/**
 * Who may message whom when a STUDENT is part of the conversation, and proof
 * that the caller really is the person they say they are.
 *
 * Every message route needs a verified sign-in. When a child is involved, only
 * these pairs are allowed:
 *   student <-> student       same school, grade and section
 *   student <-> teacher       the teacher is linked to the student
 *   student <-> parent        the parent is linked to the student
 *   student <-> school admin  same school
 */
const supabase = require('./supabase');
const firebaseAdmin = require('./firebaseAdmin');

const clean = (email) => String(email || '').trim().toLowerCase();
const same = (a, b) => String(a ?? '').trim() === String(b ?? '').trim();
const isStudent = (user) => user?.role === 'student';

/** Express middleware: req.verifiedEmail is the signed-in email, or null. Never blocks. */
async function readIdentity(req, _res, next) {
  req.verifiedEmail = null;
  const match = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (match && firebaseAdmin) {
    try {
      req.verifiedEmail = clean((await firebaseAdmin.auth().verifyIdToken(match[1])).email) || null;
    } catch { /* treated as not signed in */ }
  }
  next();
}

/**
 * Express middleware, after readIdentity: a request may only name the person who
 * is signed in. Without it, anyone who knew an email could read or send as them.
 */
const CALLER_FIELDS = ['userEmail', 'senderEmail', 'parentEmail', 'email', 'adminEmail', 'creatorEmail'];
function requireSelf(req, res, next) {
  const named = CALLER_FIELDS.flatMap((f) => [req.query?.[f], req.body?.[f]]).filter(Boolean).map(clean);
  if (req.verifiedEmail && named.every((email) => email === req.verifiedEmail)) return next();
  return res.status(401).json({ error: 'Please sign in again to use messages.' });
}

const isVerified = (req, email) => !!req.verifiedEmail && req.verifiedEmail === clean(email);

/** Looks up people by email. Returns a Map keyed by lowercased email. */
async function findPeople(emails) {
  const wanted = [...new Set(emails.map(clean).filter(Boolean))];
  if (!wanted.length) return new Map();
  const { data, error } = await supabase.from('users')
    .select('id, name, email, role, school_id, grade, section, status').in('email', wanted);
  if (error) throw new Error(error.message);
  return new Map((data || []).filter((u) => u?.email).map((u) => [clean(u.email), u]));
}

/** True when reading or changing this conversation must be refused (a student is in it and the caller is not verified). */
async function needsSignIn(req, claimedEmail, emails) {
  if (isVerified(req, claimedEmail)) return false;
  const people = await findPeople(emails);
  return [...people.values()].some(isStudent);
}

async function linked(table, filters) {
  let q = supabase.from(table).select('*');
  for (const [column, value] of Object.entries(filters)) q = q.eq(column, value);
  const { data, error } = await q.limit(1);
  if (error) throw new Error(error.message);
  return !!(data && data.length);
}

/** May these two people message each other? Only called when at least one is a student. */
async function studentPairAllowed(a, b) {
  if (!a || !b || a.id === b.id) return false;
  if (a.status === 'archived' || b.status === 'archived') return false;
  if (isStudent(a) && isStudent(b)) {
    return !!a.school_id && a.school_id === b.school_id && !!a.grade && same(a.grade, b.grade) && same(a.section, b.section);
  }
  const [student, other] = isStudent(a) ? [a, b] : [b, a];
  // An account can be both a parent and a teacher, so the link decides, not the stored role.
  if (other.role === 'school_admin' && other.school_id && other.school_id === student.school_id) return true;
  if (await linked('teacher_student', { teacher_id: other.id, student_id: student.id })) return true;
  return linked('parent_children', { parent_email: clean(other.email), child_id: student.id });
}

module.exports = { requireSelf, readIdentity, isVerified, findPeople, needsSignIn, studentPairAllowed, isStudent, clean };
