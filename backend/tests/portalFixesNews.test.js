// Weekly quiz order, news filter: fixes from the portal test of 30 December 2026.
const { test } = require('node:test');
const assert = require('node:assert');
const { mixOptions } = require('../world-and-you-service/current-affairs/services/quiz');
const { isSensitive } = require('../world-and-you-service/current-affairs/pipeline/select');

const row = (over = {}) => ({ id: 'q1', week_start: '2027-01-03', question_type: 'mcq', options: ['a1', 'b1', 'c1', 'd1'], correct_index: 0, ...over });

test('options are mixed the same way every time and the right answer follows', () => {
  const seen = new Set();
  for (let i = 0; i < 60; i += 1) {
    const r = row({ id: `q${i}` });
    const m = mixOptions(r);
    assert.deepEqual(mixOptions(r), m);
    assert.equal(m.options[m.correct_index], 'a1');
    seen.add(m.correct_index);
  }
  assert.equal(seen.size, 4);
});

test('earlier weeks, true/false and "all of the above" keep their order', () => {
  for (const r of [row({ week_start: '2026-12-27' }), row({ question_type: 'true_false', options: ['True', 'False'] }), row({ options: ['x', 'y', 'z', 'All of the above'] })]) {
    assert.deepEqual(mixOptions(r), r);
  }
});

test('party politics and religious disputes are filtered, ordinary news is not', () => {
  for (const t of ['State passes anti-conversion law', 'BJP names new party president', 'Opposition leaders walk out']) assert.equal(isSensitive(t), true, t);
  for (const t of ['ISRO launches new weather satellite', 'India and Japan sign a trade agreement', 'Farmers get a new drought-proof rice', 'Children visit the science congress in Pune']) assert.equal(isSensitive(t), false, t);
});
