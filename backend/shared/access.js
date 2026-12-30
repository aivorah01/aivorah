/**
 * Who may call what, for the whole backend. server.js runs this before a request
 * reaches a service, because many services take the person's email or id from the
 * request and never check who is asking.
 *
 *  1. Everything needs a valid sign-in (Firebase ID token), except PUBLIC below.
 *  2. RULES: routes that name a person are checked against the signed-in person.
 *     "Yourself", "a child of yours", "a student of yours" or "an Aivorah admin".
 *
 * Services that check people themselves (messages, attendance, platform-admin, ...)
 * keep doing so; for them only step 1 applies. A new route needs a rule here when
 * it takes an email or a student id.
 */
const express = require('express');
const crypto = require('crypto');
const { keepFor } = require('./keepFor');

const clean = (v) => String(v ?? '').toLowerCase().trim();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ── Calls between our own services ──────────────────────────────────────────
// New at every start and never leaves this process.
const INTERNAL_KEY = crypto.randomUUID();
const INTERNAL_HEADER = 'x-aivorah-internal';

/** Puts the internal key on calls to this same server. */
function withInternalKey(baseFetch, self) {
  return (input, init) => {
    if (typeof input !== 'string' || !(input === self || input.startsWith(`${self}/`))) return baseFetch(input, init);
    const headers = new Headers(init?.headers);
    headers.set(INTERNAL_HEADER, INTERNAL_KEY);
    return baseFetch(input, { ...init, headers });
  };
}

// ── Open without a sign-in: "METHOD /service/path" ──────────────────────────
// `limit` = most calls in ten minutes from one address (a whole school can share one).
const PUBLIC = [
  { on: /^GET \/[a-z-]+\/(health|ready|version|openapi\.json)$/ },
  // Links in emails, book pictures.
  { on: /^GET \/auth\/(v|data\/ncert_books)\// },
  { on: /^GET \/auth\/user\/verify\// },
  // Before signing in.
  { on: /^POST \/auth\/user\/send-password-reset$/, limit: 60 },
  { on: /^GET \/auth\/user\/role$/, limit: 300 },
  { on: /^GET \/auth\/user\/check-verified$/, limit: 3000 },
  { on: /^POST \/auth\/website\//, limit: 200 },
  // Opened by the browser itself (sound, book and paper files), which sends no token.
  { on: /^GET \/bedtime-stories\/(sounds|data\/audio\/stories)\// },
  { on: /^GET \/learning-paths\/(papers\/pdf|icse\/book)$/ },
  // The interactive quiz runs in its own frame and cannot see the token.
  { on: /^POST \/assignments\/quiz\/grade-answer$/, limit: 3000 },
  { on: /^GET \/assignments\/quiz\/transliterate$/, limit: 6000 },
  // Scheduled jobs; the routes check their own secret.
  { on: /^POST \/world-and-you\/current-affairs\/pipeline\// },
  { on: /^POST \/attendance\/current-affairs\/pipeline\// },
  { on: /^POST \/assignments\/jobs\/process$/ },
];

// ── Rules ───────────────────────────────────────────────────────────────────
// Each check gets { p: parts of the path, q: query, b: body, may } and answers
// true or false. `may` holds the questions that can be asked (see questions()).
// Express ignores upper and lower case in paths, so the rules do too.
const R = (method, path, check, { body = false } = {}) => ({ method, path: new RegExp(path.source, 'i'), check, body });
const B = { body: true };
const any = () => true;

const RULES = {
  auth: [
    R('POST', /^\/user\/sync$/, ({ b, may }) => may.self(b.email), B),
    R('POST', /^\/user\/send-verification$/, ({ b, may }) => may.self(b.email), B),
  ],
  profile: [
    R('GET', /^\/user\/preferences$/, ({ q, may }) => may.see(q.email)),
    R('PATCH', /^\/user\/(profile|preferences|add-role)$/, ({ b, may }) => may.self(b.email), B),
    R('POST', /^\/user\/push-token$/, ({ b, may }) => may.self(b.email), B),
    R('POST', /^\/user\/upload-photo$/, ({ b, may }) => may.self(b.userEmail), B),
    R('POST', /^\/parent\/([^/]+)\//, ({ p, may }) => may.self(p[0])),
    R('POST', /^\/branding\/logo$/, ({ may }) => may.staff()),
  ],
  students: [
    R('*', /^\/teacher\/students\/init-auth$/, ({ may }) => may.adult()),
    R('*', /^\/teacher\/([^/]+)\//, async ({ p, may }) => await may.self(p[0]) && may.adult()),
    R('GET', /^\/student\/available-to-link$/, async ({ q, may }) => await may.self(q.teacherEmail) && may.adult()),
    R('GET', /^\/student\/([^/]+)/, ({ p, may }) => may.see(p[0])),
  ],
  'teacher-dashboard': [
    R('GET', /^\/student\/(?:recent-activity\/)?by-teacher\/([^/]+)/, ({ p, may }) => may.self(p[0])),
    R('GET', /^\/student\/([^/]+)\/topic\//, ({ p, may }) => may.see(p[0])),
  ],
  'parental-controls': [
    R('GET', /^\/parent\/screen-time-status\/([^/]+)$/, ({ p, may }) => may.see(p[0])),
    R('*', /^\/parent\/([^/]+)\//, ({ p, may }) => may.self(p[0])),
  ],
  'daily-habits': [
    R('GET', /^\/habits\/(?:today|history)$/, ({ q, may }) => !q.userEmail || may.see(q.userEmail)),
    R('POST', /^\/habits\/checkin$/, ({ b, may }) => may.self(b.userEmail), B),
    R('GET', /^\/habits\/parent-tasks$/, ({ q, may }) => !q.childId || may.see(q.childId)),
    R('POST', /^\/habits\/parent-tasks$/, async ({ b, may }) => await may.self(b.parentEmail) && may.see(b.childId), B),
    R('DELETE', /^\/habits\/parent-tasks\/([^/]+)$/, async ({ p, may, row }) => {
      const task = await row('parent_daily_tasks', p[0], 'parent_email');
      return !task || may.self(task.parent_email);
    }),
  ],
  leaderboard: [
    R('GET', /^\/student\/leaderboard$/, any),
    R('POST', /^\/student\/track-attempt$/, ({ b, may }) => may.self(b.studentId), B),
    R('GET', /^\/student\/([^/]+)/, ({ p, may }) => may.see(p[0])),
    R('*', /^\/student\/([^/]+)/, ({ p, may }) => may.self(p[0])),
  ],
  challenges: [
    R('GET', /^\/challenges\/assigned-by$/, ({ q, may }) => !q.assignedById || may.self(q.assignedById)),
    R('GET', /^\/challenges(?:\/(?:assigned|new-count))?$/, ({ q, may }) => !q.studentId || may.see(q.studentId)),
    R('POST', /^\/challenges\/(?:assign|unassign)$/, async ({ b, may }) =>
      (!b.assignedById || await may.self(b.assignedById)) && may.see(b.studentId), B),
    R('POST', /^\/challenges\/[^/]+\/complete$/, ({ b, may }) => may.self(b.studentId), B),
  ],
  schedule: [
    R('GET', /^\/schedule\/teacher$/, ({ q, may }) => may.self(q.email)),
    R('GET', /^\/schedule(?:\/(?:month|upcoming))?$/, ({ q, may }) => !q.studentId || may.see(q.studentId)),
    R('GET', /^\/schedule\/ical$/, ({ q, may }) => (q.studentId ? may.see(q.studentId) : q.role === 'teacher' && may.self(q.email))),
    R('GET', /^\/schedule\/event\/([^/]+)$/, async ({ p, may, row }) => {
      const e = await row('schedule_events', p[0], 'student_id, created_by_id');
      return !e || e.student_id === 'all' || (!!e.created_by_id && await may.self(e.created_by_id)) || may.see(e.student_id);
    }),
    R('*', /^\/schedule\/teacher\/events/, any), // checked in the service
    R('POST', /^\/schedule$/, async ({ b, may }) =>
      (!b.creatorEmail || await may.self(b.creatorEmail)) && (b.studentId === 'all' ? may.adult() : may.see(b.studentId)), B),
    R('*', /^\/schedule\/([^/]+)$/, async ({ p, b, may, row }) => {
      const e = await row('schedule_events', p[0], 'student_id, created_by_id');
      if (!e) return true; // the service says it is not there
      if (b.studentId && !(b.studentId === 'all' ? await may.adult() : await may.see(b.studentId))) return false;
      if (e.created_by_id) return may.self(e.created_by_id);
      return e.student_id === 'all' ? may.admin() : may.see(e.student_id);
    }, B),
    R('GET', /^\/timetable$/, ({ q, may }) => may.self(q.email)),
    R('PUT', /^\/timetable\//, ({ b, may }) => may.self(b.email), B),
  ],
  assignments: [
    R('GET', /^\/assignments$/, async ({ q, may }) =>
      (!q.teacherId || await may.self(q.teacherId)) && (!q.studentId || await may.see(q.studentId))),
    R('POST', /^\/assignments$/, async ({ b, may }) =>
      (!b.createdById || await may.self(b.createdById)) && (b.studentId ? may.see(b.studentId) : may.adult()), B),
    R('POST', /^\/assignments\/([^/]+)\/submit$/, ({ b, may }) => may.self(b.studentId), B),
    R('PUT', /^\/assignments\/([^/]+)\/complete$/, (c) =>
      (c.b.studentId ? c.may.self(c.b.studentId) : ownsAssignment(c)), B),
    R('DELETE', /^\/assignments\/(?!library\/)([^/]+)$/, (c) => ownsAssignment(c)),
    R('GET', /^\/assignments\/(?!library\/)([^/]+)\/submissions$/, (c) => ownsAssignment(c)),
    R('PUT', /^\/assignments\/([^/]+)\/teacher-feedback$/, async (c) =>
      await ownsAssignment(c) && (!c.b.teacherEmail || c.may.self(c.b.teacherEmail)), B),
  ],
  'ai-coach': [
    R('POST', /^\/ask(?:\/(?:stream|teacher|parent|feedback))?$/, async ({ b, may }) => {
      for (const email of [b.userEmail, b.teacherEmail, b.parentEmail, b.studentEmail]) {
        if (email && !(await may.self(email))) return false;
      }
      return true;
    }, B),
  ],
  'learning-paths': [
    R('POST', /^\/curriculum\/school-quizzes$/, ({ may }) => may.admin()), // writes to the shared search store
    R('POST', /^\/ibpyp\/track-result$/, ({ b, may }) => !b.studentId || may.self(b.studentId), B),
  ],
  'world-and-you': [
    R('POST', /^\/daily-tidbit\/quiz-complete$/, ({ b, may }) => !b.studentId || may.self(b.studentId), B),
  ],
  'bedtime-stories': [
    R('POST', /^\/stories\/prewarm$/, ({ may }) => may.admin()), // makes every story's sound: costly
  ],
  'school-admin': [
    R('GET', /^\/announcements(?:\/(?!admin\/)[^/]+)?$/, ({ q, may }) => !q.userEmail || may.self(q.userEmail)),
    R('POST', /^\/announcements\/[^/]+\/(?:seen|dismiss)$/, ({ b, may }) => may.self(b.userEmail), B),
    R('GET', /^\/resources$/, ({ q, may }) => may.self(q.email)),
    R('*', /^\/resources\//, ({ b, may }) => may.self(b.email), B),
  ],
};

async function ownsAssignment({ p, may, row }) {
  const a = await row('assignments', p[0], 'created_by_id, student_id');
  if (!a) return true; // the service says it is not there
  return a.created_by_id ? may.self(a.created_by_id) : may.admin();
}

// ── The gate ────────────────────────────────────────────────────────────────
function createAccess({ supabase, verifyIdToken, adminEmails }) {
  const tokens = keepFor(60_000, { max: 20_000 });
  const people = keepFor(60_000, { max: 20_000 });
  const relations = keepFor(60_000, { max: 50_000 });
  const parseBody = express.json({ limit: '100mb' });
  const counts = new Map();

  async function signedIn(req) {
    const match = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    if (!match) return null;
    const claims = await tokens.get(match[1], () => verifyIdToken(match[1]));
    if (claims.exp && claims.exp < Date.now() / 1000 - 60) return null;
    const email = clean(claims.email);
    return email ? { email } : null;
  }

  const COLUMNS = 'id, email, role, school_id, school';
  async function one(query) {
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data;
  }
  /** `fresh` skips what is remembered: used before saying no, so a role or school given a moment ago counts. */
  function person(idOrEmail, fresh = false) {
    const key = clean(idOrEmail);
    if (!key) return null;
    if (!key.includes('@') && !UUID.test(key)) return null;
    const read = () => one(supabase.from('users').select(COLUMNS).eq(key.includes('@') ? 'email' : 'id', key).maybeSingle());
    return fresh ? read() : people.get(key, read);
  }

  function questions(me) {
    const mine = (fresh) => person(me.email, fresh);
    const admin = async () => adminEmails().has(me.email) || (await mine())?.role === 'super_admin';
    const self = async (who) => {
      const key = clean(who);
      if (!key) return false;
      if (key === me.email) return true;
      return UUID.test(key) && clean((await mine())?.id) === key;
    };
    const see = async (who) => {
      if (await self(who)) return true;
      if (await admin()) return true;
      const them = await person(who);
      if (!them) return false;
      // Only "yes" is remembered: a parent who links a child must see the child at once.
      const yes = await relations.get(`${me.email}|${them.id}`, async () =>
        (await related(await mine(), them)) || (await related(await mine(true), await person(who, true))) || undefined);
      return !!yes;
    };
    async function related(my, them) {
      if (!them) return false;
      const sameSchool = !!my?.school_id && my.school_id === them.school_id;
      if (my?.role === 'school_admin' && sameSchool) return true;
      if (them.role !== 'student') return false;
      if (my?.role === 'teacher' && sameSchool) return true;
      const child = await one(supabase.from('parent_children').select('child_id').eq('parent_email', me.email).eq('child_id', them.id).limit(1));
      if (child?.length) return true;
      if (!my?.id || my.role === 'student') return false;
      const pupil = await one(supabase.from('teacher_student').select('student_id').eq('teacher_id', my.id).eq('student_id', them.id).limit(1));
      return !!pupil?.length;
    }
    const roleIs = async (ok) => ok((await mine())?.role) || ok((await mine(true))?.role) || admin();
    return {
      self, see, admin,
      // Some teachers are saved as parents (an old dual-role mistake), so "adult" is what can be relied on.
      adult: () => roleIs((role) => !!role && role !== 'student'),
      staff: () => roleIs((role) => ['teacher', 'school_admin', 'super_admin'].includes(role)),
    };
  }

  const row = (table, id, columns) => one(supabase.from(table).select(columns).eq('id', id).maybeSingle());

  function tooMany(req, name, limit) {
    // Cloud Run adds the caller's real address last; anything before it is the caller's own text.
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',').pop().trim();
    const now = Date.now();
    const key = `${name}|${ip}`;
    let entry = counts.get(key);
    if (!entry || entry.until < now) {
      if (counts.size > 20_000) for (const [k, v] of counts) if (v.until < now) counts.delete(k);
      entry = { n: 0, until: now + 600_000 };
      counts.set(key, entry);
    }
    return ++entry.n > limit;
  }

  const readBody = (req, res) => new Promise((resolve, reject) => {
    parseBody(req, res, (err) => (err ? reject(err) : resolve(req.body && typeof req.body === 'object' ? req.body : {})));
  });

  /** Answers null when the request may go on, else { status, error }. `url` is the path inside the service. */
  return async function check(req, res, service, url) {
    const path = url.split('?')[0].replace(/\/+$/, '') || '/';
    if (req.method === 'OPTIONS') return null;
    if (req.headers[INTERNAL_HEADER] === INTERNAL_KEY) return null;
    const method = req.method === 'HEAD' ? 'GET' : req.method;

    let me = null;
    let broken = false;
    try { me = await signedIn(req); } catch (err) { broken = /cert fetch|fetch failed/.test(err.message); }

    if (!me) {
      const open = PUBLIC.find((r) => r.on.test(`${method} /${service}${path}`));
      if (open) return open.limit && tooMany(req, String(open.on), open.limit) ? { status: 429, error: 'Too many requests. Please try again in a few minutes.' } : null;
      if (broken) return { status: 503, error: 'Sign-in could not be checked. Please try again.' };
      return { status: 401, error: 'Sign in required' };
    }

    const rule = (RULES[service] || []).find((r) => (r.method === '*' || r.method === method) && r.path.test(path));
    if (!rule) {
      // "//" could slip past a rule here and still reach the route.
      return path.includes('//') && RULES[service] ? { status: 400, error: 'Unclear request' } : null;
    }

    try {
      const p = rule.path.exec(path).slice(1).map((v) => (v === undefined ? v : decodeURIComponent(v)));
      const q = {};
      for (const [k, v] of new URLSearchParams(url.split('?')[1] || '')) {
        // The same name twice would let the check and the service read different people.
        const name = k.replace(/\[.*$/, '');
        if (name in q || name !== k) return { status: 400, error: 'Unclear request' };
        q[k] = v;
      }
      const b = rule.body ? await readBody(req, res) : {};
      if (await rule.check({ p, q, b, may: questions(me), row })) return null;
      console.warn(`[access] refused ${req.method} /${service}${path.replace(/[^/]*(@|%40)[^/]*/gi, ':email')}`);
      return { status: 403, error: 'You do not have access to this.' };
    } catch (err) {
      if (err instanceof URIError || err.status === 400 || err.type === 'entity.parse.failed') return { status: 400, error: 'Unclear request' };
      if (err.status === 413) return { status: 413, error: 'The file is too large.' };
      console.error('[access] check failed:', err.message);
      return { status: 500, error: 'Could not check access. Please try again.' };
    }
  };
}

module.exports = { createAccess, withInternalKey, INTERNAL_HEADER, INTERNAL_KEY, RULES, PUBLIC };
