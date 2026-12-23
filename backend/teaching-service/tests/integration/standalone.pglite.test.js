// The Teaching Engine alone, with small stand-ins for the other two engines:
// it must work with any engine that keeps the contract, and stay honest when
// one of them is away.
const http = require('http');
const path = require('path');

const mockDb = { client: null };
jest.mock('../../services/supabase', () => ({ from: (...a) => mockDb.client.from(...a), rpc: (...a) => mockDb.client.rpc(...a) }));
jest.mock('../../services/firebaseAdmin', () => ({ auth: () => ({ verifyIdToken: async (t) => ({ email: t }) }) }));

const request = require('supertest');
const { createPgliteSupabase } = require('../helpers/pgliteSupabase');
const app = require('../../index');
const engines = require('../../services/engines');

jest.setTimeout(60000);
const MIGRATIONS = path.join(__dirname, '..', '..', '..', '..', 'database', 'supabase', 'migrations');
const KID = '30000000-0000-4000-8000-000000000001';
const SKILL = 'demo.skill';
const LESSON = { id: 'demo-worked', version: 3, conceptId: SKILL, microSkillId: 'm', kind: 'worked', title: 'Demo', goal: 'Try it', provenance: 'test', reviewStatus: 'approved',
  steps: [{ type: 'say', text: 'Hello' }, { type: 'practice', id: 'p1', answerType: 'number', prompt: '1 + 1 = ?', answer: '2', hints: [], solution: 'It is 2.' }] };

// ---- stand-ins
const state = { content: 'up', assessment: 'up', report: null, seen: [] };
const { steps, provenance, reviewStatus, ...info } = LESSON;
const answers = {
  content: {
    '/v1/content': () => ({ contract: 'content.v1', version: '9.0.0', provenance: 't', reviewStatus: 'approved', concepts: [{ id: SKILL, slug: 'demo', subject: 'Mathematics', grades: [7], title: 'Demo skill', description: 'd', prerequisites: [], microSkills: [{ id: 'm', title: 'M' }] }] }),
    '/v1/lessons': () => ({ lessons: [info] }), '/v1/lessons/demo-worked': () => LESSON,
  },
  assessment: { '/v1/learner-model': () => ({ contract: 'assessment.v1', masteryConfig: 'mock-1', concepts: [state.report] }) },
};
const report = (over = {}) => ({
  id: SKILL, next: { code: 'next_check' }, hypotheses: [], timeline: [{ sessionId: 'c1', completedAt: '2026-01-01T00:00:00Z', correct: 3, total: 8, written: 0 }],
  mastery: { state: 'developing', below: ['accuracy'], flags: [], missing: [], counts: { items: 12, sessions: 2 }, configVersion: 'mock-1' }, ...over,
});
const servers = [];
const standIn = async (name) => {
  const s = http.createServer((req, res) => {
    state.seen.push({ name, url: req.url, authorization: req.headers.authorization, correlation: req.headers['x-correlation-id'] });
    if (state[name] === 'down') return req.socket.destroy();
    const answer = answers[name][req.url.split('?')[0]];
    const body = state[name] === 'v2' ? { ...answer(), contract: `${name}.v2` } : answer?.();
    res.writeHead(body ? 200 : 404, { 'content-type': 'application/json' });
    return res.end(JSON.stringify(body || { error: 'no', code: 'not_found' }));
  });
  await new Promise((r) => { s.listen(0, '127.0.0.1', r); });
  servers.push(s);
  return `http://127.0.0.1:${s.address().port}`;
};

let n = 0;
const get = (url) => request(app).get(url).set('Authorization', 'Bearer kid@x.test').set('x-correlation-id', 'corr-standalone');
const post = (url, body = {}) => request(app).post(url).set('Authorization', 'Bearer kid@x.test').set('Idempotency-Key', `key-${String(n += 1).padStart(8, '0')}`).send(body);

beforeAll(async () => {
  for (const level of ['log', 'error', 'warn']) jest.spyOn(console, level).mockImplementation(() => {});
  mockDb.client = await createPgliteSupabase(MIGRATIONS);
  await mockDb.client.db.exec(`insert into users (id, name, email, role, grade) values ('${KID}', 'Kid', 'kid@x.test', 'student', 'Grade 7');`);
  process.env.CONTENT_ENGINE_URL = await standIn('content');
  process.env.ASSESSMENT_ENGINE_URL = await standIn('assessment');
});
afterAll(async () => { for (const s of servers) { s.closeAllConnections(); await new Promise((r) => { s.close(r); }); } jest.restoreAllMocks(); });
beforeEach(async () => {
  Object.assign(state, { content: 'up', assessment: 'up', report: report(), seen: [] });
  engines.forget();
  await mockDb.client.db.exec('delete from teaching_sessions');
});

test('API-003: works with any engine that keeps the contract, for any class and skill', async () => {
  const p = await get('/v1/path');
  expect(p.body).toMatchObject({ nextId: SKILL, contentVersion: '9.0.0', concepts: [{ state: 'developing', next: { action: 'learn', reason: 'accuracy', lesson: { id: 'demo-worked' } } }] });
  expect(state.seen.find((s) => s.name === 'assessment')).toMatchObject({ authorization: 'Bearer kid@x.test', correlation: 'corr-standalone' });
  const s = await post('/v1/sessions', { conceptId: SKILL });
  await post(`/v1/sessions/${s.body.id}/answers`, { practiceId: 'p1', answer: '2' });
  expect((await post(`/v1/sessions/${s.body.id}/complete`)).body).toMatchObject({ practice: { alone: 1 }, next: { action: 'check' } });
});

describe('ADAPT-004: the Assessment Engine is away', () => {
  test('nothing known yet: a clear error, no invented mastery', async () => {
    state.assessment = 'down';
    const p = await get('/v1/path');
    expect(p.status).toBe(503);
    expect(p.body).toMatchObject({ code: 'assessment_unavailable' });
    expect(p.body.concepts).toBeUndefined();
  });
  test('known a moment ago: that is used, and marked as not live', async () => {
    const live = (await get('/v1/path')).body;
    state.assessment = 'down';
    const p = await get('/v1/path');
    expect(p.body).toEqual({ ...live, live: false });
    const s = await post('/v1/sessions', { conceptId: SKILL });
    expect(s.status).toBe(201);
    expect((await mockDb.client.db.query('select trace from teaching_sessions')).rows[0].trace.evidence.live).toBe(false);
  });
  test('known too long ago: not used', async () => {
    await get('/v1/path');
    state.assessment = 'down';
    engines.age(16 * 60 * 1000);
    expect((await get('/v1/path')).body.code).toBe('assessment_unavailable');
  });
  test('a lesson already open can still be finished', async () => {
    const s = await post('/v1/sessions', { conceptId: SKILL });
    state.assessment = 'down';
    engines.age(16 * 60 * 1000);
    expect((await post(`/v1/sessions/${s.body.id}/answers`, { practiceId: 'p1', answer: '2' })).body.verdict).toBe('correct');
    expect((await post(`/v1/sessions/${s.body.id}/complete`)).body).toMatchObject({ practice: { total: 1 }, next: null });
  });
});

describe('ADAPT-005: the Content Engine is away', () => {
  test('nothing kept: a clear error and nothing saved', async () => {
    state.content = 'down';
    expect((await get('/v1/path')).body.code).toBe('content_unavailable');
    expect((await post('/v1/sessions', { conceptId: SKILL })).status).toBe(503);
    expect((await mockDb.client.db.query('select 1 from teaching_sessions')).rows).toHaveLength(0);
  });
  test('the last approved content is used for up to a day', async () => {
    const s = await post('/v1/sessions', { conceptId: SKILL });
    state.content = 'down';
    engines.age(2 * 60 * 1000);
    expect((await get('/v1/path')).body).toMatchObject({ live: false, contentVersion: '9.0.0' });
    expect((await get(`/v1/sessions/${s.body.id}`)).body.steps).toHaveLength(2);
    engines.age(25 * 60 * 60 * 1000);
    expect((await get('/v1/path')).body.code).toBe('content_unavailable');
  });
});

test.each(['content', 'assessment'])('a %s engine with another contract is not trusted', async (name) => {
  state[name] = 'v2';
  expect(await get('/v1/path')).toMatchObject({ status: 503, body: { code: `${name}_incompatible` } });
});
test('a check that is not possible to judge stays unknown', async () => {
  state.report = { ...report(), id: 'another.skill' };
  expect((await get('/v1/path')).body.concepts[0].state).toBeNull();
});
test('no lesson when something else comes first; no key, no start', async () => {
  state.report = report({ next: { code: 'done' }, mastery: { ...report().mastery, state: 'retained_mastery' } });
  expect((await post('/v1/sessions', { conceptId: SKILL })).body).toMatchObject({ code: 'lesson_not_next', next: { action: 'done' } });
  expect((await request(app).post('/v1/sessions').set('Authorization', 'Bearer kid@x.test').send({ conceptId: SKILL })).body.code).toBe('idempotency_key_required');
  expect((await post('/v1/sessions', { conceptId: 'x' })).status).toBe(404);
});
