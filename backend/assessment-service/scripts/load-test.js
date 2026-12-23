// Measures the engine under many learners at once, on this computer, with an
// in-memory Postgres. No live system is touched. The numbers compare one build
// with the next; they do not predict Cloud Run + Supabase, where each database
// call also crosses the network.
//   npm run load -- 40        40 learners at the same time (default 20)
const path = require('path');
const http = require('http');
const Module = require('module');
const { createPgliteSupabase } = require('../tests/helpers/pgliteSupabase');

const LEARNERS = Number(process.argv[2]) || 20;
const holder = {};
const stub = (file, exports) => { const m = new Module(file); m.exports = exports; m.loaded = true; require.cache[require.resolve(file)] = m; };
stub(path.join(__dirname, '../services/supabase.js'), { from: (...a) => holder.db.from(...a), rpc: (...a) => holder.db.rpc(...a) });
stub(path.join(__dirname, '../services/firebaseAdmin.js'), { auth: () => ({ verifyIdToken: async (t) => ({ email: t }) }) });

const times = {};
const percentile = (list, p) => [...list].sort((a, b) => a - b)[Math.max(0, Math.ceil(list.length * p) - 1)];

(async () => {
  holder.db = await createPgliteSupabase(path.join(__dirname, '../../../database/supabase/migrations'));
  const sql = (s) => holder.db.db.exec(s);
  await sql(`update assessment_items set review_status = 'approved';
    insert into users (name, email, role, grade) select 'L', 'l' || g || '@load.test', 'student', 'Grade 3' from generate_series(1, ${LEARNERS}) g;`);
  const app = require('../index');
  const { items } = require('../data/item-bank');
  const bank = new Map(items.map((i) => [i.itemId, i]));
  const { evaluate } = require('../domain/evaluators');
  const log = console.log;
  console.log = () => {};
  const server = http.createServer(app).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/v1`;

  let errors = 0; let n = 0;
  async function call(name, who, url, body) {
    const t = performance.now();
    const res = await fetch(base + url, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${who}`, 'Content-Type': 'application/json', 'Idempotency-Key': `load-${String(n += 1).padStart(8, '0')}` }, body: body && JSON.stringify(body) });
    const data = await res.json();
    (times[name] ||= []).push(performance.now() - t);
    if (!res.ok) errors += 1;
    return data;
  }
  const answer = (i) => (i.type === 'mcq' ? i.answer.optionId : i.type === 'division' ? `${i.answer.quotient} remainder ${i.answer.remainder}` : i.type === 'explain' ? 'There are 10 ones so I carry one ten.' : i.answer.value);

  const started = performance.now();
  await Promise.all(Array.from({ length: LEARNERS }, async (_, k) => {
    const who = `l${k + 1}@load.test`;
    await call('list skills', who, '/concepts');
    const s = await call('start check', who, '/sessions', { conceptId: 'math.addition.regrouping' });
    for (const i of s.items) await call(i.type === 'explain' ? 'written answer (rules reader)' : 'marked answer', who, `/sessions/${s.id}/responses`, { itemId: i.itemId, answer: answer(bank.get(i.itemId)) });
    await call('finish check', who, `/sessions/${s.id}/complete`, {});
  }));
  const seconds = (performance.now() - started) / 1000;
  const t = performance.now();
  for (let k = 0; k < 100000; k += 1) evaluate(items[0], '45');
  const markUs = ((performance.now() - t) * 1000) / 100000;
  server.close();
  console.log = log;
  const requests = Object.values(times).reduce((a, b) => a + b.length, 0);
  log(JSON.stringify({ learnersAtOnce: LEARNERS, requests, errors, requestsPerSecond: Math.round(requests / seconds), markingAloneMicroseconds: Math.round(markUs * 100) / 100,
    milliseconds: Object.fromEntries(Object.entries(times).map(([k, v]) => [k, { count: v.length, p50: Math.round(percentile(v, 0.5)), p95: Math.round(percentile(v, 0.95)), p99: Math.round(percentile(v, 0.99)) }])) }, null, 2));
  process.exit(errors ? 1 : 0);
})();
