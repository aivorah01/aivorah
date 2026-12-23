// How often do the mastery rules get a student wrong? Made-up students whose
// real ability is known take made-up checks, and the real rules
// (domain/mastery.js with data/mastery-config.json) judge them.
//   npm run benchmark:mastery
// Always the same result for the same settings. It tests the rules, not real
// children: how real children answer may differ from these assumptions.
const { computeMastery } = require('../domain/mastery');
const config = require('../data/mastery-config.json');
const { blueprints } = require('../data/blueprints.json');

const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2026, 0, 1);
const GUESS = 0.25; // a choice question can be guessed

// knows: how often the student can really do it. hint: how often they need a hint for it.
const same = (p) => ({ accuracy: p, conceptual: p, application: p, reasoning: p });
const KINDS = [
  { id: 'strong', title: 'Strong student', hasSkill: true, knows: same(0.95), hint: 0.02 },
  { id: 'good', title: 'Good student with small slips', hasSkill: true, knows: same(0.88), hint: 0.05 },
  { id: 'nearly', title: 'Nearly there', hasSkill: false, knows: same(0.7), hint: 0.15 },
  { id: 'steps_only', title: 'Follows the steps without understanding', hasSkill: false, knows: { accuracy: 0.95, conceptual: 0.35, application: 0.5, reasoning: 0.3 }, hint: 0.05 },
  { id: 'needs_hints', title: 'Right only with hints', hasSkill: false, knows: same(0.92), hint: 0.7 },
  { id: 'guesses', title: 'Guesses', hasSkill: false, knows: same(0.05), hint: 0.1 },
];

const random = (seed) => { let a = seed; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const share = (count, outOf) => ({ count, outOf, rate: outOf ? Math.round((count / outOf) * 1000) / 1000 : null });

/** One check, with the same mix of questions as the real plan. */
function takeCheck({ knows, hint }, purpose, session, at, rnd) {
  const { slots, hintsAllowed } = blueprints[purpose];
  const rows = [];
  const add = (dimension, { choice = false, unfamiliar = false, teacher = false } = {}) => {
    const hinted = hintsAllowed && rnd() < hint;
    const can = rnd() < knows[dimension] || (choice && rnd() < GUESS);
    rows.push({
      itemId: `${session}-${rows.length}`, sessionId: `s${session}`, purpose, dimension, unfamiliar, prompted: teacher && hinted,
      source: teacher ? 'teacher' : 'objective', score: can ? 1 : teacher && rnd() < 0.5 ? 0.5 : 0, hintsUsed: hinted ? 1 : 0, at: new Date(at).toISOString(),
    });
  };
  for (let i = 0; i < slots.accuracy; i += 1) add('accuracy');
  for (let i = 0; i < slots.conceptual; i += 1) add('conceptual', { choice: true });
  for (let i = 0; i < slots.application; i += 1) add('application');
  for (let i = 0; i < slots.applicationUnfamiliar; i += 1) add('application', { unfamiliar: true });
  for (let i = 0; i < slots.reasoning; i += 1) add('reasoning', { choice: true });
  for (let i = 0; i < slots.explain; i += 1) add('reasoning', { teacher: true });
  return rows;
}

function afterChecks(students, checks, seed) {
  const kinds = KINDS.map((kind, k) => {
    const count = { strong: 0, notYet: 0, notEnough: 0 };
    for (let i = 0; i < students; i += 1) {
      const rnd = random(seed + k * 100_000 + i);
      const evidence = Array.from({ length: checks }, (_, c) => takeCheck(kind, c ? 'check' : 'diagnostic', c, START + c * DAY, rnd)).flat();
      const { state } = computeMastery(evidence, config, new Date(START + checks * DAY));
      count[state === 'provisional_mastery' ? 'strong' : state === 'insufficient_evidence' ? 'notEnough' : 'notYet'] += 1;
    }
    return { id: kind.id, title: kind.title, hasSkill: kind.hasSkill, students, ...count };
  });
  const total = (list, key) => list.reduce((n, x) => n + x[key], 0);
  const [able, unable] = [kinds.filter((x) => x.hasSkill), kinds.filter((x) => !x.hasSkill)];
  return {
    checks, kinds,
    falseMastery: share(total(unable, 'strong'), total(unable, 'students')), // called strong, but is not
    falseFailure: share(total(able, 'notYet'), total(able, 'students')), // called not yet, but is strong
    notEnoughEvidence: share(total(kinds, 'notEnough'), total(kinds, 'students')),
  };
}

/** Strong students come back a week later: some still know it, some forgot. */
function memoryCheck(students, seed) {
  const strong = Array.from({ length: 2 }, (_, c) => takeCheck({ knows: same(1), hint: 0 }, c ? 'check' : 'diagnostic', c, START + c * DAY, () => 0)).flat();
  const at = START + (2 + config.retention.delayDays) * DAY;
  const passed = (p, from) => Array.from({ length: students }, (_, i) => computeMastery([...strong, ...takeCheck({ knows: same(p), hint: 0 }, 'retention', 9, at, random(from + i))], config, new Date(at)).state === 'retained_mastery').filter(Boolean).length;
  const [remembers, forgot] = [passed(0.92, seed + 900_000), passed(0.35, seed + 950_000)];
  return { stillKnowsButFailed: share(students - remembers, students), forgotButPassed: share(forgot, students) };
}

function run({ students = 1000, seed = 20261223 } = {}) {
  return {
    config: config.version, seed,
    note: 'Made-up students with a known ability, judged by the real rules. It assumes that a teacher scored every written answer. It shows how the rules behave, not how real children do.',
    afterChecks: [2, 3, 4].map((n) => afterChecks(students, n, seed)), memoryCheck: memoryCheck(students, seed),
  };
}

if (require.main === module) console.log(JSON.stringify(run(), null, 2));
module.exports = { run };
