// The saved report must be what the code gives today.
const report = require('../../data/benchmark-report.json');
const { cases, version } = require('../../data/benchmark-cases.json');
const { rules } = require('../../llm/providers');
const { run } = require('../../scripts/benchmark');
const mastery = require('../../scripts/mastery-benchmark');

test('the saved results of the rules reader are up to date (npm run benchmark -- --save)', async () => {
  const { latencyMs, ...now } = await run(rules());
  const { latencyMs: _old, ranOn, ...saved } = report.runs.find((r) => r.model === rules().modelId);
  expect(report.benchmark).toBe(version);
  expect(saved).toEqual(now);
});
test('the saved results of the mastery rules are up to date', () => expect(mastery.run()).toEqual(report.mastery));

test.each(report.runs.map((r) => [`${r.model} ${r.note || ''}`, r]))('the counts of %s fit together', (_name, r) => {
  const o = r.outcomes;
  const read = r.cases - r.notAnswered;
  expect(r.cases).toBe(cases.length);
  expect(Object.values(o).reduce((a, b) => a + b, 0)).toBe(read);
  expect(r.accuracy).toMatchObject({ count: o.found + o.rightlyNone, outOf: read });
  expect(r.misconceptions.recall).toMatchObject({ count: o.found, outOf: o.found + o.namedAnother + o.missed });
  expect(r.misconceptions.precision).toMatchObject({ count: o.found, outOf: o.found + o.namedAnother + o.falseAlarm });
});
test('the mastery rules never call a guessing student strong', () => {
  for (const a of report.mastery.afterChecks) {
    expect(a.kinds.find((k) => k.id === 'guesses').strong).toBe(0);
    for (const k of a.kinds) expect(k.strong + k.notYet + k.notEnough).toBe(k.students);
  }
});
