const test = require('node:test');
const assert = require('node:assert/strict');
const { shownStreak } = require('../shared/streak');
const { viewRole } = require('../shared/viewRole');
const { withParentSchool } = require('../shared/parentSchool');
const { isTestAccount } = require('../shared/testAccounts');
const { keepSingleAnswer, askedCount } = require('../assignments-service/services/quizCheck');

const now = new Date('2026-12-30T10:00:00Z');

test('streak: today counts at once, a missed day resets it', () => {
  assert.equal(shownStreak({ current_streak: 0, last_active_date: '2026-12-30', today_study_minutes: 4 }, now), 1);
  assert.equal(shownStreak({ current_streak: 3, last_active_date: '2026-12-30', today_xp: 10 }, now), 4);
  assert.equal(shownStreak({ current_streak: 3, last_active_date: '2026-12-30' }, now), 3);
  assert.equal(shownStreak({ current_streak: 3, last_active_date: '2026-12-29', today_study_minutes: 9 }, now), 4);
  assert.equal(shownStreak({ current_streak: 9, last_active_date: '2026-12-28', today_study_minutes: 9 }, now), 0);
  assert.equal(shownStreak(null, now), 0);
});

test('only staff can ask for the parent view', () => {
  assert.equal(viewRole({ role: 'teacher' }, { as: 'parent' }), 'parent');
  assert.equal(viewRole({ role: 'teacher' }, {}), 'teacher');
  assert.equal(viewRole({ role: 'student' }, { as: 'parent' }), 'student');
  assert.equal(viewRole({ role: 'parent' }, { as: 'teacher' }), 'parent');
});

test('a parent without a school gets the school of a linked child', async () => {
  const rows = { parent_children: [{ child_id: 'c1' }], users: [{ school_id: 's1' }] };
  const db = { from: (t) => { const q = { select: () => q, eq: () => q, in: () => q, then: (f) => Promise.resolve({ data: rows[t] }).then(f) }; return q; } };
  assert.equal((await withParentSchool(db, { role: 'parent', email: 'p@x.in', school_id: null })).school_id, 's1');
  assert.equal((await withParentSchool(db, { role: 'parent', email: 'p@x.in', school_id: 's9' })).school_id, 's9');
  assert.equal((await withParentSchool(db, { role: 'teacher', email: 't@x.in', school_id: null })).school_id, null);
});

test('pretend accounts are found by name, real names are not', () => {
  assert.equal(isTestAccount({ name: 'Test Student' }), true);
  assert.equal(isTestAccount({ name: 'Fourteen YearOld' }), true);
  assert.equal(isTestAccount({ name: 'Testa Rossa', email: 'a@school.in' }), false);
});

test('quiz check drops questions with two right answers or a wrong key', async () => {
  const qs = [
    { question: '2+2?', options: ['4', '5'], correct: '4' },
    { question: 'Which is even?', options: ['2', '4'], correct: '2' },
    { question: '3+3?', options: ['6', '7'], correct: '7' },
  ];
  const reply = JSON.stringify({ checks: [{ i: 0, right: [0] }, { i: 1, right: [0, 1] }, { i: 2, right: [0] }] });
  assert.deepEqual((await keepSingleAnswer(qs, {}, async () => reply)).map((q) => q.question), ['2+2?']);
  assert.equal((await keepSingleAnswer(qs, {}, async () => { throw new Error('busy'); })).length, 3);
});

test('the number of questions in the parent\'s own words wins', () => {
  assert.equal(askedCount('3 easy questions on fractions'), 3);
  assert.equal(askedCount('practice for grade 8 fractions'), null);
});
