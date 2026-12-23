const fs = require('fs');
const { lessons } = require('../../data/lessons');
const map = require('../../data/skill-map.json');
const { checkLesson, checkSnapshot, checkGraph, bump, LESSON_KINDS } = require('../../domain/contracts');
const first = require('../../data/releases/1.0.0.json');
const { sql, FILE, mapSql, MAP_FILE } = require('../../scripts/build-lesson-migration');
// Test-only look at the other engines' files: they must fit together.
const bank = require('../../../assessment-service/data/item-bank');
const mixUps = require('../../../assessment-service/data/misconceptions.json').misconceptions;

const clone = (v) => JSON.parse(JSON.stringify(v));

test('the starter skill map and every lesson pass their own rules', () => {
  expect(checkSnapshot(map)).toEqual([]);
  expect(lessons).toHaveLength(25);
  for (const l of lessons) expect({ id: l.id, bad: checkLesson(l, map.concepts) }).toEqual({ id: l.id, bad: [] });
  for (const c of map.concepts) expect(lessons.filter((l) => l.conceptId === c.id).map((l) => l.kind).sort()).toEqual([...LESSON_KINDS].sort());
});
test('every skill has sub-concepts, and every small part has a learning objective', () => {
  for (const c of map.concepts) {
    expect(c.subConcepts.length).toBeGreaterThan(1);
    expect(c.microSkills.every((m) => m.objectives.length > 0)).toBe(true);
  }
});
test('the newer map keeps every skill and small part of the first one', () => {
  const plain = (s) => s.concepts.map(({ subConcepts, microSkills, ...c }) => ({ ...c, microSkills: microSkills.map(({ objectives, ...m }) => m) }));
  expect(plain(map)).toEqual(plain(first));
  expect(checkSnapshot(first)).toEqual([]); // maps without the new parts stay valid
});
test('the Assessment Engine starts with the same skill map', () => expect(require('../../../assessment-service/data/content-snapshot.json')).toEqual(map));
test('every small part of every skill has a lesson', () => {
  const covered = new Set(lessons.map((l) => l.microSkillId));
  expect(map.concepts.flatMap((c) => c.microSkills.map((m) => m.id)).filter((m) => !covered.has(m))).toEqual([]);
});
test('every mix-up the Assessment Engine reports has its lesson, for the right skill', () => {
  for (const m of mixUps) {
    const l = lessons.find((x) => x.id === m.remediation);
    expect({ id: m.id, kind: l?.kind, slug: map.concepts.find((c) => c.id === l?.conceptId)?.slug }).toEqual({ id: m.id, kind: 'see_it', slug: m.concept });
  }
});
test('no lesson teaches the exact question a check asks', () => {
  const asked = new Set(bank.items.map((i) => i.prompt));
  const taught = lessons.flatMap((l) => l.steps.flatMap((s) => [s.prompt, s.question])).filter(Boolean);
  expect(taught.filter((t) => asked.has(t))).toEqual([]);
});
test('sums in lessons are right', () => {
  const sums = lessons.flatMap((l) => l.steps).filter((s) => /^\d+ [+×] \d+ = \?$/.test(s.prompt || s.question || ''));
  expect(sums.length).toBeGreaterThan(12);
  for (const s of sums) {
    const [, a, op, b] = /^(\d+) ([+×]) (\d+)/.exec(s.prompt || s.question);
    expect(`${s.prompt || s.question} ${s.answer}`).toBe(`${s.prompt || s.question} ${op === '+' ? +a + +b : a * b}`);
  }
});
test('the migration file is up to date and loads everything as "to check"', () => {
  expect(fs.readFileSync(FILE, 'utf8')).toBe(sql());
  expect(sql()).not.toMatch(/'approved'/);
  expect(fs.readFileSync(MAP_FILE, 'utf8')).toBe(mapSql());
  expect(mapSql()).not.toMatch(/approved/);
});

describe('what is refused', () => {
  test('unknown prerequisites and loops', () => {
    expect(checkGraph(['a.b'], [{ conceptId: 'a.b', prerequisiteId: 'x.y' }])[0]).toMatch(/unknown prerequisite/);
    expect(checkGraph(['a.b', 'c.d'], [{ conceptId: 'a.b', prerequisiteId: 'c.d' }, { conceptId: 'c.d', prerequisiteId: 'a.b' }])).toContain('prerequisites form a loop');
    const s = clone(map); s.concepts[1].prerequisites = ['math.fractions.equal-parts'];
    expect(checkSnapshot(s)).toContain('prerequisites form a loop');
  });
  test('duplicate ids, a bad version and missing sources', () => {
    const s = clone(first); s.concepts.push(clone(s.concepts[0])); s.version = '1'; s.provenance = '';
    expect(checkSnapshot(s)).toHaveLength(3);
  });
  test.each([
    ['a sub-concept that leaves a small part out', (c) => { c.subConcepts.pop(); }],
    ['a small part in two sub-concepts', (c) => { c.subConcepts[0].microSkillIds.push(c.subConcepts[1].microSkillIds[0]); }],
    ['a sub-concept with another skill\'s id', (c) => { c.subConcepts[0].id = 'math.other.x'; }],
    ['no objective text', (c) => { c.microSkills[0].objectives[0].text = ' '; }],
    ['the same objective id twice', (c) => { c.microSkills[0].objectives.push(c.microSkills[0].objectives[0]); }],
    ['an empty list of objectives', (c) => { c.microSkills[0].objectives = []; }],
    ['sub-concepts that are not a list', (c) => { c.subConcepts = 'x'; }],
  ])('a skill with %s', (_name, spoil) => {
    const s = clone(map); spoil(s.concepts[0]);
    expect(checkSnapshot(s).length).toBeGreaterThan(0);
  });
  test.each([
    ['a choice whose answer is not there', (l) => { l.steps.find((s) => s.options).answer = 'z'; }],
    ['no practice', (l) => { l.steps = l.steps.filter((s) => s.type !== 'practice'); }],
    ['an impossible picture', (l) => { l.steps.find((s) => s.visual).visual = { kind: 'parts', total: 3, shaded: 5 }; }],
    ['four hints', (l) => { l.steps.find((s) => s.hints).hints = ['a', 'b', 'c', 'd']; }],
    ['another skill\'s small part', (l) => { l.microSkillId = 'add.compute'; }],
    ['an unknown step', (l) => { l.steps[0] = { type: 'video' }; }],
  ])('a lesson with %s', (_name, spoil) => {
    const l = clone(lessons[0]); spoil(l);
    expect(checkLesson(l, map.concepts).length).toBeGreaterThan(0);
  });
});
test('versions go up by one', () => expect(bump('1.0.9')).toBe('1.0.10'));
