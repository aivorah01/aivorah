// The real backend server and the built website on this computer, with a real
// Postgres in memory. Nothing live is touched. Only sign-in is a stand-in: the
// address inside the token is believed. Used by playwright.config.js.
const fs = require('fs');
const http = require('http');
const path = require('path');
const Module = require('module');
const { ports, SCHOOL, PEOPLE } = require('./people.cjs');

const ROOT = path.join(__dirname, '..', '..', '..');
const BACKEND = path.join(ROOT, 'backend');
const WEB = path.join(__dirname, '.web');
const ENGINES = ['assessment', 'content', 'teaching', 'engines'];
if (!fs.existsSync(path.join(WEB, 'index.html'))) throw new Error('Build the website first: npm run learning:build');

Object.assign(process.env, { PORT: String(ports.api), BACKGROUND_JOBS: 'off', SUPABASE_URL: 'http://localhost:1', QDRANT_URL: 'http://localhost:1' });
for (const k of ['SUPABASE_SERVICE_KEY', 'QDRANT_API_KEY', 'GROQ_API_KEY', 'ENCRYPTION_KEY']) process.env[k] = 'test';

const { createPgliteSupabase } = require(path.join(BACKEND, 'assessment-service/tests/helpers/pgliteSupabase'));
let db;
const stub = (file, exports) => { const m = new Module(file); m.exports = exports; m.loaded = true; require.cache[require.resolve(file)] = m; };
for (const e of ENGINES) {
  stub(path.join(BACKEND, `${e}-service/services/supabase.js`), { from: (...a) => db.from(...a), rpc: (...a) => db.rpc(...a) });
  stub(path.join(BACKEND, `${e}-service/services/firebaseAdmin.js`), { auth: () => ({ verifyIdToken: async (t) => JSON.parse(Buffer.from(t.split('.')[1], 'base64url')) }) });
}

// The bell and the switches in Settings.
for (const e of ['messages', 'profile']) stub(path.join(BACKEND, `${e}-service/services/supabase.js`), { from: (...a) => db.from(...a), rpc: (...a) => db.rpc(...a) });
stub(path.join(BACKEND, 'messages-service/services/firebaseAdmin.js'), { auth: () => ({ verifyIdToken: async (t) => JSON.parse(Buffer.from(t.split('.')[1], 'base64url')) }) });

// Saves the practice tests of My Learning Paths.
stub(path.join(BACKEND, 'leaderboard-service/services/supabase.js'), { from: (...a) => db.from(...a), rpc: (...a) => db.rpc(...a) });

// The syllabus comes from the live search store; a short one stands in for it.
stub(path.join(BACKEND, 'learning-paths-service/services/syllabusTopics.js'), {
  syllabusTopics: async (curriculum, grade) => (grade === 'Grade 9' ? [
    { subject: 'Mathematics', topic: 'Polynomials', chapter: 'Exploring Algebra', chapterNo: 2 },
    { subject: 'Science', topic: 'Light', chapter: 'Light and Mirrors', chapterNo: 5 },
  ] : []),
});

const text = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

(async () => {
  db = await createPgliteSupabase(path.join(ROOT, 'database/supabase/migrations'));
  const rows = Object.values(PEOPLE).map((p) => `(${[p.id, p.name, p.email, p.role, p.grade, p.section, p.schoolId].map(text).join(',')})`);
  await db.db.exec(`insert into schools (id, name, academic_structure) values
      ('${SCHOOL.alpha}', 'Alpha School', '{"grades":[{"name":"Grade 3","sections":[{"name":"A","classTeacherEmail":"${PEOPLE.teacher.email}"}]},{"name":"Grade 9","sections":[{"name":"A","classTeacherEmail":"${PEOPLE.teacher.email}"}]}]}'), ('${SCHOOL.beta}', 'Beta School', '{"grades":[{"name":"Grade 3","sections":[{"name":"A","classTeacherEmail":"${PEOPLE.otherTeacher.email}"}]}]}');
    insert into users (id, name, email, role, grade, section, school_id) values ${rows.join(',')};
    insert into parent_children (parent_email, child_id) values ('${PEOPLE.parent.email}', '${PEOPLE.student.id}'), ('${PEOPLE.olderParent.email}', '${PEOPLE.older.id}');`);

  require(path.join(BACKEND, 'server')).server.listen(ports.api, '127.0.0.1');

  // The test asks here for what a person cannot do in a page: read a table, or let days pass.
  http.createServer(async (req, res) => {
    let sql = '';
    for await (const c of req) sql += c;
    try { res.end(JSON.stringify((await db.db.query(sql)).rows)); } catch (err) { res.statusCode = 500; res.end(err.message); }
  }).listen(ports.sql, '127.0.0.1');

  http.createServer((req, res) => {
    const asked = path.join(WEB, path.normalize(decodeURIComponent(req.url.split('?')[0])));
    const file = asked.startsWith(WEB) && fs.existsSync(asked) && fs.statSync(asked).isFile() ? asked : path.join(WEB, 'index.html');
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  }).listen(ports.web, '127.0.0.1');

  // Approved lessons are kept for a minute; the test does not wait that long.
  setInterval(() => require(path.join(BACKEND, 'teaching-service/services/engines')).age(61_000), 1000);
})();
