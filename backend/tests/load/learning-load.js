// Load tests for the learning engines: many learners at once, a full database,
// a slow or broken AI model, and an engine that is away.
//   LOAD_PG_URL=postgres://user@127.0.0.1:5432/postgres npm run load
// Needs a throwaway Postgres on this computer; it makes and drops one database
// there. No live system is touched and no real AI model is called. Everything
// runs on one computer without network delay, so the numbers compare one build
// with the next. They do not predict Cloud Run with Supabase.
//   --quick        smaller numbers, to see that everything runs
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const Module = require('module');
const { Pool, types } = require('pg');

const QUICK = process.argv.includes('--quick');
const URL_ = process.env.LOAD_PG_URL;
if (!URL_ || !/^(localhost|127\.0\.0\.1)$/.test(new URL(URL_).hostname)) { console.error('Set LOAD_PG_URL to a throwaway Postgres on this computer.'); process.exit(1); }

const root = path.join(__dirname, '..', '..');
const { makeClient } = require('../../assessment-service/tests/helpers/pgliteSupabase');
types.setTypeParser(20, Number); // bigint and numeric as numbers, as Supabase sends them
types.setTypeParser(1700, Number);

// ---- stand-ins for Supabase and Firebase, in every engine
const ENGINES = ['engines', 'content', 'assessment', 'teaching'];
const db = { client: null, down: false };
const stub = (file, exports) => { const m = new Module(file); m.exports = exports; m.loaded = true; require.cache[require.resolve(file)] = m; };
const refuse = () => { throw new Error('connect ECONNREFUSED'); };
for (const e of ENGINES) {
  stub(path.join(root, `${e}-service/services/supabase.js`), { from: (...a) => (db.down ? refuse() : db.client.from(...a)), rpc: (...a) => (db.down ? refuse() : db.client.rpc(...a)) });
  stub(path.join(root, `${e}-service/services/firebaseAdmin.js`), { auth: () => ({ verifyIdToken: async (t) => ({ email: t }) }) });
}

const print = console.log;
for (const level of ['log', 'error', 'warn']) console[level] = () => {};
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const percentile = (list, p) => [...list].sort((a, b) => a - b)[Math.max(0, Math.ceil(list.length * p) - 1)];
const spread = (list) => (list.length ? { count: list.length, p50: Math.round(percentile(list, 0.5)), p95: Math.round(percentile(list, 0.95)), p99: Math.round(percentile(list, 0.99)) } : null);

const TOKEN = 'load-test-engine-token';
const [ADD, PV] = ['math.addition.regrouping', 'math.place-value.three-digit'];
const { items } = require('../../assessment-service/data/item-bank');
const bank = new Map(items.map((i) => [i.itemId, i]));
const right = (i) => ({ mcq: () => i.answer.optionId, division: () => `${i.answer.quotient} remainder ${i.answer.remainder}`, explain: () => 'There are 10 ones so I carry one ten to the tens.' }[i.type] || (() => i.answer.value))();

// ---- the server: all four engines behind their paths, as in server.js
let base; const away = new Set(); const apps = {};
const server = http.createServer((req, res) => {
  const m = /^\/([a-z-]+)(.*)$/.exec(req.url);
  if (away.has(m?.[1])) return req.socket.destroy();
  if (!apps[m?.[1]]) return res.writeHead(404).end();
  req.url = m[2] || '/';
  return apps[m[1]](req, res);
});

// ---- the callers
let n = 0;
class Meter {
  constructor() { this.times = {}; this.statuses = {}; this.started = performance.now(); }
  async call(name, who, url, body) {
    n += 1;
    const t = performance.now();
    let status = 'no answer'; let data = null; let headers = null;
    try {
      const res = await fetch(base + url, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${who}`, 'content-type': 'application/json', 'idempotency-key': `load-${String(n).padStart(9, '0')}` }, ...(body ? { body: JSON.stringify(body) } : {}) });
      ({ status, headers } = res);
      data = await res.json();
    } catch { /* counted as 'no answer' */ }
    const ms = performance.now() - t;
    (this.times[name] ||= []).push(ms);
    this.statuses[status] = (this.statuses[status] || 0) + 1;
    return { status, data, ms, retryAfter: headers?.get('retry-after') };
  }
  report() {
    const requests = Object.values(this.times).reduce((a, b) => a + b.length, 0);
    const seconds = (performance.now() - this.started) / 1000;
    return { requests, errors: requests - (this.statuses[200] || 0) - (this.statuses[201] || 0), statuses: this.statuses, requestsPerSecond: Math.round(requests / seconds), milliseconds: Object.fromEntries(Object.entries(this.times).map(([k, v]) => [k, spread(v)])) };
  }
}

const people = async (prefix, count) => {
  await db.client.db.query(`insert into users (name, email, role, grade) select 'L', $1 || g || '@load.test', 'student', 'Grade 3' from generate_series(1, $2::int) g`, [prefix, count]);
  return Array.from({ length: count }, (_, i) => `${prefix}${i + 1}@load.test`);
};
/** One learner: opens the learning path, takes a whole check, sees the next step. */
async function journey(m, who) {
  await m.call('open learning path', who, '/teaching/v1/path');
  const { data: s } = await m.call('start check', who, '/assessment/v1/sessions', { conceptId: PV });
  if (!s?.items) return;
  for (const i of s.items) await m.call(i.type === 'explain' ? 'written answer' : 'marked answer', who, `/assessment/v1/sessions/${s.id}/responses`, { itemId: i.itemId, answer: right(bank.get(i.itemId)) });
  await m.call('finish check', who, `/assessment/v1/sessions/${s.id}/complete`, {});
  await m.call('next step', who, '/teaching/v1/path');
}

// ---- the database
let admin; let name; let pool;
async function connect(max) {
  if (pool) await pool.end();
  const u = new URL(URL_); u.pathname = `/${name}`;
  pool = new Pool({ connectionString: u.toString(), max, connectionTimeoutMillis: 10_000 });
  pool.on('error', () => {});
  const query = pool.query.bind(pool);
  db.client = makeClient({ query });
}
async function build() {
  admin = new Pool({ connectionString: URL_, max: 1 });
  name = `learning_load_${process.pid}`;
  await admin.query(`create database ${name}`);
  await connect(10);
  const dir = path.join(root, '..', 'database', 'supabase', 'migrations');
  await pool.query(`do $$ declare r text; begin foreach r in array array['anon', 'authenticated', 'service_role'] loop if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I', r); end if; end loop; end $$;
    create schema extensions; create schema auth; create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql as 'select null::uuid'; create function auth.jwt() returns jsonb language sql as 'select ''{}''::jsonb'; create function auth.role() returns text language sql as 'select ''service_role''::text';`);
  for (const f of fs.readdirSync(dir).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort()) await pool.query(fs.readFileSync(path.join(dir, f), 'utf8').replace(/^create extension.*$/gim, ''));
  await pool.query(`update assessment_items set review_status = 'approved'; update content_lessons set review_status = 'approved'; analyze;`);
}
/** Runs work while watching how many callers wait for a database connection. */
async function watched(work) {
  let mostWaiting = 0; let busy = 0; let looks = 0;
  const timer = setInterval(() => { mostWaiting = Math.max(mostWaiting, pool.waitingCount); busy += (pool.totalCount - pool.idleCount) / pool.options.max; looks += 1; }, 5);
  try { await work(); } finally { clearInterval(timer); }
  return { connections: pool.options.max, busyShare: looks ? Math.round((busy / looks) * 100) / 100 : null, mostWaiting };
}

// ---- a pretend AI model that speaks Ollama's language
const model = { mode: 'ok', ms: 400, inside: 0, most: 0, calls: 0 };
const modelServer = http.createServer(async (req, res) => {
  for await (const _ of req); // read the request to its end
  model.calls += 1; model.inside += 1; model.most = Math.max(model.most, model.inside);
  let open = true; res.on('close', () => { if (open) { open = false; model.inside -= 1; } });
  if (model.mode === 'hangs') return;
  await pause(model.ms);
  if (model.mode === 'broken') { res.writeHead(500).end('{}'); return; }
  const content = JSON.stringify({ evaluation_status: 'evaluated', rubric_scores: { conceptual_understanding: 1, explanation_reasoning: 1, application: null }, misconception_hypotheses: [], confidence: 0.8, evidence: ['carry one ten'], abstain_reason: null, prompt_version: 'x', model_id: 'x' });
  res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ message: { content }, prompt_eval_count: 450, eval_count: 120 }));
});

const results = {};
const say = (text) => process.stderr.write(`${text}\n`);

async function learnersAtOnce() {
  results.learners = [];
  for (const count of QUICK ? [5] : [20, 50, 100]) {
    const who = await people(`a${count}x`, count);
    const m = new Meter();
    const database = await watched(() => Promise.all(who.map((w) => journey(m, w))));
    results.learners.push({ learnersAtOnce: count, database, ...m.report() });
  }
}
async function contentQueries() {
  const callers = QUICK ? 5 : 50;
  const who = await people('c', callers);
  const m = new Meter();
  await Promise.all(who.map(async (w) => {
    for (let i = 0; i < (QUICK ? 3 : 25); i += 1) {
      await m.call('skill map', w, '/content/v1/content');
      await m.call('lessons of a skill', w, `/content/v1/lessons?conceptId=${ADD}`);
      await m.call('one skill', w, `/content/v1/concepts/${ADD}`);
    }
  }));
  results.contentQueries = { callersAtOnce: callers, ...m.report() };
}
async function fullDatabase() {
  results.database = [];
  const count = QUICK ? 5 : 60;
  for (const max of QUICK ? [2] : [2, 5, 10, 20]) {
    await connect(max);
    const who = await people(`d${max}x`, count);
    const m = new Meter();
    const database = await watched(() => Promise.all(who.map((w) => journey(m, w))));
    const r = m.report();
    results.database.push({ ...database, learnersAtOnce: count, errors: r.errors, requestsPerSecond: r.requestsPerSecond, markedAnswerMs: r.milliseconds['marked answer'] });
  }
  await connect(10);
}
async function aiModel() {
  const { createEvaluator } = require('../../assessment-service/llm/evaluate');
  const { ollama } = require('../../assessment-service/llm/providers');
  const { evaluate } = require('../../assessment-service/domain/evaluators');
  const OLLAMA_URL = `http://127.0.0.1:${modelServer.address().port}`;
  const read = async (mode, count, { timeoutMs = 2000, everyMs = 0 } = {}) => {
    Object.assign(model, { mode, most: 0, calls: 0 });
    const reader = createEvaluator({ providers: [ollama('pretend', { OLLAMA_URL })], timeoutMs });
    const started = performance.now();
    const all = await Promise.all(Array.from({ length: count }, async (_, i) => {
      if (everyMs) await pause(i * everyMs);
      const t = performance.now();
      const r = await reader({ slug: 'addition', question: 'Explain.', answerText: 'There are 10 ones so I carry one ten to the tens.' });
      return { ms: performance.now() - t, ...r.meta, read: r.evaluation.evaluation_status };
    }));
    const why = {};
    for (const a of all.filter((x) => x.fallback)) why[a.problem] = (why[a.problem] || 0) + 1;
    const byModel = all.filter((a) => !a.fallback);
    return {
      model: mode, writtenAnswersAtOnce: everyMs ? `one every ${everyMs} ms` : count, answers: count, readByModel: byModel.length, readByRulesInstead: why, notRead: all.filter((a) => !a.read).length,
      callsToModel: model.calls, mostCallsAtOnce: model.most, answersPerSecond: Math.round(count / ((performance.now() - started) / 10_000)) / 10,
      waitInLineMs: spread(byModel.map((a) => a.queuedMs)), wholeReadingMs: spread(all.map((a) => a.ms)),
      tokens: all.reduce((t, a) => ({ input: t.input + (a.tokens?.input || 0), output: t.output + (a.tokens?.output || 0) }), { input: 0, output: 0 }),
    };
  };
  const t = performance.now();
  for (let k = 0; k < 100_000; k += 1) evaluate(items[0], '45');
  const markingAloneMicroseconds = Math.round(performance.now() - t) / 100;
  results.ai = {
    note: `A pretend model that takes ${model.ms} ms. Marking a sum uses no model at all.`, markingAloneMicroseconds,
    runs: [await read('ok', 10), await read('ok', QUICK ? 20 : 100), await read('ok', QUICK ? 10 : 60, { everyMs: 150 }), await read('broken', 40), await read('hangs', 40)],
  };
}
async function somethingIsAway() {
  const out = {};
  const engines = require('../../teaching-service/services/engines');
  const gateway = require('../../engines-service/services/gateway');
  const registry = require('../../engines-service/services/registry');
  const calm = () => { away.clear(); gateway.reset(); registry.forget(); };
  const many = async (label, who, job) => { const m = new Meter(); await Promise.all(who.map((w) => job(m, w))); const r = m.report(); out[label] = { requests: r.requests, statuses: r.statuses, milliseconds: r.milliseconds }; };
  const path_ = (m, w) => m.call('open learning path', w, '/teaching/v1/path');

  const who = await people('f', QUICK ? 5 : 40);
  engines.forget();
  await Promise.all(who.map((w) => path_(new Meter(), w)));
  away.add('content'); engines.age(61_000);
  await many('Content Engine away, seen before', who, path_);
  calm(); away.add('assessment');
  await many('Assessment Engine away, seen before', who, path_);
  gateway.reset(); engines.forget();
  await many('Assessment Engine away, never seen', who, path_);
  calm(); away.add('teaching');
  await many('Teaching Engine away: checks go on', who, journey2);
  calm();

  db.down = true;
  await many('database away', who, (m, w) => m.call('list skills', w, '/assessment/v1/concepts'));
  db.down = false;
  await many('database back', who, (m, w) => m.call('list skills', w, '/assessment/v1/concepts'));
  results.failures = out;
}
async function journey2(m, who) {
  const { data: s } = await m.call('start check', who, '/assessment/v1/sessions', { conceptId: ADD });
  for (const i of s?.items || []) await m.call('answer', who, `/assessment/v1/sessions/${s.id}/responses`, { itemId: i.itemId, answer: right(bank.get(i.itemId)) });
  if (s?.items) await m.call('finish check', who, `/assessment/v1/sessions/${s.id}/complete`, {});
}
async function tooManyRequests() {
  const [who, other] = await people('g', 2);
  const m = new Meter();
  const all = await Promise.all(Array.from({ length: 200 }, () => m.call('one person, 200 at once', who, '/assessment/v1/concepts')));
  const slowed = all.filter((r) => r.status === 429);
  const { status } = await m.call('someone else, just after', other, '/assessment/v1/concepts');
  results.tooManyRequests = { sent: 200, answered: all.filter((r) => r.status === 200).length, askedToWait: slowed.length, allToldHowLong: slowed.every((r) => Number(r.retryAfter) > 0), someoneElse: status };
}

/** What must hold whatever the speed. A broken one fails the run. */
function problems() {
  const bad = [];
  const must = (ok, text) => { if (!ok) bad.push(text); };
  for (const r of [...results.learners, ...results.database]) must(r.errors === 0, `${r.errors} errors with ${r.learnersAtOnce} learners at once and ${r.database?.connections ?? r.connections} connections`);
  must(results.contentQueries.errors === 0, 'errors in content queries');
  for (const r of results.ai.runs) { must(r.notRead === 0, `answers not read when the model is ${r.model}`); must(r.mostCallsAtOnce <= 4, `${r.mostCallsAtOnce} calls to the model at once`); }
  const f = results.failures;
  const only = (label, ...allowed) => must(Object.keys(f[label].statuses).every((s) => allowed.includes(s)), `${label}: ${JSON.stringify(f[label].statuses)}`);
  only('Content Engine away, seen before', '200'); only('Assessment Engine away, seen before', '200'); only('Assessment Engine away, never seen', '503');
  only('Teaching Engine away: checks go on', '200', '201'); only('database away', '500', '503'); only('database back', '200');
  const t = results.tooManyRequests;
  must(t.answered === 120 && t.askedToWait === 80 && t.allToldHowLong && t.someoneElse === 200, `too many requests: ${JSON.stringify(t)}`);
  return bad;
}

(async () => {
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  await new Promise((r) => { modelServer.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
  Object.assign(process.env, {
    ENGINES_SELF_URL: base, ENGINE_SERVICE_TOKEN: TOKEN, ENGINE_EVENTS_URL: `${base}/engines/v1/events`,
    CONTENT_ENGINE_URL: `${base}/engines/v1/route/content`, ASSESSMENT_ENGINE_URL: `${base}/engines/v1/route/assessment`,
  });
  let bad = ['the run did not finish'];
  try {
    await build();
    for (const e of ENGINES) apps[e] = require(`../../${e}-service/index`);
    for (const step of [learnersAtOnce, contentQueries, fullDatabase, aiModel, somethingIsAway, tooManyRequests]) { const t = performance.now(); await step(); say(`${step.name}: ${((performance.now() - t) / 1000).toFixed(1)} s`); }
    bad = problems();
    print(JSON.stringify({ computer: `${os.cpus().length} x ${os.cpus()[0].model.trim()}, Node ${process.versions.node}, Postgres on the same computer`, ranOn: new Date().toISOString().slice(0, 10), problems: bad, ...results }, null, 2));
  } catch (err) { say(err.stack); } finally {
    db.down = false;
    if (pool) await pool.end().catch(() => {});
    if (name) await admin.query(`drop database if exists ${name} with (force)`).catch((e) => say(e.message));
    if (admin) await admin.end();
  }
  for (const b of bad) say(`PROBLEM: ${b}`);
  process.exit(bad.length ? 1 : 0);
})();
