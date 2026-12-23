const { decide, plan, inOrder } = require('../../domain/policy');
const { lessons: starter } = require('../../../content-service/data/lessons'); // test only
const map = require('../../../content-service/data/skill-map.json');

const [PV, ADD, MUL] = ['math.place-value.three-digit', 'math.addition.regrouping', 'math.multiplication.equal-groups'];
const of = (id) => starter.filter((l) => l.conceptId === id);
const CHECK = '2026-01-10T08:00:00Z';
const report = (over = {}, more = {}) => ({
  mastery: { state: 'insufficient_evidence', below: [], flags: [], missing: [{ code: 'sessions', have: 1, need: 2 }], counts: { items: 8, sessions: 1 }, ...over },
  next: { code: 'next_check' }, hypotheses: [], timeline: [{ sessionId: 's', completedAt: CHECK, correct: 4, total: 7, written: 1 }], ...more,
});
const mixUp = (id, remediation, strength = 'likely') => ({ id, remediation, strength, confidence: strength === 'likely' ? 0.75 : 0.5 });
const go = (m, over = {}) => decide({ m, taught: [], lessons: of(ADD), openLesson: false, blocker: null, ...over });

describe('the supplied cases', () => {
  test('ADAPT-001: mixing up groups and group size gets objects, then rows, then the number sentence', () => {
    const d = go(report({}, { hypotheses: [mixUp('mis.multiplication.groups_vs_size', 'groups-to-array-to-equation', 'possible')] }), { lessons: of(MUL) });
    expect(d).toMatchObject({ action: 'learn', reason: 'mix_up', lesson: { id: 'groups-to-array-to-equation' }, mixUp: { strength: 'possible' } });
    expect(d.lesson.steps.filter((s) => s.visual).map((s) => s.visual.kind).slice(0, 3)).toEqual(['groups', 'array', 'equation']);
  });
  test('ADAPT-002: repeated place-value errors get blocks, then practice with a hint ladder', () => {
    const d = go(report({}, { hypotheses: [mixUp('mis.place_value.face_value', 'place-value-blocks')] }), { lessons: of(PV) });
    expect(d.lesson.id).toBe('place-value-blocks');
    expect(d.lesson.steps[0].visual.kind).toBe('blocks');
    expect(d.lesson.steps.filter((s) => s.type === 'practice').every((p) => p.hints.length >= 2)).toBe(true);
  });
  test('ADAPT-003: right only with hints gets fewer hints each time, then a check alone', () => {
    const m = report({ state: 'developing', missing: [], flags: ['depends_on_hints'], below: ['independence', 'application'] });
    const d = go(m);
    expect(d).toMatchObject({ action: 'learn', reason: 'needs_hints', lesson: { kind: 'less_help' } });
    expect(d.lesson.steps.filter((s) => s.type === 'practice').map((p) => p.hints.length)).toEqual([2, 1, 0]);
    expect(go(m, { taught: [{ lessonId: d.lesson.id, completedAt: '2026-01-11T08:00:00Z' }] })).toMatchObject({ action: 'check', reason: 'check_after_lesson' });
  });
  test('ADAPT-006: too few answers means more questions, not a guess', () => {
    const few = report({ counts: { items: 3, sessions: 1 }, below: ['accuracy'] });
    expect(go(few)).toMatchObject({ action: 'check', reason: 'need_more_answers', lesson: null });
    expect(go(few, { blocker: PV })).toMatchObject({ action: 'prerequisite', prerequisiteId: PV });
  });
});

describe('one skill', () => {
  const none = report({ state: 'not_started', counts: { items: 0, sessions: 0 } }, { next: { code: 'first_check' }, timeline: [] });
  test.each([
    ['nothing known: check first', none, 'check', 'first_check'],
    ['a check is open: finish it', report({}, { next: { code: 'continue' } }), 'check', 'check_open'],
    ['strong, memory check later', report({ state: 'provisional_mastery' }, { next: { code: 'wait', at: '2026-01-17T00:00:00Z' } }), 'wait', 'memory_check_later'],
    ['strong, memory check open', report({ state: 'provisional_mastery' }, { next: { code: 'memory_check' } }), 'memory_check', 'memory_check_due'],
    ['remembered', report({ state: 'retained_mastery' }, { next: { code: 'done' } }), 'done', 'remembered'],
    ['fine so far, more needed', report(), 'check', 'need_more_answers'],
  ])('%s', (_n, m, action, reason) => expect(go(m)).toMatchObject({ action, reason }));

  test.each([
    ['understanding', { below: ['conceptual', 'accuracy'] }, 'idea'], ['accuracy', { below: ['accuracy'] }, 'worked'], ['using_it', { below: ['application'] }, 'use_it'],
    ['needs_hints', { below: ['independence'] }, 'less_help'], ['explaining', { flags: ['prompted_explanation'] }, 'idea'], ['explaining', { below: ['reasoning'] }, 'idea'],
    ['memory_slipped', { state: 'retention_not_confirmed' }, 'less_help'],
  ])('%s from %j', (reason, over, kind) => expect(go(report(over))).toMatchObject({ action: 'learn', reason, lesson: { kind } }));

  test('the same lesson is not given twice in a row, and help is asked for after three', () => {
    const m = report({ below: ['accuracy'] });
    const past = (id) => ({ lessonId: id, completedAt: '2026-01-09T08:00:00Z' });
    expect(go(m, { taught: [past('addition-worked')] }).lesson.kind).toBe('see_it');
    expect(go(m, { taught: [past('addition-worked')] }).askTeacher).toBe(false);
    expect(go(m, { taught: [past('a'), past('b'), past('c')] }).askTeacher).toBe(true);
  });
  test('only a teacher\'s reading is missing: wait, and claim nothing', () => {
    const m = report({ missing: [{ code: 'reasoning_items', have: 0, need: 2 }] }, { timeline: [{ completedAt: CHECK, written: 1 }, { completedAt: CHECK, written: 1 }] });
    expect(go(m)).toMatchObject({ action: 'wait', reason: 'teacher_reading' });
    expect(go({ ...m, timeline: m.timeline.slice(1) }).action).toBe('check'); // one more explanation is still to be asked
  });
  test('no approved lesson that fits: another one; none at all: a check', () => {
    const m = report({ below: ['accuracy'] });
    expect(go(m, { lessons: of(ADD).filter((l) => l.kind === 'idea') }).lesson.kind).toBe('idea');
    expect(go(m, { lessons: [] })).toMatchObject({ action: 'check', reason: 'no_lesson' });
  });
  test('no questions exist: the lessons run in order, then stop', () => {
    expect(go(undefined).lesson.kind).toBe('idea');
    expect(go(undefined, { taught: [{ lessonId: 'addition-idea', completedAt: CHECK }] }).lesson.kind).toBe('see_it');
    expect(go(undefined, { taught: of(ADD).map((l) => ({ lessonId: l.id, completedAt: CHECK })) })).toMatchObject({ action: 'wait', reason: 'no_check_yet' });
  });
});

describe('the whole path', () => {
  const run = (reports, over = {}) => plan({ concepts: map.concepts, reports: new Map(Object.entries(reports)), taught: [], lessons: starter, openLessons: new Set(), ...over });
  const strong = report({ state: 'provisional_mastery' }, { next: { code: 'wait' } });
  const start = report({ state: 'not_started', counts: { items: 0 } }, { next: { code: 'first_check' }, timeline: [] });
  test('earlier skills come first in the list', () => {
    const ids = inOrder(map.concepts).map((c) => c.id);
    for (const c of map.concepts) for (const p of c.prerequisites) expect(ids.indexOf(p)).toBeLessThan(ids.indexOf(c.id));
  });
  test('an earlier skill that is not secure holds the next one back', () => {
    const p = run({ [PV]: report({ below: ['accuracy'] }), [ADD]: start });
    expect(p.nextId).toBe(PV);
    expect(p.decisions.get(ADD)).toMatchObject({ action: 'prerequisite', prerequisiteId: PV });
  });
  test('when it is strong, the next one opens', () => expect(run({ [PV]: strong, [ADD]: start })).toMatchObject({ nextId: ADD }));
  test('a learner is not stuck while a teacher still has to read', () => {
    const waiting = report({ missing: [{ code: 'reasoning_items', have: 0, need: 2 }] }, { timeline: [{ completedAt: CHECK, written: 2 }] });
    expect(run({ [PV]: waiting, [ADD]: start }).nextId).toBe(ADD);
  });
  test('an open lesson comes before everything, then a memory check', () => {
    const due = report({ state: 'provisional_mastery' }, { next: { code: 'memory_check' } });
    expect(run({ [PV]: due, [ADD]: start }, { openLessons: new Set([ADD]) }).nextId).toBe(ADD);
    expect(run({ [PV]: strong, [ADD]: due, [MUL]: start }).nextId).toBe(ADD);
  });
  test('the same evidence gives the same plan', () => {
    const input = { [PV]: report({ below: ['accuracy'] }), [ADD]: start };
    expect([...run(input).decisions]).toEqual([...run(input).decisions]);
  });
});
