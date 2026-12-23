const fs = require('fs');
const { items } = require('../../data/item-bank');
const content = require('../../data/content-snapshot.json');
const { blueprints } = require('../../data/blueprints.json');
const { byId } = require('../../domain/misconceptions');
const { checkContent, checkItem } = require('../../domain/contracts');
const { selectItems } = require('../../domain/selection');
const { evaluate } = require('../../domain/evaluators');
const { sql, FILE } = require('../../scripts/build-item-migration');

const copy = (v) => JSON.parse(JSON.stringify(v));

test('API-001: the content snapshot follows its contract; broken ones are refused', () => {
  expect(checkContent(content)).toEqual([]);
  const loop = copy(content);
  loop.concepts.find((c) => c.slug === 'place_value').prerequisites = ['math.fractions.equal-parts'];
  expect(checkContent(loop)).toContain('prerequisites form a loop');
  const dangling = copy(content);
  dangling.concepts[0].prerequisites = ['nope'];
  expect(checkContent(dangling)[0]).toMatch(/unknown prerequisite/);
  const twice = copy(content);
  twice.concepts.push(twice.concepts[0]);
  expect(checkContent(twice)[0]).toMatch(/duplicate id/);
  expect(checkContent({ ...content, contract: 'content.v2' })).toContain('contract must be content.v1');
});

test('every starter question is valid, unique, unreviewed and says where it came from', () => {
  expect(items).toHaveLength(160);
  for (const key of ['itemId', 'prompt']) expect(new Set(items.map((i) => i[key])).size).toBe(items.length);
  for (const i of items) {
    expect({ id: i.itemId, problems: checkItem(i, content, byId) }).toEqual({ id: i.itemId, problems: [] });
    expect(i.reviewStatus).toBe('in_review');
  }
});

test('answers mapped to a mix-up are really wrong answers', () => {
  for (const i of items.filter((x) => x.type !== 'explain')) for (const wrong of Object.keys(i.misconceptions)) expect(`${i.itemId} ${wrong} ${evaluate(i, wrong).verdict}`).not.toMatch(/ correct$| invalid$/);
});

test('hints do not give the final answer away', () => {
  for (const i of items.filter((x) => x.type === 'integer')) for (const h of i.hints) expect(`${i.itemId}: ${h}`).not.toMatch(new RegExp(`= ${i.answer.value}(?!\\d)`));
});

test('the question bank migration is up to date (npm run build:items)', () => expect(fs.readFileSync(FILE, 'utf8')).toBe(sql()));

test('a broken question is refused', () => {
  const base = items[0];
  const bad = (change) => checkItem({ ...copy(base), ...change }, content, byId);
  expect(bad({ microSkillId: 'x' })).toContain('unknown micro-skill');
  expect(bad({ answer: { value: 'lots' } })).toContain('the answer key does not mark itself correct');
  expect(bad({ type: 'poem' })).toContain('unknown question type');
  expect(bad({ misconceptions: { 1: 'nope' } })[0]).toMatch(/unknown misconception/);
});

describe('choosing questions', () => {
  const pool = items.filter((i) => i.conceptId === 'math.addition.regrouping');
  const pick = (lastSeen, purpose = 'check', seed = 's') => selectItems({ items: pool, lastSeen, blueprint: blueprints[purpose], seed, repeatAfterDays: 14, now: 100 * 86400000 });
  test('follows the plan and is repeatable', () => {
    const a = pick(new Map());
    expect(a.map((i) => i.itemId)).toEqual(pick(new Map()).map((i) => i.itemId));
    expect(a).toHaveLength(8);
    expect(a.filter((i) => i.unfamiliar)).toHaveLength(1);
    expect(a.at(-1).type).toBe('explain');
  });
  test('three rounds in a row never repeat a question; an old one may come back', () => {
    const seen = new Map();
    for (const purpose of ['diagnostic', 'check', 'retention']) for (const i of pick(seen, purpose)) { expect(seen.has(i.itemId)).toBe(false); seen.set(i.itemId, 99 * 86400000); }
    expect(pick(new Map(pool.map((i) => [i.itemId, 99 * 86400000])))).toBeNull();
    expect(pick(new Map(pool.map((i) => [i.itemId, 10 * 86400000])))).toHaveLength(8);
  });
});
