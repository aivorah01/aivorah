const fs = require('fs');
const { lessons } = require('../../data/lessons');
const map = require('../../data/skill-map.json');
const { checkLesson, checkSnapshot, checkGraph, bump, LESSON_KINDS } = require('../../domain/contracts');
const { sql, FILE } = require('../../scripts/build-lesson-migration');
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
});

describe('what is refused', () => {
  test('unknown prerequisites and loops', () => {
    expect(checkGraph(['a.b'], [{ conceptId: 'a.b', prerequisiteId: 'x.y' }])[0]).toMatch(/unknown prerequisite/);
    expect(checkGraph(['a.b', 'c.d'], [{ conceptId: 'a.b', prerequisiteId: 'c.d' }, { conceptId: 'c.d', prerequisiteId: 'a.b' }])).toContain('prerequisites form a loop');
    const s = clone(map); s.concepts[1].prerequisites = ['math.fractions.equal-parts'];
    expect(checkSnapshot(s)).toContain('prerequisites form a loop');
  });
  test('duplicate ids, a bad version and missing sources', () => {
    const s = clone(map); s.concepts.push(clone(s.concepts[0])); s.version = '1'; s.provenance = '';
    expect(checkSnapshot(s)).toHaveLength(3);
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
