// The whole engine over HTTP on a real Postgres (PGlite) with every database
// migration: a learner's journey, privacy between schools and roles, retries,
// failures and the admin side. Run with `npm run test:db`.
const path = require('path');

const MIGRATIONS = path.join(__dirname, '..', '..', '..', '..', 'database', 'supabase', 'migrations');
const mockDb = { client: null, down: false };
jest.mock('../../services/supabase', () => ({
  from: (...a) => {
    if (mockDb.down) throw new Error('connect ECONNREFUSED asha@alpha.test');
    return mockDb.client.from(...a);
  },
  rpc: (...a) => mockDb.client.rpc(...a),
}));
jest.mock('../../services/chapters', () => ({
  chaptersFor: async () => ({ complete: true, chapterOf: (t) => (t.curriculum === 'CBSE' && t.topic === 'Polynomials' ? { chapter: 'Polynomials and more', chapterNo: 2 } : null) }),
}));
jest.mock('../../services/firebaseAdmin', () => ({ auth: () => ({ verifyIdToken: async (t) => { if (t === 'bad') throw new Error('expired'); return { email: t }; } }) }));

const request = require('supertest');
const Ajv2020 = require('ajv/dist/2020');
const { createPgliteSupabase } = require('../helpers/pgliteSupabase');
const app = require('../../index');
const checks = require('../../services/checks');
const { items } = require('../../data/item-bank');
const openapi = require('../../docs/openapi.json');

jest.setTimeout(60000);

const id = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [SCHOOL, OTHER] = [id(901), id(902)];
const [ASHA, BALA, CHITRA, SOLO] = [id(1), id(2), id(3), id(4)];
const ADD = 'math.addition.regrouping';
const q = async (sql, params) => (await mockDb.client.db.query(sql, params)).rows;
let n = 0;
const newKey = () => `key-${String(n += 1).padStart(8, '0')}`;
const call = (method, url, who, body, key) => {
  let r = request(app)[method](url);
  if (who) r = r.set('Authorization', `Bearer ${who}`);
  if (key) r = r.set('Idempotency-Key', key);
  return body === undefined ? r : r.send(body);
};
const get = (url, who) => call('get', url, who);
const post = (url, who, body = {}, key = newKey()) => call('post', url, who, body, key);

const ajv = new Ajv2020({ strict: false });
ajv.addSchema({ $id: 'api', components: openapi.components });
const follows = (name, body) => {
  const ok = ajv.validate({ $ref: `api#/components/schemas/${name}` }, body);
  expect({ name, errors: ajv.errors }).toEqual({ name, errors: null });
  return ok;
};

const bank = new Map(items.map((i) => [i.itemId, i]));
const rightAnswer = (i) => ({ mcq: () => i.answer.optionId, division: () => `${i.answer.quotient} remainder ${i.answer.remainder}`, explain: () => '10 ones make one ten so I carry 1 ten to the tens place.' }[i.type] || (() => i.answer.value))();

/** Takes one whole check. reply(item) gives the body; undefined means the right answer. */
async function takeCheck(who, conceptId = ADD, reply = () => undefined) {
  const s = await post('/v1/sessions', who, { conceptId });
  expect(s.status).toBe(201);
  follows('Session', s.body);
  for (const item of s.body.items) {
    const r = await post(`/v1/sessions/${s.body.id}/responses`, who, { itemId: item.itemId, ...(reply(bank.get(item.itemId)) || { answer: rightAnswer(bank.get(item.itemId)) }) });
    expect(r.status).toBe(200);
    follows('Response', r.body);
  }
  const done = await post(`/v1/sessions/${s.body.id}/complete`, who);
  expect(done.status).toBe(200);
  follows('Result', done.body);
  return { session: s.body, result: done.body };
}
/** Moves everything a learner has done back in time. */
const daysPass = (learner, days) => q(`with s as (update assessment_sessions set created_at = created_at - make_interval(days => $2), completed_at = completed_at - make_interval(days => $2) where learner_id = $1)
  update assessment_responses set answered_at = answered_at - make_interval(days => $2) where learner_id = $1`, [learner, days]);

const logs = [];
beforeAll(async () => {
  for (const level of ['log', 'error', 'warn']) jest.spyOn(console, level).mockImplementation((...a) => { logs.push(a.join(' ')); });
  mockDb.client = await createPgliteSupabase(MIGRATIONS);
  await mockDb.client.db.exec(`
    insert into schools (id, name, academic_structure) values
      ('${SCHOOL}', 'Alpha School', '{"grades":[{"name":"Grade 3","sections":[{"name":"A","classTeacherEmail":"neha@alpha.test"},{"name":"B"}]}]}'), ('${OTHER}', 'Beta School', null);
    insert into users (id, name, email, role, grade, section, school_id) values
      ('${ASHA}', 'Asha Rao', 'asha@alpha.test', 'student', 'Grade 3', 'A', '${SCHOOL}'),
      ('${BALA}', 'Bala Iyer', 'bala@alpha.test', 'student', '3', 'B', '${SCHOOL}'),
      ('${CHITRA}', 'Chitra Das', 'chitra@beta.test', 'student', 'Grade 4', 'A', '${OTHER}'),
      ('${SOLO}', 'Dev Shah', 'solo@home.test', 'student', 'Class 5', null, null),
      ('${id(5)}', 'Older Kid', 'older@alpha.test', 'student', 'Grade 9', 'A', '${SCHOOL}'),
      ('${id(11)}', 'Neha', 'neha@alpha.test', 'teacher', null, null, '${SCHOOL}'),
      ('${id(12)}', 'Omar', 'omar@beta.test', 'teacher', null, null, '${OTHER}'),
      ('${id(13)}', 'No School', 'free@x.test', 'teacher', null, null, null),
      ('${id(14)}', 'Head', 'head@alpha.test', 'school_admin', null, null, '${SCHOOL}'),
      ('${id(15)}', 'Mum', 'mum@x.test', 'parent', null, null, null),
      ('${id(16)}', 'Platform', 'admin@aivorah.ai', 'student', null, null, null);
    insert into users (name, email, role, grade, school_id, status) values ('Gone', 'gone@alpha.test', 'student', 'Grade 3', '${SCHOOL}', 'archived');
    insert into parent_children (parent_email, child_id) values ('mum@x.test', '${ASHA}');`);
});
afterAll(() => jest.restoreAllMocks());

describe('before approval', () => {
  test('the starter bank is loaded, and learners see none of it', async () => {
    expect(await q(`select review_status, count(*)::int as n from assessment_items group by 1`)).toEqual([{ review_status: 'in_review', n: 160 }]);
    expect((await get('/v1/concepts', 'asha@alpha.test')).body.concepts).toEqual([]);
    expect((await post('/v1/sessions', 'asha@alpha.test', { conceptId: ADD })).body.code).toBe('no_fresh_questions');
  });
  test('SEC-002: only a platform admin can see or change the question bank', async () => {
    const approve = { items: [{ itemId: 'addition.acc.01', version: 1 }], status: 'approved' };
    for (const who of ['asha@alpha.test', 'neha@alpha.test', 'head@alpha.test', 'mum@x.test']) {
      expect((await get('/v1/admin/items', who)).status).toBe(403);
      expect((await post('/v1/admin/items/review', who, approve)).status).toBe(403);
      expect((await post('/v1/admin/items', who, {})).status).toBe(403);
      expect((await call('delete', `/v1/admin/learners/${ASHA}/evidence`, who)).status).toBe(403);
    }
  });
  test('the admin approves the bank, and it is written down', async () => {
    const list = (await get('/v1/admin/items', 'admin@aivorah.ai')).body.items;
    expect(list).toHaveLength(160);
    const r = await post('/v1/admin/items/review', 'admin@aivorah.ai', { items: list.map(({ itemId, version }) => ({ itemId, version })), status: 'approved' });
    expect(r.body).toEqual({ changed: 160 });
    expect((await q(`select actor_id, action from assessment_audit`))[0]).toEqual({ actor_id: id(16), action: 'items_approved' });
  });
});

describe('a learner\'s journey', () => {
  const who = 'asha@alpha.test';
  test('first check, second check, wait, memory check, kept', async () => {
    const start = (await get('/v1/concepts', who)).body.concepts;
    expect(start).toHaveLength(5);
    start.forEach((c) => follows('ConceptStatus', c));
    expect(start[0].next).toMatchObject({ code: 'first_check' });

    const first = await takeCheck(who);
    expect(first.session.purpose).toBe('diagnostic');
    expect(first.result).toMatchObject({ marks: { correct: 7, total: 7 }, mastery: { state: 'insufficient_evidence', overall: null }, next: { code: 'next_check' } });

    const second = await takeCheck(who);
    expect(second.session.purpose).toBe('check');
    const asked = (s) => s.items.map((i) => i.itemId);
    expect(asked(second.session).filter((i) => asked(first.session).includes(i))).toEqual([]);
    expect(second.result).toMatchObject({ mastery: { state: 'provisional_mastery', provisional: true }, next: { code: 'wait' } });

    const early = await post('/v1/sessions', who, { conceptId: ADD });
    expect(early).toMatchObject({ status: 409, body: { code: 'wait_for_memory_check' } });

    await daysPass(ASHA, 8);
    expect((await get('/v1/concepts', who)).body.concepts[0].next.code).toBe('memory_check');
    const memory = await takeCheck(who);
    expect(memory.session).toMatchObject({ purpose: 'retention', hintsAllowed: false });
    expect(memory.result).toMatchObject({ mastery: { state: 'retained_mastery' }, next: { code: 'done' } });
    expect((await post('/v1/sessions', who, { conceptId: ADD })).body.code).toBe('already_done');
  });

  test('answer keys, solutions and unopened hints never reach the browser early', async () => {
    const s = (await post('/v1/sessions', who, { conceptId: 'math.fractions.equal-parts' })).body;
    expect(JSON.stringify(s)).not.toMatch(/solution|"answer"|misconception|optionId/);
    expect(s.items.every((i) => i.hints.length === 0)).toBe(true);
    const item = s.items.find((i) => i.hintCount > 0 && i.type !== 'explain');
    const hint = await post(`/v1/sessions/${s.id}/hints`, who, { itemId: item.itemId });
    expect(hint.body.hints).toHaveLength(1);
    await post(`/v1/sessions/${s.id}/responses`, who, { itemId: item.itemId, answer: rightAnswer(bank.get(item.itemId)) });
    const [row] = await q('select hints_used, verdict from assessment_responses where session_id = $1', [s.id]);
    expect(row).toEqual({ hints_used: 1, verdict: 'correct' });
    // Coming back later continues the same check.
    const back = (await post('/v1/sessions', who, { conceptId: 'math.fractions.equal-parts' })).body;
    expect(back.id).toBe(s.id);
    expect(back.responses).toHaveLength(1);
    expect((await post(`/v1/sessions/${s.id}/complete`, who)).body).toMatchObject({ code: 'questions_left', left: s.items.length - 1 });
  });

  test('a mistyped answer is not a wrong answer; "I don\'t know" is accepted', async () => {
    const s = (await post('/v1/sessions', who, { conceptId: 'math.place-value.three-digit' })).body;
    const typed = s.items.find((i) => i.type === 'integer');
    const bad = await post(`/v1/sessions/${s.id}/responses`, who, { itemId: typed.itemId, answer: 'banana' });
    expect(bad.body).toMatchObject({ verdict: 'invalid', message: 'Please write a number.' });
    const choice = s.items.find((i) => i.type === 'mcq');
    expect((await post(`/v1/sessions/${s.id}/responses`, who, { itemId: choice.itemId, answer: 'z' })).body.verdict).toBe('invalid');
    expect(await q('select 1 from assessment_responses where session_id = $1', [s.id])).toEqual([]);
    expect((await post(`/v1/sessions/${s.id}/responses`, who, { itemId: typed.itemId, skip: true })).body.verdict).toBe('skipped');
  });

  test('older classes have no skill checks; closed accounts and bad sign-ins are refused', async () => {
    expect((await get('/v1/concepts', 'older@alpha.test')).body.concepts).toEqual([]);
    expect((await post('/v1/sessions', 'older@alpha.test', { conceptId: ADD })).status).toBe(404);
    expect((await get('/v1/concepts', 'gone@alpha.test')).status).toBe(403);
    expect((await get('/v1/concepts', 'nobody@x.test')).status).toBe(403);
    expect((await get('/v1/concepts', 'bad')).status).toBe(401);
    expect((await get('/v1/concepts')).status).toBe(401);
  });
});

describe('SEC-004: sending twice', () => {
  const who = 'bala@alpha.test';
  test('the same key gives the same check and the same answer, once', async () => {
    const key = newKey();
    const [a, b] = await Promise.all([post('/v1/sessions', who, { conceptId: ADD }, key), post('/v1/sessions', who, { conceptId: ADD }, key)]);
    expect(a.body.id).toBe(b.body.id);
    const [item] = a.body.items;
    const body = { itemId: item.itemId, answer: rightAnswer(bank.get(item.itemId)) };
    const once = newKey();
    const url = `/v1/sessions/${a.body.id}/responses`;
    const replies = await Promise.all([1, 2, 3].map(() => post(url, who, body, once)));
    expect(replies.map((r) => [r.status, r.body.verdict])).toEqual(Array(3).fill([200, 'correct']));
    expect((await q('select count(*)::int as n from assessment_responses where session_id = $1', [a.body.id]))[0].n).toBe(1);
    // A second try with a new key cannot replace the first answer.
    expect((await post(url, who, { ...body, answer: '1' })).body.code).toBe('already_answered');
    expect((await call('post', url, who, body)).body.code).toBe('idempotency_key_required');
  });
});

describe('written explanations', () => {
  const who = 'bala@alpha.test';
  const slug = 'math.multiplication.equal-groups';
  let session; let explain;
  const sayUrl = () => `/v1/sessions/${session.id}/responses`;
  beforeAll(async () => {
    session = (await post('/v1/sessions', who, { conceptId: slug })).body;
    explain = session.items.find((i) => i.type === 'explain');
  });

  test('a short one gets one more question; names are not stored; prompting is remembered', async () => {
    const r = await post(sayUrl(), who, { itemId: explain.itemId, answer: 'Bala Iyer says just because I know it' });
    expect(r.body).toMatchObject({ verdict: 'written', followUp: expect.stringMatching(/groups/) });
    const more = await post(`/v1/sessions/${session.id}/follow-up`, who, { itemId: explain.itemId, answer: 'There are 4 groups of 3 and 3+3+3+3 is 12' });
    expect(more.body.feedback.message).toMatch(/clearly/);
    const [row] = await q('select answer, prompted, score, id from assessment_responses where item_id = $1 and learner_id = $2', [explain.itemId, BALA]);
    expect(row).toMatchObject({ prompted: true, score: null });
    expect(row.answer).not.toMatch(/Bala|Iyer/);
    expect((await q('select kind from assessment_evaluations where response_id = $1', [row.id]))).toHaveLength(2);
  });

  test('the automatic reading never becomes evidence; the teacher\'s score does', async () => {
    for (const i of session.items.filter((x) => x.type !== 'explain')) await post(sayUrl(), who, { itemId: i.itemId, answer: rightAnswer(bank.get(i.itemId)) });
    const { body } = await post(`/v1/sessions/${session.id}/complete`, who);
    expect(body.mastery.missing).toContainEqual({ code: 'reasoning_items', have: 1, need: 2 });

    // Neha teaches 3 A. Bala is in 3 B until she is given that class.
    expect((await get('/v1/reviews', 'neha@alpha.test')).body.reviews.map((r) => r.learner.id)).not.toContain(BALA);
    const [{ id: response }] = await q(`select id from assessment_responses where learner_id = $1 and verdict = 'written'`, [BALA]);
    expect((await post(`/v1/reviews/${response}`, 'neha@alpha.test', { score: 1 })).status).toBe(404);
    await q(`insert into teacher_class_assignments (school_id, teacher_id, grade, section, subject) values ($1, $2, 'Grade 3', 'B', 'Mathematics')`, [SCHOOL, id(11)]);

    const waiting = (await get('/v1/reviews', 'neha@alpha.test')).body.reviews.find((r) => r.learner.id === BALA);
    expect(waiting).toMatchObject({ prompted: true, suggestion: { status: 'evaluated' } });
    expect((await post(`/v1/reviews/${response}`, 'neha@alpha.test', { score: 5 })).status).toBe(400);
    expect((await post(`/v1/reviews/${response}`, 'omar@beta.test', { score: 1 })).status).toBe(404);
    expect((await post(`/v1/reviews/${response}`, 'neha@alpha.test', { score: 1, misconceptionConfirmed: null })).body.saved).toBe(true);
    expect((await get('/v1/reviews', 'neha@alpha.test')).body.reviews.map((r) => r.id)).not.toContain(response);
    const [m] = await q('select result from assessment_mastery where learner_id = $1 and concept_id = $2', [BALA, slug]);
    expect(m.result.flags).toContain('prompted_explanation');
  });

  test('LLM-006: when the reader breaks, answers are still saved and marked', async () => {
    checks.setEvaluator(async () => { throw new Error('reader is down'); });
    try {
      const { result } = await takeCheck('bala@alpha.test', slug);
      expect(result.marks).toEqual({ correct: 7, total: 7 });
    } finally { checks.setEvaluator(null); }
  });
});

describe('SEC-001 and SEC-003: who can see what', () => {
  test('another school sees nothing, a teacher sees own classes, a parent own children', async () => {
    await takeCheck('chitra@beta.test');
    const names = async (who) => (await get('/v1/learners', who)).body.learners.map((l) => l.name).sort();
    expect(await names('neha@alpha.test')).toEqual(['Asha Rao', 'Bala Iyer']);
    expect(await names('head@alpha.test')).toEqual(['Asha Rao', 'Bala Iyer']);
    expect(await names('omar@beta.test')).toEqual([]);
    expect(await names('mum@x.test')).toEqual(['Asha Rao']);
    for (const who of ['neha@alpha.test', 'head@alpha.test', 'mum@x.test', 'omar@beta.test']) expect((await get(`/v1/learners/${CHITRA}`, who)).status).toBe(404);
    const child = (await get(`/v1/learners/${ASHA}`, 'mum@x.test')).body;
    expect(child.concepts[0]).toMatchObject({ mastery: { state: 'retained_mastery' }, timeline: [{ purpose: 'retention' }, { purpose: 'check' }, { purpose: 'diagnostic' }] });
  });
  test('a teacher in their Parent profile sees their own child, not their class', async () => {
    await q(`insert into parent_children (parent_email, child_id) values ('neha@alpha.test', $1), ('free@x.test', $1)`, [CHITRA]);
    const names = async (who) => (await get('/v1/learners?as=parent', who)).body.learners.map((l) => l.name);
    expect(await names('neha@alpha.test')).toEqual(['Chitra Das']);
    expect(await names('free@x.test')).toEqual(['Chitra Das']);
    expect(await names('head@alpha.test')).toEqual([]);
    expect((await get(`/v1/learners/${CHITRA}?as=parent`, 'neha@alpha.test')).status).toBe(200);
    expect((await get(`/v1/learners/${ASHA}?as=parent`, 'neha@alpha.test')).status).toBe(404);
    expect((await get('/v1/learners?as=parent', 'asha@alpha.test')).status).toBe(403);
    await q(`delete from parent_children where parent_email in ('neha@alpha.test', 'free@x.test')`);
  });
  test('one learner cannot open or answer another learner\'s check', async () => {
    const [{ id: theirs }] = await q('select id from assessment_sessions where learner_id = $1 limit 1', [CHITRA]);
    expect((await get(`/v1/sessions/${theirs}`, 'asha@alpha.test')).status).toBe(404);
    expect((await post(`/v1/sessions/${theirs}/complete`, 'asha@alpha.test')).status).toBe(404);
    expect((await get('/v1/sessions/not-an-id', 'asha@alpha.test')).status).toBe(404);
    expect((await get('/v1/learners', 'asha@alpha.test')).status).toBe(403);
  });
  test('staff without a school are refused; a learner without one has a private space', async () => {
    expect((await get('/v1/learners', 'free@x.test')).body.code).toBe('no_tenant');
    await takeCheck('solo@home.test');
    expect((await q('select distinct tenant_key from assessment_sessions where learner_id = $1', [SOLO]))).toEqual([{ tenant_key: `learner:${SOLO}` }]);
  });
  test('after moving school, the old school\'s evidence is not shown to the new one', async () => {
    await q('update users set school_id = $1, grade = $2 where id = $3', [SCHOOL, 'Grade 3', CHITRA]);
    expect((await get(`/v1/learners/${CHITRA}`, 'neha@alpha.test')).body.concepts).toEqual([]);
    await q('update users set school_id = $1 where id = $2', [OTHER, CHITRA]);
  });
  test('after moving to a class without the skill, old results stay but no check is offered', async () => {
    const mine = async () => (await get('/v1/concepts', 'asha@alpha.test')).body.concepts;
    const before = await mine();
    expect(before.some((c) => c.available)).toBe(true);
    await q('update users set grade = $1 where id = $2', ['Grade 8', ASHA]);
    const after = await mine();
    expect(after.length).toBeGreaterThan(0);
    expect(after.every((c) => c.available === false)).toBe(true);
    const seen = (await get('/v1/learners', 'mum@x.test')).body.learners.find((l) => l.id === ASHA);
    expect(seen.results.length).toBeGreaterThan(0);
    await q('update users set grade = $1 where id = $2', ['Grade 3', ASHA]);
  });
  test('the database refuses browsers and rows without a tenant', async () => {
    const tables = await q(`select relname, relrowsecurity from pg_class where relname like 'assessment\\_%' and relkind = 'r'`);
    expect(tables).toHaveLength(6);
    expect(tables.every((t) => t.relrowsecurity)).toBe(true);
    expect(await q(`select 1 from information_schema.role_table_grants where table_name like 'assessment\\_%' and grantee in ('anon', 'authenticated')`)).toEqual([]);
    await expect(q(`insert into assessment_mastery (tenant_key, learner_id, concept_id, state, result, config_version) values (null, '${ASHA}', 'x', 'developing', '{}', 'v')`)).rejects.toThrow(/tenant_key/);
    await expect(q(`insert into assessment_mastery (tenant_key, learner_id, concept_id, state, result, config_version) values ('school:x', '${ASHA}', 'x', 'genius', '{}', 'v')`)).rejects.toThrow(/state/);
  });
});

describe('the admin side', () => {
  const who = 'admin@aivorah.ai';
  test('a corrected question is a new version; approving it retires the old one; old checks keep theirs', async () => {
    const old = (await get('/v1/admin/items', who)).body.items.find((i) => i.itemId === 'addition.acc.01');
    expect((await post('/v1/admin/items', who, { ...old, answer: { value: 'x' } })).body).toMatchObject({ code: 'question_not_valid' });
    expect((await post('/v1/admin/items', who, { ...old, prompt: 'What is 28 + 17?' })).body).toEqual({ itemId: 'addition.acc.01', version: 2, reviewStatus: 'in_review' });
    await post('/v1/admin/items/review', who, { items: [{ itemId: 'addition.acc.01', version: 2 }], status: 'approved' });
    expect(await q(`select version, review_status from assessment_items where item_id = 'addition.acc.01' order by version`)).toEqual([{ version: 1, review_status: 'retired' }, { version: 2, review_status: 'approved' }]);
    expect((await post('/v1/admin/items/review', who, { items: [], status: 'approved' })).status).toBe(400);
    expect((await post('/v1/admin/items/review', who, { items: [{ itemId: 'a', version: 1 }], status: 'in_review' })).status).toBe(400);
  });
  test('the numbers add up', async () => {
    const { kpis } = (await get('/v1/admin/kpis?days=90', who)).body;
    const [c] = await q(`select count(*) filter (where verdict <> 'written')::int as total, count(*) filter (where verdict = 'correct')::int as correct from assessment_responses`);
    expect(kpis.answers).toMatchObject(c);
    expect(kpis.explanations.teacherRead).toBe(1);
    expect(kpis.agreement).toEqual({ compared: 1, same: 1, computerHigher: 0, computerLower: 0 });
    const add = (list, k) => list.reduce((sum, x) => sum + x[k], 0);
    for (const split of ['byConcept', 'byGrade', 'byPurpose']) {
      expect({ split, total: add(kpis[split], 'answers'), correct: add(kpis[split], 'correct') }).toEqual({ split, ...c });
    }
    expect(kpis.byConcept.find((x) => x.conceptId === ADD).strong).toBeGreaterThan(0);
    expect(kpis.aiReadings).toEqual({ total: 0, busy: 0, tokens: { input: 0, output: 0 } });
    expect(kpis.cost).toEqual({ usd: 0 }); // no AI model read anything
    expect(kpis.memoryChecks).toMatchObject({ done: 1, passed: 1 });
  });
  test('AI readings: tokens are added up, and the cost is unknown without a price', async () => {
    const [r] = await q(`select id from assessment_responses where verdict = 'written' limit 1`);
    const [e] = await q(`insert into assessment_evaluations (response_id, kind, evaluation, meta) select response_id, kind, evaluation, meta || '{"tokens": {"input": 1000, "output": 500}}' from assessment_evaluations where kind = 'advisory' and response_id = $1 limit 1 returning id`, [r.id]);
    const cost = async () => (await get('/v1/admin/kpis?days=365', who)).body.kpis;
    expect(await cost()).toMatchObject({ aiReadings: { total: 1, tokens: { input: 1000, output: 500 } }, cost: { usd: null } });
    process.env.ASSESSMENT_LLM_PRICE = '1/4';
    expect((await cost()).cost).toEqual({ usd: 0.003 });
    delete process.env.ASSESSMENT_LLM_PRICE;
    await q('delete from assessment_evaluations where id = $1', [e.id]);
  });
  test('the AI test results: for the platform admin only, and no model is let in by them', async () => {
    const r = await get('/v1/admin/benchmark', who);
    follows('Benchmark', r.body);
    expect(r.body).toMatchObject({ gate: { approved: [] }, reader: ['rules-baseline-1'] });
    expect((await get('/v1/admin/benchmark', 'asha@alpha.test')).status).toBe(403);
  });
  test('old written words are erased, scores stay; erasing a learner leaves nothing', async () => {
    await daysPass(BALA, 400);
    expect((await mockDb.client.rpc('assessment_purge_text', { p_days: 365 })).data).toBe(2);
    expect(await q(`select 1 from assessment_responses where learner_id = $1 and verdict = 'written' and answer is not null`, [BALA])).toEqual([]);
    expect(await q(`select 1 from assessment_evaluations e join assessment_responses r on r.id = e.response_id where r.learner_id = $1 and e.kind = 'advisory' and jsonb_array_length(e.evaluation -> 'evidence') > 0`, [BALA])).toEqual([]);
    expect((await call('delete', `/v1/admin/learners/${BALA}/evidence`, who)).body).toEqual({ erased: true });
    for (const t of ['sessions', 'responses', 'mastery']) expect(await q(`select 1 from assessment_${t} where learner_id = $1`, [BALA])).toEqual([]);
  });
  test('deleting an account removes its evidence', async () => {
    await q('delete from users where id = $1', [SOLO]);
    expect(await q('select 1 from assessment_responses where learner_id = $1', [SOLO])).toEqual([]);
  });
});

describe('practice tests in My Learning Paths', () => {
  const OLDER = id(5); // Grade 9: no Skill Checks, and still measured
  const q1 = { question: 'What is 7 x 8?', type: 'mcq', options: ['54', '56'], studentAnswer: '56', firstAnswer: '56', correctAnswer: '56', isCorrect: true, attempts: 1, hintShown: false };
  const add = (learner, topic, grade, results, day, total = results.length) => q(`insert into topic_attempts (student_id, topic, subject, curriculum, grade, total_questions, correct_answers, score, per_question_results, created_at)
    values ($1, $2, 'Mathematics', 'CBSE', $3, $4, $5, 50, $6::jsonb, now() - make_interval(days => $7))`, [learner, topic, grade, total, results.filter((r) => r.isCorrect).length, JSON.stringify(results), day]);
  beforeAll(async () => {
    const wrong = { ...q1, studentAnswer: '54', firstAnswer: '54', isCorrect: false, attempts: 2, hintShown: true, hint: 'Think of 7 x 7 and add 7.' };
    await add(OLDER, 'Polynomials', 'Grade 9', [{ ...q1, part: 'using' }, q1, q1, { ...q1, hintShown: true }, wrong], 1);
    await add(OLDER, 'polynomials ', '9', [wrong, wrong, wrong, wrong, wrong], 5);
    await add(OLDER, 'Polynomials', '9', [wrong, wrong, wrong, wrong, wrong], 9);
    await add(OLDER, 'Finished lesson only', '9', [], 1, 0);
    await add(ASHA, 'Shapes', 'Grade 3', [], 2, 5); // an old test that saved only its mark
    await add(CHITRA, 'Secret topic', 'Grade 4', [q1], 2);
  });

  test('the school sees every class, with each answer measured', async () => {
    const r = await get('/v1/practice/learners', 'head@alpha.test');
    expect(r.status).toBe(200);
    follows('PracticeList', r.body);
    expect(r.body.learners.map((l) => l.name).sort()).toEqual(['Asha Rao', 'Bala Iyer', 'Older Kid']);
    const older = r.body.learners.find((l) => l.id === OLDER);
    expect(older).toMatchObject({ tests: 3, counts: { answers: 10, rightAlone: 3, rightWithHelp: 1, rightUnknown: 0, wrong: 6 }, topics: [{ topic: 'Polynomials', level: 'needs_practice' }] });
    expect(older.measures).toEqual({ scores: { conceptual: null, accuracy: 0.4, independence: 0.3, application: 1, reasoning: null }, below: ['accuracy', 'independence'] });
    expect(r.body.learners.find((l) => l.id === ASHA).topics).toEqual([{ topic: 'Shapes', subject: 'Mathematics', level: 'not_enough' }]);
    expect(JSON.stringify(r.body)).not.toMatch(/7 x 8|Secret/);
  });
  test('teachers and schools compare classes, subjects and chapters; a parent never does', async () => {
    const school = (await get('/v1/practice/learners', 'head@alpha.test')).body;
    const older = school.learners.find((l) => l.id === OLDER);
    const nine = school.classes.find((c) => c.grade === 'Grade 9');
    expect(nine).toMatchObject({ students: 1, tested: 1, measures: older.measures });
    expect(nine.subjects[0].chapters).toMatchObject([{ kind: 'chapter', chapter: 'Polynomials and more', chapterNo: 2, grade: 'Grade 9', students: 1, topics: ['Polynomials'], measures: older.measures }]);
    expect(school.classes.reduce((n, c) => n + c.students, 0)).toBe(school.learners.length);
    expect(school.subjects.map((s) => s.subject)).toEqual(['Mathematics']);
    const page = (await get(`/v1/practice/learners/${OLDER}`, 'head@alpha.test')).body;
    expect(page.topics[0].chapter).toBe('Polynomials and more');
    expect(page.subjects).toMatchObject([{ subject: 'Mathematics', measures: page.measures, chapters: [{ chapterNo: 2 }] }]);
    const mum = await get('/v1/practice/learners', 'mum@x.test');
    follows('PracticeList', mum.body);
    expect(mum.body).toMatchObject({ classes: [], subjects: [] });
  });
  test('one student: every test and answer, with the choices, the hint and the wrong pick', async () => {
    const r = await get(`/v1/practice/learners/${OLDER}`, 'head@alpha.test');
    follows('PracticeDetail', r.body);
    expect(r.body.topics).toHaveLength(1);
    expect(r.body.topics[0]).toMatchObject({ level: 'needs_practice', total: 3 });
    expect(r.body.topics[0].measures).toEqual(r.body.measures); // the only topic
    expect(r.body.topics[0].tests.map((t) => t.counts.wrong)).toEqual([1, 5, 5]);
    expect(r.body.topics[0].tests.map((t) => t.scores.accuracy)).toEqual([0.8, 0, 0]);
    expect(r.body.topics[0].tests[0].questions[4]).toMatchObject({ outcome: 'wrong', answer: '54', correctAnswer: '56', options: ['54', '56'], hint: 'Think of 7 x 7 and add 7.' });
  });
  test('Skill Checks and practice tests are one result, the same in the list and on the page', async () => {
    const saved = await q(`select concept_id, state, result->'scores' as scores from assessment_mastery where learner_id = $1 order by concept_id`, [ASHA]);
    expect(saved.length).toBeGreaterThan(0);
    await add(ASHA, 'Shapes', 'Grade 3', [{ type: 'spoken', isCorrect: true, evaluation: { score: 9, outOf: 10, feedback: 'private words' } }], 1);
    const list = (await get('/v1/practice/learners', 'head@alpha.test')).body;
    const page = await get(`/v1/practice/learners/${ASHA}`, 'head@alpha.test');
    const row = list.learners.find((l) => l.id === ASHA);
    expect(row.checks.map((c) => [c.conceptId, c.state])).toEqual(saved.map((s) => [s.concept_id, s.state]));
    expect(row.checks[0].title).not.toBe('');
    expect(row.measures).toEqual(page.body.measures);
    const marks = [0.9, ...saved.map((s) => s.scores.reasoning).filter((v) => v !== null)];
    expect(row.measures.scores.reasoning).toBeCloseTo(marks.reduce((a, b) => a + b, 0) / marks.length, 2);
    expect(JSON.stringify(list)).not.toMatch(/private words/);
  });
  test('parents see their own child, teachers their class, and nobody else', async () => {
    const names = async (who) => (await get('/v1/practice/learners', who)).body.learners.map((l) => l.name);
    expect(await names('mum@x.test')).toEqual(['Asha Rao']);
    expect(await names('neha@alpha.test')).toContain('Asha Rao');
    expect(await names('neha@alpha.test')).not.toContain('Older Kid');
    for (const who of ['mum@x.test', 'neha@alpha.test', 'omar@beta.test']) expect((await get(`/v1/practice/learners/${OLDER}`, who)).status).toBe(404);
    expect((await get(`/v1/practice/learners/${CHITRA}`, 'head@alpha.test')).status).toBe(404);
    expect((await get('/v1/practice/learners', 'asha@alpha.test')).status).toBe(403);
    expect((await get('/v1/practice/learners')).status).toBe(401);
  });
  test('the website key cannot run the function behind it', async () => {
    expect(await q(`select has_function_privilege('anon', 'public.assessment_practice_tests(uuid[], integer)', 'execute') as anon, has_function_privilege('service_role', 'public.assessment_practice_tests(uuid[], integer)', 'execute') as server`)).toEqual([{ anon: false, server: true }]);
  });
});

describe('running it', () => {
  test('health, ready, version, API description, correlation ids', async () => {
    expect((await get('/health')).body.service).toBe('aivorah-assessment-service');
    expect((await get('/ready')).status).toBe(200);
    expect((await get('/version')).body).toMatchObject({ engine: 'assessment', apiContract: '1.6.0', contentContract: 'content.v1' });
    const mine = await get('/v1/concepts', 'asha@alpha.test').set('x-correlation-id', 'trace-12345');
    expect(mine.headers['x-correlation-id']).toBe('trace-12345');
    expect((await get('/v1/concepts', 'asha@alpha.test').set('x-correlation-id', 'a b"c')).headers['x-correlation-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
  test('every route is described, and every described route exists', () => {
    const { stack } = require('../../routes/v1');
    const found = [];
    const walk = (layers, base) => { for (const l of layers) { if (l.route) for (const m of Object.keys(l.route.methods)) found.push(`${m} ${base}${l.route.path.replace(/:(\w+)/g, '{$1}')}`); else if (l.handle.stack) walk(l.handle.stack, `${base}/admin`); } };
    walk(stack, '/v1');
    const described = Object.entries(openapi.paths).filter(([p]) => p.startsWith('/v1')).flatMap(([p, ops]) => Object.keys(ops).map((m) => `${m} ${p}`));
    expect(found.sort()).toEqual(described.sort());
  });
  test('too many requests are slowed down', async () => {
    const replies = [];
    for (let i = 0; i < 45; i += 1) replies.push((await post('/v1/sessions', 'older@alpha.test', { conceptId: ADD })).status);
    expect(replies.slice(0, 5)).toEqual(Array(5).fill(404));
    expect(replies.at(-1)).toBe(429);
  });
  test('when the database is down the reply is clean', async () => {
    mockDb.down = true;
    try {
      expect((await get('/ready')).status).toBe(503);
      const r = await get('/v1/concepts', 'asha@alpha.test');
      expect(r).toMatchObject({ status: 500, body: { code: 'internal' } });
      expect(JSON.stringify(r.body)).not.toMatch(/ECONN/);
    } finally { mockDb.down = false; }
  });
  test('SEC-006: no names, emails or answers in any log line', () => {
    expect(logs.length).toBeGreaterThan(100);
    expect(logs.filter((l) => /@|Asha|Rao|Bala|Iyer|Chitra|carry 1 ten|7 x 8/i.test(l))).toEqual([]);
  });
});
