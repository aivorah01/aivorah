// All three engines and the gateway together, over HTTP, on a real Postgres
// (PGlite) with every migration: one learner's whole journey, replacement,
// events, outages and who may do what.
const http = require('http');
const path = require('path');

const mockDb = { client: null };
const mockFactory = () => ({ from: (...a) => mockDb.client.from(...a), rpc: (...a) => mockDb.client.rpc(...a) });
const mockAuth = () => ({ auth: () => ({ verifyIdToken: async (t) => { if (t === 'bad') throw new Error('expired'); return { email: t }; } }) });
jest.mock('../../services/supabase', () => mockFactory());
jest.mock('../../../content-service/services/supabase', () => mockFactory());
jest.mock('../../../assessment-service/services/supabase', () => mockFactory());
jest.mock('../../../teaching-service/services/supabase', () => mockFactory());
jest.mock('../../services/firebaseAdmin', () => mockAuth());
jest.mock('../../../content-service/services/firebaseAdmin', () => mockAuth());
jest.mock('../../../assessment-service/services/firebaseAdmin', () => mockAuth());
jest.mock('../../../teaching-service/services/firebaseAdmin', () => mockAuth());

const Ajv2020 = require('ajv/dist/2020');
const { createPgliteSupabase } = require('../helpers/pgliteSupabase');
const { items } = require('../../../assessment-service/data/item-bank');
const { lessons } = require('../../../content-service/data/lessons');
const catalogue = require('../../../assessment-service/services/catalogue');
const readers = require('../../../teaching-service/services/engines');
const registry = require('../../services/registry');
const gateway = require('../../services/gateway');

const apps = {
  engines: require('../../index'), content: require('../../../content-service/index'),
  assessment: require('../../../assessment-service/index'), teaching: require('../../../teaching-service/index'),
};
const docs = Object.fromEntries(Object.keys(apps).map((n) => [n, require(`../../../${n}-service/docs/openapi.json`)]));

jest.setTimeout(60000);
const MIGRATIONS = path.join(__dirname, '..', '..', '..', '..', 'database', 'supabase', 'migrations');
const id = (n) => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [SCHOOL, OTHER, ASHA, BALA] = [id(901), id(902), id(1), id(2)];
const [PV, ADD] = ['math.place-value.three-digit', 'math.addition.regrouping'];
const TOKEN = 'test-engine-token';
const q = async (sql, params) => (await mockDb.client.db.query(sql, params)).rows;

let base; let server;
const down = new Set(); // engines that do not answer
const swap = {}; // path -> stand-in engine
let n = 0;
const newKey = () => `key-${String(n += 1).padStart(8, '0')}`;
async function call(method, url, who, body, headers = {}) {
  const res = await fetch(`${base}${url}`, {
    method, headers: { 'content-type': 'application/json', ...(who === 'ENGINE' ? { 'x-engine-token': TOKEN } : who ? { authorization: `Bearer ${who}` } : {}), ...(method === 'POST' ? { 'idempotency-key': newKey() } : {}), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json().catch(() => null), headers: res.headers };
}
const get = (url, who, headers) => call('GET', url, who, undefined, headers);
const post = (url, who, body = {}, headers) => call('POST', url, who, body, headers);

const ajv = new Ajv2020({ strict: false });
for (const [name, d] of Object.entries(docs)) ajv.addSchema({ $id: name, components: JSON.parse(JSON.stringify(d.components).replace(/"#\/components/g, `"${name}#/components`)) });
const follows = (engine, name, body) => {
  ajv.validate({ $ref: `${engine}#/components/schemas/${name}` }, body);
  expect({ name, errors: ajv.errors }).toEqual({ name, errors: null });
};

beforeAll(async () => {
  for (const level of ['log', 'error', 'warn']) jest.spyOn(console, level).mockImplementation(() => {});
  mockDb.client = await createPgliteSupabase(MIGRATIONS);
  await mockDb.client.db.exec(`
    insert into schools (id, name) values ('${SCHOOL}', 'Alpha School'), ('${OTHER}', 'Beta School');
    insert into users (id, name, email, role, grade, section, school_id) values
      ('${ASHA}', 'Asha Rao', 'asha@alpha.test', 'student', 'Grade 4', 'A', '${SCHOOL}'),
      ('${BALA}', 'Bala Iyer', 'bala@beta.test', 'student', 'Grade 4', 'A', '${OTHER}'),
      ('${id(3)}', 'Older Kid', 'older@alpha.test', 'student', 'Grade 9', 'A', '${SCHOOL}'),
      ('${id(14)}', 'Head', 'head@alpha.test', 'school_admin', null, null, '${SCHOOL}'),
      ('${id(17)}', 'Head B', 'head@beta.test', 'school_admin', null, null, '${OTHER}'),
      ('${id(15)}', 'Mum', 'mum@x.test', 'parent', null, null, null),
      ('${id(16)}', 'Platform', 'admin@aivorah.ai', 'student', null, null, null);
    insert into parent_children (parent_email, child_id) values ('mum@x.test', '${ASHA}');`);
  server = http.createServer((req, res) => {
    const m = /^\/([a-z-]+)(.*)$/.exec(req.url);
    if (down.has(m[1])) return req.socket.destroy();
    req.url = m[2] || '/';
    const app = swap[m[1]] || apps[m[1]];
    return app ? app(req, res) : res.writeHead(404).end();
  });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
  Object.assign(process.env, {
    ENGINES_SELF_URL: base, ENGINE_SERVICE_TOKEN: TOKEN, ENGINE_EVENTS_URL: `${base}/engines/v1/events`,
    CONTENT_ENGINE_URL: `${base}/engines/v1/route/content`, ASSESSMENT_ENGINE_URL: `${base}/engines/v1/route/assessment`,
  });
});
afterAll(async () => { server.closeAllConnections(); await new Promise((r) => { server.close(r); }); jest.restoreAllMocks(); });
beforeEach(() => { down.clear(); for (const k of Object.keys(swap)) delete swap[k]; registry.forget(); registry.health.clear(); gateway.reset(); });

const bank = new Map(items.map((i) => [i.itemId, i]));
const right = (i) => ({ mcq: () => i.answer.optionId, division: () => `${i.answer.quotient} remainder ${i.answer.remainder}`, explain: () => 'The digit is in the tens place so it is worth ten times more.' }[i.type] || (() => i.answer.value))();
async function takeCheck(who, conceptId, wrong = () => null) {
  const s = await post('/assessment/v1/sessions', who, { conceptId });
  expect(s.status).toBe(201);
  for (const item of s.body.items) await post(`/assessment/v1/sessions/${s.body.id}/responses`, who, { itemId: item.itemId, answer: wrong(bank.get(item.itemId)) ?? right(bank.get(item.itemId)) });
  const done = await post(`/assessment/v1/sessions/${s.body.id}/complete`, who);
  expect(done.status).toBe(200);
  return done.body;
}
const settled = async (test) => { for (let i = 0; i < 60; i += 1) { const v = await test(); if (v) return v; await new Promise((r) => { setTimeout(r, 25); }); } throw new Error('nothing happened'); };
const stepOf = (p, conceptId) => p.body.concepts.find((c) => c.id === conceptId)?.next;

describe('before anything is approved', () => {
  test('a student sees no lessons; the admin sees all 25 to check', async () => {
    expect((await get('/teaching/v1/path', 'asha@alpha.test')).body.concepts).toEqual([]);
    const o = await get('/content/v1/admin/overview', 'admin@aivorah.ai');
    follows('content', 'Overview', o.body);
    expect(o.body.coverage).toEqual({ subConcepts: 11, objectives: 23, concepts: 5, withChapter: 0, microSkills: 15, microSkillsWithLesson: 0, lessons: 25, lessonsApproved: 0 });
  });
  test('only the platform admin can change content or engines', async () => {
    for (const who of ['asha@alpha.test', 'head@alpha.test', 'mum@x.test']) {
      for (const [url, body] of [['/content/v1/admin/lessons/review', {}], ['/content/v1/admin/lessons', {}], ['/content/v1/admin/releases', {}], ['/content/v1/admin/chapters', {}], ['/engines/v1/admin/engines', {}], ['/engines/v1/admin/events/retry', {}]]) expect((await post(url, who, body)).status).toBe(403);
      expect((await get('/content/v1/admin/overview', who)).status).toBe(403);
      expect((await get('/engines/v1/admin/engines', who)).status).toBe(403);
      expect((await get('/teaching/v1/admin/kpis', who)).status).toBe(403);
    }
    expect((await get('/content/v1/content')).status).toBe(401);
    expect((await get('/teaching/v1/path', 'bad')).status).toBe(401);
  });
  test('answers and possible mix-ups are for engines only', async () => {
    expect((await get('/content/v1/lessons/addition-idea', 'asha@alpha.test')).status).toBe(403);
    expect((await get('/content/v1/lessons/addition-idea', 'admin@aivorah.ai')).status).toBe(403);
    expect((await get('/assessment/v1/learner-model', 'asha@alpha.test')).status).toBe(403);
    expect((await get('/assessment/v1/learner-model', 'ENGINE')).status).toBe(401); // an engine still needs the learner's sign-in
    expect((await post('/teaching/v1/events', 'asha@alpha.test', {})).status).toBe(403);
    expect((await post('/engines/v1/events', 'admin@aivorah.ai', {})).status).toBe(403);
  });
  test('approval, both kinds', async () => {
    const r = await post('/content/v1/admin/lessons/review', 'admin@aivorah.ai', { lessons: lessons.map((l) => ({ id: l.id, version: 1 })), status: 'approved' });
    expect(r.body).toEqual({ changed: 25 });
    await post('/assessment/v1/admin/items/review', 'admin@aivorah.ai', { items: items.map((i) => ({ itemId: i.itemId, version: 1 })), status: 'approved' });
    expect((await get('/content/v1/lessons?conceptId=' + ADD, 'asha@alpha.test')).body.lessons).toHaveLength(5);
    readers.forget();
  });
});

describe('one learner, from first check to the next skill', () => {
  let lesson;
  test('the first step is a check on the earliest skill, and later skills wait', async () => {
    const p = await get('/teaching/v1/path', 'asha@alpha.test');
    follows('teaching', 'Path', p.body);
    expect(p.body).toMatchObject({ nextId: PV, live: true });
    expect(stepOf(p, PV)).toMatchObject({ action: 'check', reason: 'first_check' });
    expect(stepOf(p, ADD)).toMatchObject({ action: 'prerequisite', prerequisiteId: PV });
    expect((await post('/teaching/v1/sessions', 'asha@alpha.test', { conceptId: ADD })).body).toMatchObject({ code: 'lesson_not_next', next: { action: 'prerequisite' } });
  });
  test('mistakes in the check choose the lesson, with the reason kept', async () => {
    const face = (i) => Object.entries(i.misconceptions).find(([, m]) => m === 'mis.place_value.face_value')?.[0];
    const result = await takeCheck('asha@alpha.test', PV, face);
    expect(result.marks.correct).toBeLessThan(result.marks.total);
    const p = await get('/teaching/v1/path', 'asha@alpha.test');
    expect(stepOf(p, PV)).toMatchObject({ action: 'learn', reason: 'mix_up', lesson: { id: 'place-value-blocks' } });
    expect(JSON.stringify(p.body)).not.toContain('mis.'); // the learner is never given the label

    const key = newKey();
    const [a, b] = await Promise.all([0, 1].map(() => post('/teaching/v1/sessions', 'asha@alpha.test', { conceptId: PV }, { 'idempotency-key': key })));
    expect([a.status, b.status, a.body.id]).toEqual([201, 201, b.body.id]);
    follows('teaching', 'Session', a.body);
    lesson = a.body;
    const [row] = await q('select trace, pre_score from teaching_sessions');
    expect(row.trace).toMatchObject({ policy: 'teaching-policy-1.0.0', reason: 'mix_up', mixUp: { id: 'mis.place_value.face_value' }, evidence: { live: true, state: 'insufficient_evidence' } });
    expect(Number(row.pre_score)).toBeCloseTo(result.marks.correct / result.marks.total, 2);
  });
  test('answers stay on the server until a question is finished', () => {
    const practice = lesson.steps.filter((s) => s.type === 'practice');
    for (const p of practice) { expect(p).not.toHaveProperty('answer'); expect(p).not.toHaveProperty('solution'); expect(p.hints).toEqual([]); }
  });
  test('hints, a wrong try, a typo and a repeated send', async () => {
    const at = `/teaching/v1/sessions/${lesson.id}`;
    const say = (practiceId, answer, headers) => post(`${at}/answers`, 'asha@alpha.test', { practiceId, answer }, headers);
    expect((await say('p1', 'two')).body).toMatchObject({ verdict: 'invalid', practice: { wrong: 0 } });
    const h = await post(`${at}/hints`, 'asha@alpha.test', { practiceId: 'p1' });
    follows('teaching', 'Practice', h.body);
    expect(h.body.hints).toHaveLength(1);
    const k = { 'idempotency-key': newKey() };
    const wrong = await say('p1', '265', k);
    follows('teaching', 'Answer', wrong.body);
    expect(wrong.body).toMatchObject({ verdict: 'incorrect', practice: { wrong: 1, outcome: null } });
    expect(wrong.body.practice.hints).toHaveLength(2);
    expect((await say('p1', '265', k)).body).toMatchObject({ verdict: 'incorrect', replayed: true, practice: { wrong: 1 } });
    expect((await post(`${at}/complete`, 'asha@alpha.test')).body.code).toBe('questions_left');
    expect((await say('p1', '256')).body).toMatchObject({ verdict: 'correct', practice: { outcome: 'with_help', solution: expect.any(String) } });
    expect((await say('p1', '256')).body.code).toBe('already_answered');
    expect((await say('p2', '407')).body.practice.outcome).toBe('alone');
    expect((await get(at, 'asha@alpha.test')).body.steps.filter((s) => s.outcome)).toHaveLength(2);
    expect((await q('select count(*)::int as n from teaching_attempts'))[0].n).toBe(3);
  });
  test('after the lesson comes a check without help, never a claim of mastery', async () => {
    const done = await post(`/teaching/v1/sessions/${lesson.id}/complete`, 'asha@alpha.test');
    follows('teaching', 'Finished', done.body);
    expect(done.body).toMatchObject({ practice: { total: 2, alone: 1, withHelp: 1, shown: 0 }, next: { action: 'check', reason: 'check_after_lesson' } });
    const p = await get('/teaching/v1/path', 'asha@alpha.test');
    expect(p.body.concepts.find((c) => c.id === PV)).toMatchObject({ state: 'insufficient_evidence', lessonsDone: 1 }); // practice changed nothing
  });
  test('the check after it is joined to the lesson through an event, once', async () => {
    const result = await takeCheck('asha@alpha.test', PV);
    const [row] = await settled(async () => { const r = await q('select post_check_id, post_score, post_state from teaching_sessions where post_check_id is not null'); return r.length && r; });
    expect(row).toMatchObject({ post_check_id: result.sessionId, post_state: result.mastery.state });
    await settled(async () => (await q('select 1 from engine_events where delivered')).length >= 2);
    const [{ payload }] = await q('select payload from engine_events where event_id like $1', [`%${result.sessionId}`]);
    expect(JSON.stringify(payload)).not.toMatch(/Asha|alpha\.test/);
    expect((await post('/engines/v1/events', 'ENGINE', payload)).body).toMatchObject({ duplicate: true, delivered: true });
    expect((await post('/teaching/v1/events', 'ENGINE', payload)).body).toEqual({ duplicate: true });
    const k = (await get('/teaching/v1/admin/kpis', 'admin@aivorah.ai')).body.kpis;
    expect(k).toMatchObject({ lessons: { started: 1, completed: 1 }, practice: { total: 2, alone: 1, withHelp: 1 }, gain: { compared: 1, better: 1 }, mixUps: { compared: 1, better: 1 }, reasons: { mix_up: 1 } });
  });
  test('once the first skill is secure, the next one opens', async () => {
    // A teacher scores the written answers; nobody else can give that evidence.
    await q(`insert into assessment_evaluations (response_id, kind, evaluation) select id, 'teacher', '{"score":1}'::jsonb from assessment_responses where verdict = 'written' and learner_id = $1`, [ASHA]);
    for (let i = 0; i < 3; i += 1) {
      const p = await get('/teaching/v1/path', 'asha@alpha.test');
      if (p.body.nextId === ADD) break;
      if (stepOf(p, PV).action === 'learn') await q(`insert into teaching_sessions (tenant_key, learner_id, concept_id, lesson_id, lesson_version, kind, status, trace, idempotency_key, completed_at) values ($1, $2, $3, 'place-value-worked', 1, 'worked', 'completed', '{"reason":"accuracy"}', $4, now())`, [`school:${SCHOOL}`, ASHA, PV, newKey()]);
      await takeCheck('asha@alpha.test', PV);
      await q(`insert into assessment_evaluations (response_id, kind, evaluation) select id, 'teacher', '{"score":1}'::jsonb from assessment_responses where verdict = 'written' and learner_id = $1`, [ASHA]);
    }
    const p = await get('/teaching/v1/path', 'asha@alpha.test');
    expect(p.body.nextId).toBe(ADD);
    expect(['memory_check_later', 'teacher_reading']).toContain(stepOf(p, PV).reason);
  });
});

describe('who sees what', () => {
  test('another school, another student and strangers see nothing', async () => {
    const [{ id: sid }] = await q('select id from teaching_sessions limit 1');
    expect((await get(`/teaching/v1/sessions/${sid}`, 'bala@beta.test')).status).toBe(404);
    expect((await get('/teaching/v1/path', 'bala@beta.test')).body.concepts[0]).toMatchObject({ lessonsDone: 0, state: 'not_started' });
    expect((await get(`/teaching/v1/learners/${ASHA}`, 'head@beta.test')).status).toBe(404);
    expect((await get(`/teaching/v1/learners/${BALA}`, 'mum@x.test')).status).toBe(404);
    expect((await get(`/teaching/v1/learners/${ASHA}`, 'bala@beta.test')).status).toBe(403);
    expect((await get('/teaching/v1/learners/x', 'mum@x.test')).status).toBe(404);
  });
  test('her parent and her school see her lessons, before and after', async () => {
    for (const who of ['mum@x.test', 'head@alpha.test']) {
      const r = await get(`/teaching/v1/learners/${ASHA}`, who);
      follows('teaching', 'History', r.body);
      expect(r.body.lessons.at(-1)).toMatchObject({ concept: 'Place value', reason: 'mix_up', practice: { total: 2, alone: 1 }, after: expect.any(Number) });
    }
  });
  test('a class the skill map does not cover gets an empty path', async () => expect((await get('/teaching/v1/path', 'older@alpha.test')).body.concepts).toEqual([]));
  test('the browser roles cannot touch the new tables', async () => {
    const r = await q(`select count(*)::int as n from information_schema.role_table_grants where grantee in ('anon', 'authenticated') and (table_name like 'content\\_%' or table_name like 'teaching\\_%' or table_name like 'engine\\_%')`);
    expect(r[0].n).toBe(0);
    expect((await q(`select count(*)::int as n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity and (relname like 'content\\_%' or relname like 'teaching\\_%' or relname like 'engine\\_%')`))[0].n).toBe(0);
  });
});

describe('content changes', () => {
  const admin = 'admin@aivorah.ai';
  test('a corrected lesson is a new version, and approving it retires the old one', async () => {
    const { id: lid, conceptId, microSkillId, kind, title, goal, steps, provenance } = lessons[0];
    const bad = await post('/content/v1/admin/lessons', admin, { id: lid, conceptId, microSkillId, kind, title, goal, steps: [], provenance });
    expect(bad.body).toMatchObject({ code: 'lesson_not_valid', problems: expect.anything() });
    expect((await post('/content/v1/admin/lessons', admin, { id: lid, conceptId, microSkillId, kind, title: 'Better title', goal, steps, provenance })).body).toEqual({ id: lid, version: 2, reviewStatus: 'in_review' });
    expect((await get(`/content/v1/lessons/${lid}`, 'ENGINE')).body.version).toBe(1);
    await post('/content/v1/admin/lessons/review', admin, { lessons: [{ id: lid, version: 2 }], status: 'approved' });
    expect((await get(`/content/v1/lessons/${lid}`, 'ENGINE')).body).toMatchObject({ version: 2, title: 'Better title' });
    const old = (await get(`/content/v1/lessons/${lid}?version=1`, 'ENGINE')).body; // someone may still be in it
    follows('content', 'Lesson', old);
    expect(old.reviewStatus).toBe('retired');
  });
  test('a new skill map reaches the Assessment Engine; a broken one is refused', async () => {
    const now = (await get('/content/v1/content', 'ENGINE')).body;
    follows('content', 'Content', now);
    const send = (concepts) => post('/content/v1/admin/releases', admin, { provenance: 'Test', concepts });
    expect((await send(now.concepts.filter((c) => c.id !== 'math.fractions.equal-parts'))).body.problems.join()).toMatch(/cannot be removed/);
    expect(now.version).toBe('1.1.0');
    expect(now.concepts.every((c) => c.subConcepts.length && c.microSkills.every((m) => m.objectives.length))).toBe(true);
    expect((await get('/content/v1/admin/overview', admin)).body.coverage).toMatchObject({ microSkills: 15, subConcepts: 11, objectives: 23 });
    const without = now.concepts.map(({ subConcepts, microSkills, ...c }) => ({ ...c, microSkills: microSkills.map(({ objectives, ...m }) => m) }));
    expect((await send(without)).body.problems.join()).toMatch(/lose its sub-concepts.*lose its learning objectives/);
    expect((await send(now.concepts.map((c) => (c.id === PV ? { ...c, prerequisites: [ADD] } : c)))).body.problems).toContain('prerequisites form a loop');
    expect((await send(now.concepts.map((c) => (c.id === ADD ? { ...c, title: 'Adding with carrying' } : c)))).body).toEqual({ version: '1.1.1' });
    expect(await catalogue.refreshContent()).toBe(true);
    expect(catalogue.content.version).toBe('1.1.1');
    expect(catalogue.conceptById.get(ADD).title).toBe('Adding with carrying');
    down.add('content');
    expect(await catalogue.refreshContent()).toBe(false);
    expect(catalogue.content.version).toBe('1.1.1'); // the last good one stays
  });
  test('chapters: many skills each, a named source, and a check before they count', async () => {
    const chapter = { board: 'CBSE', grade: 4, subject: 'Mathematics', title: 'Test chapter', source: 'Typed in by a test', sourceType: 'proposed', conceptIds: [PV, ADD] };
    expect((await post('/content/v1/admin/chapters', admin, { ...chapter, source: '' })).status).toBe(400);
    expect((await post('/content/v1/admin/chapters', admin, { ...chapter, conceptIds: ['no.such'] })).status).toBe(400);
    const made = await post('/content/v1/admin/chapters', admin, chapter);
    expect(made.status).toBe(201);
    expect((await post('/content/v1/admin/chapters', admin, { ...chapter, title: 'TEST chapter' })).body.code).toBe('chapter_exists');
    expect((await get('/content/v1/chapters', 'asha@alpha.test')).body.chapters).toEqual([]);
    await post(`/content/v1/admin/chapters/${made.body.id}/review`, admin, { status: 'approved' });
    const c = (await get(`/content/v1/concepts/${ADD}`, 'asha@alpha.test')).body;
    follows('content', 'ConceptDetail', c);
    expect(c).toMatchObject({ chapters: [{ title: 'Test chapter', sourceType: 'proposed' }], unlocks: ['math.multiplication.equal-groups'] });
    expect((await get('/content/v1/admin/overview', admin)).body.coverage.withChapter).toBe(2);
  });
});

describe('the registry', () => {
  const admin = 'admin@aivorah.ai';
  const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  const standIn = (manifest, answers = {}) => (req, res) => {
    const url = req.url.split('?')[0];
    if (url === '/version') return json(res, 200, manifest);
    if (url === '/ready') return json(res, 200, { status: 'ready' });
    return answers[url] ? json(res, 200, answers[url]) : json(res, 404, { error: 'no', code: 'not_found' });
  };
  const add = (baseUrl, engineId = 'content') => post('/engines/v1/admin/engines', admin, { engineId, baseUrl });

  test('it lists the three engines with their health now', async () => {
    const r = await get('/engines/v1/admin/engines', admin);
    expect(r.body.engines).toHaveLength(3);
    for (const e of r.body.engines) { follows('engines', 'Engine', e); expect(e).toMatchObject({ status: 'active', health: { healthy: true } }); }
    for (const e of r.body.engines) expect(await get(`/${e.engineId}/version`)).toMatchObject({ body: { engine: e.engineId, version: e.version, contract: e.contract, accepts: e.accepts } }); // the migration matches the code
  });
  test('old health is not believed: it is asked again', async () => {
    await get('/engines/v1/admin/engines', admin);
    down.add('teaching');
    const teaching = async () => (await get('/engines/v1/admin/engines', admin)).body.engines.find((e) => e.engineId === 'teaching').health.healthy;
    expect(await teaching()).toBe(true); // under a minute old
    for (const h of registry.health.values()) h.at -= 61_000;
    expect(await teaching()).toBe(false);
  });
  test('SEC-005: an engine with the wrong contract cannot be added or switched on', async () => {
    swap['content-b'] = standIn({ engine: 'content', version: '2.0.0', contract: 'content.v2' });
    expect((await add('self:/content-b')).body).toMatchObject({ code: 'engine_not_compatible' });
    swap['content-b'] = standIn({ engine: 'content', version: '1.5.0', contract: 'content.v1' });
    const ok = await add('self:/content-b');
    expect(ok.body.status).toBe('registered');
    swap['content-b'] = standIn({ engine: 'content', version: '2.0.0', contract: 'content.v2' }); // changed after it was added
    expect(await post(`/engines/v1/admin/engines/${ok.body.id}/activate`, admin)).toMatchObject({ status: 409, body: { code: 'engine_not_compatible' } });
    expect((await get('/engines/v1/route/content/v1/content', 'ENGINE')).body.concepts).toHaveLength(5); // the old one still works
  });
  test('an engine must be the right kind, and at an allowed address', async () => {
    swap['content-c'] = standIn({ engine: 'assessment', version: '1.0.0', contract: 'assessment.v1' });
    expect((await add('self:/content-c')).body.code).toBe('engine_not_compatible');
    swap['teaching-b'] = standIn({ engine: 'teaching', version: '1.0.0', contract: 'teaching.v1', accepts: [] });
    expect((await add('self:/teaching-b', 'teaching')).body.problems).toEqual(['it does not accept assessment.completed.v1']);
    for (const url of ['http://169.254.169.254/latest', 'https://evil.test', 'http://127.0.0.1:1', 'file:///etc/passwd', 'self:/../x', '', null]) expect((await add(url)).body.code).toBe('address_not_allowed');
    expect((await add('self:/content', 'payments')).body.code).toBe('unknown_engine');
    expect((await add('self:/content')).body.code).toBe('already_registered');
    expect((await add('self:/nobody')).status).toBe(409);
  });
  test('API-004: a compatible engine takes over, no caller changes, and the old one can come back', async () => {
    const map = { ...(await get('/content/v1/content', 'ENGINE')).body, version: '1.9.0' };
    swap['content-b'] = standIn({ engine: 'content', version: '1.5.0', contract: 'content.v1' }, { '/v1/content': map, '/v1/lessons': { lessons: [] } });
    const [{ id: next }] = await q(`select id from engine_registry where base_url = 'self:/content-b'`);
    const [{ id: old }] = await q(`select id from engine_registry where base_url = 'self:/content'`);
    expect((await post(`/engines/v1/admin/engines/${next}/activate`, admin)).status).toBe(200);
    readers.forget();
    expect((await get('/teaching/v1/path', 'bala@beta.test')).body).toMatchObject({ contentVersion: '1.9.0', concepts: [] });
    expect((await post(`/engines/v1/admin/engines/${old}/activate`, admin)).status).toBe(200);
    readers.forget();
    expect((await get('/teaching/v1/path', 'bala@beta.test')).body.contentVersion).toBe('1.1.1');
    expect((await q(`select count(*)::int as n from engine_audit where action = 'engine_activated'`))[0].n).toBe(2);
  });
  test('an engine that is off answers with a clear error, and can be turned on again', async () => {
    const [{ id: eid }] = await q(`select id from engine_registry where engine_id = 'assessment'`);
    await post(`/engines/v1/admin/engines/${eid}/disable`, admin);
    expect(await get('/engines/v1/route/assessment/v1/concepts', 'bala@beta.test')).toMatchObject({ status: 503, body: { code: 'engine_off' } });
    await post(`/engines/v1/admin/engines/${eid}/activate`, admin);
    expect((await get('/engines/v1/route/assessment/v1/concepts', 'bala@beta.test')).status).toBe(200);
  });
  test('the gateway passes sign-in, errors and ids through, and refuses odd addresses', async () => {
    const r = await get('/engines/v1/route/assessment/v1/concepts', null, { 'x-correlation-id': 'corr-12345678' });
    expect([r.status, r.body.code, r.body.correlationId, r.headers.get('x-correlation-id')]).toEqual([401, 'sign_in_required', 'corr-12345678', 'corr-12345678']);
    expect((await get('/engines/v1/route/payments/v1/x', 'bala@beta.test')).status).toBe(404);
    expect((await get('/engines/v1/route/content/v1/a%2f..%2fadmin/overview', 'bala@beta.test')).status).toBe(400);
  });
  test('an engine that keeps failing is left alone for a moment, then tried again', async () => {
    let calls = 0;
    swap.content = (req) => { calls += 1; req.socket.destroy(); };
    expect((await get('/engines/v1/route/content/v1/content', 'ENGINE')).body.code).toBe('engine_unavailable');
    expect(calls).toBe(3);
    expect((await get('/engines/v1/route/content/v1/content', 'ENGINE')).status).toBe(503);
    expect(calls).toBe(3); // not called while it rests
    for (const t of gateway.trouble.values()) t.until = 0;
    delete swap.content;
    expect((await get('/engines/v1/route/content/v1/content', 'ENGINE')).status).toBe(200);
  });
  test('an event that could not be delivered waits, and is delivered later', async () => {
    down.add('teaching');
    const event = { eventId: 'assessment.completed.v1:later', type: 'assessment.completed.v1', occurredAt: new Date().toISOString(), tenantKey: `school:${OTHER}`, learnerId: BALA, conceptId: PV, data: { sessionId: 'later', purpose: 'check', correct: 1, total: 2, state: 'developing' } };
    expect((await post('/engines/v1/events', 'ENGINE', event)).body).toMatchObject({ duplicate: false, delivered: false });
    down.clear(); gateway.reset();
    expect((await get('/engines/v1/admin/engines', admin)).body.events.waiting).toHaveLength(1);
    expect((await post('/engines/v1/admin/events/retry', admin)).body).toEqual({ tried: 1, delivered: 1 });
    expect((await post('/engines/v1/events', 'ENGINE', { ...event, type: 'other' })).status).toBe(400);
  });
  test('delivered events are forgotten after a month; waiting ones stay', async () => {
    await q(`insert into engine_events (event_id, type, payload, delivered, received_at) values ('old-delivered', 't', '{}', true, now() - interval '31 days'), ('old-waiting', 't', '{}', false, now() - interval '31 days')`);
    expect((await mockDb.client.rpc('engine_purge_events', { p_days: 30 })).data).toBe(1);
    expect(await q(`select event_id from engine_events where event_id like 'old-%'`)).toEqual([{ event_id: 'old-waiting' }]);
  });
});
