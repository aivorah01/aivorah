const { computeMastery, validateConfig } = require('../../domain/mastery');
const { checkMastery } = require('../../domain/contracts');
const config = require('../../data/mastery-config.json');

const DAY = 86400000;
const T0 = Date.parse('2026-01-01T09:00:00Z');
const PLAN = ['accuracy', 'accuracy', 'conceptual', 'conceptual', 'application', 'application', 'reasoning'];

/** One check of seven questions; change(row, index) edits or drops (null) a row. */
let n = 0;
function check(name, day, change = (r) => r, purpose = 'check') {
  return PLAN.map((dimension, i) => change({ itemId: `${name}-${i}`, sessionId: name, purpose, dimension, source: 'objective', score: 1, hintsUsed: 0, prompted: false, unfamiliar: i === 5, at: new Date(T0 + day * DAY + (n += 1)).toISOString() }, i)).filter(Boolean);
}
const at = (day) => new Date(T0 + day * DAY);
const run = (rows, day = 2) => { const m = computeMastery(rows, config, at(day)); expect(checkMastery(m)).toEqual([]); return m; };
const strong = () => [...check('a', 0), ...check('b', 1)];

test('weights are the brief\'s 25/20/20/20/15 and marked provisional', () => {
  expect(config.weights).toEqual({ conceptual: 0.25, accuracy: 0.2, independence: 0.2, application: 0.2, reasoning: 0.15 });
  expect(config.status).toBe('provisional');
  expect(() => validateConfig({ ...config, weights: { ...config.weights, accuracy: 0.5 } })).toThrow(/not 1/);
});

test('no evidence', () => expect(run([])).toMatchObject({ state: 'not_started', overall: null }));

test('MAST-001: right answers without explanation or a new kind of problem are not mastery', () => {
  const m = run([...check('a', 0), ...check('b', 1)].filter((r) => r.dimension !== 'reasoning' && !r.unfamiliar));
  expect(m.state).toBe('insufficient_evidence');
  expect(m.missing.map((x) => x.code)).toEqual(expect.arrayContaining(['reasoning_items', 'unfamiliar_application']));
  expect(m.overall).toBeNull();
});

test('MAST-002: right only after hints is not independent solving', () => {
  const m = run([...check('a', 0, (r) => ({ ...r, hintsUsed: 1 })), ...check('b', 1, (r) => ({ ...r, hintsUsed: 2 }))]);
  expect(m.scores.accuracy).toBe(1);
  expect(m.scores.independence).toBe(0);
  expect(m.flags).toContain('depends_on_hints');
  expect(m.state).toBe('insufficient_evidence');
});

test('MAST-003: strong explanation with low accuracy is not mastery', () => {
  const m = run(strong().map((r) => (r.dimension === 'accuracy' || r.itemId.endsWith('-3') ? { ...r, score: 0 } : r)));
  expect(m.scores.reasoning).toBe(1);
  expect(m.below).toContain('accuracy');
  expect(m.state).toBe('developing');
});

test('MAST-004: a passing score on too few questions is not enough evidence', () => {
  const m = run(check('a', 0));
  expect(m.state).toBe('insufficient_evidence');
  expect(m.missing).toEqual(expect.arrayContaining([{ code: 'distinct_items', have: 7, need: 10 }, { code: 'sessions', have: 1, need: 2 }]));
});

test('the same questions again add no new evidence', () => {
  const again = check('a', 0).map((r) => ({ ...r, sessionId: 'b', at: at(1).toISOString() }));
  expect(run([...check('a', 0), ...again]).counts.items).toBe(7);
});

test('MAST-005: passing now is only provisional until the delayed check', () => {
  const m = run(strong());
  expect(m).toMatchObject({ state: 'provisional_mastery', overall: 1, retention: null, retentionDue: false, provisional: true });
  expect(new Date(m.retentionDueAt).getTime()).toBeGreaterThanOrEqual(T0 + 8 * DAY);
  expect(run(strong(), 9).retentionDue).toBe(true);
});

test('MAST-006: a failed delayed check, then learning again and a new wait', () => {
  const failed = [...strong(), ...check('r1', 9, (r, i) => (i < 5 ? { ...r, score: 0 } : r), 'retention')];
  expect(run(failed, 9)).toMatchObject({ state: 'retention_not_confirmed', retention: { passed: false }, retentionDueAt: null });
  // Another delayed check straight away does not count.
  expect(run([...failed, ...check('r2', 10, undefined, 'retention')], 10).state).toBe('retention_not_confirmed');
  const again = [...failed, ...check('c', 11)];
  expect(run(again, 12)).toMatchObject({ state: 'provisional_mastery', retention: null });
  expect(run([...again, ...check('r3', 19, undefined, 'retention')], 19).state).toBe('retained_mastery');
});

test('the delayed check counts only after the gap, with enough questions, and without hints', () => {
  expect(run([...strong(), ...check('r', 3, undefined, 'retention')], 3).state).toBe('provisional_mastery');
  expect(run([...strong(), ...check('r', 9, (r, i) => (i < 3 ? r : null), 'retention')], 9).state).toBe('provisional_mastery');
  expect(run([...strong(), ...check('r', 9, (r) => ({ ...r, hintsUsed: 1 }), 'retention')], 9).state).toBe('retention_not_confirmed');
  const kept = run([...strong(), ...check('r', 9, undefined, 'retention')], 9);
  expect(kept).toMatchObject({ state: 'retained_mastery', retention: { passed: true, score: 1 } });
});

test('delayed-check answers never lift the mastery score itself', () => {
  const weak = [...check('a', 0, (r) => ({ ...r, score: 0.5 })), ...check('b', 1, (r) => ({ ...r, score: 0.5 }))];
  const m = run([...weak, ...check('r', 9, undefined, 'retention')], 9);
  expect(m).toMatchObject({ state: 'developing', scores: { accuracy: 0.5 } });
});

test('MAST-007: an explanation given only after prompting is flagged and does not count as reasoning', () => {
  const rows = strong().filter((r) => r.dimension !== 'reasoning');
  const said = (id, day) => ({ itemId: id, sessionId: id[0], purpose: 'check', dimension: 'reasoning', source: 'teacher', score: 1, hintsUsed: 0, prompted: true, unfamiliar: false, at: at(day).toISOString() });
  const m = run([...rows, said('a-x', 0), said('b-x', 1)]);
  expect(m.flags).toContain('prompted_explanation');
  expect(m.scores.reasoning).toBeNull();
  expect(m.state).toBe('insufficient_evidence');
});

test('falling back later is noticed', () => {
  const m = run([...strong(), ...check('c', 3, (r) => ({ ...r, score: 0 }))], 4);
  expect(m.state).toBe('developing');
});

test('order of the rows does not matter, and the same input gives the same result', () => {
  const rows = [...strong(), ...check('r', 9, undefined, 'retention')];
  expect(run([...rows].reverse(), 9)).toEqual(run(rows, 9));
});

test('API-002: an unknown mastery state breaks the contract', () => {
  expect(checkMastery({ ...run(strong()), state: 'genius' })).toEqual(['unknown mastery state genius']);
});
