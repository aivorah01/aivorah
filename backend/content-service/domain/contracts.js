// What the Content Engine will and will not publish. Pure functions.
const CONTRACT = 'content.v1';
const LESSON_KINDS = ['idea', 'see_it', 'worked', 'less_help', 'use_it'];
const ANSWER_TYPES = ['number', 'choice', 'fraction', 'remainder'];
const SOURCE_TYPES = ['proposed', 'source_extracted'];

const isText = (v, max = 600) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const problem = (list, ok, text) => { if (!ok) list.push(text); };
const count = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;

/** Finds unknown prerequisites and loops. edges: [{ conceptId, prerequisiteId }] */
function checkGraph(conceptIds, edges) {
  const bad = [];
  const known = new Set(conceptIds);
  const next = new Map(conceptIds.map((id) => [id, []]));
  for (const e of edges) {
    if (!known.has(e.conceptId)) bad.push(`unknown concept ${e.conceptId}`);
    else if (!known.has(e.prerequisiteId)) bad.push(`concept ${e.conceptId}: unknown prerequisite ${e.prerequisiteId}`);
    else next.get(e.conceptId).push(e.prerequisiteId);
  }
  const state = new Map();
  const loops = (id) => {
    if (state.get(id) === 'open') return true;
    if (state.has(id)) return false;
    state.set(id, 'open');
    const found = next.get(id).some(loops);
    state.set(id, 'done');
    return found;
  };
  if (conceptIds.some(loops)) bad.push('prerequisites form a loop');
  return bad;
}

/**
 * Sub-concepts group a skill's small parts; learning objectives say what a
 * student can do after each part. Maps published before 1.1.0 have neither.
 */
function checkDetail(c, seen) {
  const bad = [];
  const once = (id, ok) => { problem(bad, ok && !seen.has(id), `concept ${c.id}: bad or repeated id ${id}`); seen.add(id); };
  const parts = Array.isArray(c.microSkills) ? c.microSkills : [];
  if (c.subConcepts !== undefined) {
    const subs = Array.isArray(c.subConcepts) ? c.subConcepts : [];
    for (const x of subs) {
      once(x?.id, typeof x?.id === 'string' && x.id.startsWith(`${c.id}.`));
      problem(bad, isText(x?.title, 80) && Array.isArray(x?.microSkillIds) && x.microSkillIds.length > 0, `concept ${c.id}: a sub-concept needs a title and at least one micro-skill`);
    }
    const grouped = subs.flatMap((x) => (Array.isArray(x?.microSkillIds) ? x.microSkillIds : []));
    problem(bad, grouped.length === parts.length && parts.every((m) => grouped.includes(m.id)), `concept ${c.id}: every micro-skill belongs to exactly one sub-concept`);
  }
  for (const m of parts) {
    if (m.objectives === undefined) continue;
    problem(bad, Array.isArray(m.objectives) && m.objectives.length > 0, `micro-skill ${m.id}: at least one learning objective`);
    for (const o of Array.isArray(m.objectives) ? m.objectives : []) {
      once(o?.id, typeof o?.id === 'string' && o.id.startsWith(`${m.id}.`));
      problem(bad, isText(o?.text, 200), `micro-skill ${m.id}: a learning objective has no text`);
    }
  }
  return bad;
}

function checkSnapshot(s) {
  const bad = [];
  const seen = new Set();
  problem(bad, s?.contract === CONTRACT, `contract must be ${CONTRACT}`);
  problem(bad, /^\d+\.\d+\.\d+$/.test(s?.version || ''), 'version must look like 1.2.3');
  problem(bad, isText(s?.provenance) && isText(s?.reviewStatus), 'provenance and reviewStatus are required');
  const concepts = Array.isArray(s?.concepts) ? s.concepts : [];
  problem(bad, concepts.length > 0, 'concepts are required');
  problem(bad, new Set(concepts.map((c) => c.id)).size === concepts.length, 'concept ids must be different');
  for (const c of concepts) {
    problem(bad, /^[a-z0-9]+(?:[.-][a-z0-9]+)+$/.test(c.id || ''), `concept ${c.id}: bad id`);
    problem(bad, isText(c.slug) && isText(c.title) && isText(c.subject) && isText(c.description), `concept ${c.id}: slug, title, subject and description are required`);
    problem(bad, Array.isArray(c.grades) && c.grades.length > 0 && c.grades.every((g) => Number.isInteger(g) && g >= 1 && g <= 12), `concept ${c.id}: grades are required`);
    problem(bad, Array.isArray(c.microSkills) && c.microSkills.length > 0 && c.microSkills.every((m) => isText(m.id) && isText(m.title)), `concept ${c.id}: micro-skills are required`);
    bad.push(...checkDetail(c, seen));
  }
  return [...bad, ...checkGraph(concepts.map((c) => c.id), concepts.flatMap((c) => (c.prerequisites || []).map((p) => ({ conceptId: c.id, prerequisiteId: p }))))];
}

const VISUALS = {
  blocks: (v) => count(v.hundreds, 9) && count(v.tens, 9) && count(v.ones, 19),
  groups: (v) => count(v.groups, 10) && v.groups > 0 && count(v.size, 12) && count(v.left, 20),
  array: (v) => count(v.rows, 10) && v.rows > 0 && count(v.cols, 12) && v.cols > 0,
  parts: (v) => count(v.total, 12) && v.total > 0 && count(v.shaded, v.total),
  equation: (v) => isText(v.text, 60),
};
const ANSWERS = {
  number: (p) => /^\d{1,7}$/.test(p.answer),
  fraction: (p) => /^\d{1,3}\/[1-9]\d{0,2}$/.test(p.answer),
  remainder: (p) => /^\d{1,4} remainder \d{1,3}$/.test(p.answer),
  choice: (p) => Array.isArray(p.options) && p.options.length >= 2 && p.options.length <= 4 && p.options.every((o) => isText(o.id, 5) && isText(o.text, 200))
    && new Set(p.options.map((o) => o.text)).size === p.options.length && p.options.some((o) => o.id === p.answer),
};

function checkLesson(l, concepts) {
  const bad = [];
  const concept = concepts.find((c) => c.id === l?.conceptId);
  problem(bad, /^[a-z0-9-]{3,60}$/.test(l?.id || ''), 'bad lesson id');
  problem(bad, Number.isInteger(l?.version) && l.version > 0, 'bad version');
  problem(bad, !!concept, 'unknown concept');
  problem(bad, !!concept?.microSkills.some((m) => m.id === l.microSkillId), 'unknown micro-skill');
  problem(bad, LESSON_KINDS.includes(l?.kind), 'unknown lesson kind');
  problem(bad, isText(l?.title, 80) && isText(l?.goal, 200) && isText(l?.provenance), 'title, goal and source are required');
  const steps = Array.isArray(l?.steps) ? l.steps : [];
  problem(bad, steps.length > 0 && steps.length <= 12, 'a lesson has 1 to 12 steps');
  const practice = steps.filter((s) => s?.type === 'practice');
  problem(bad, practice.length > 0, 'a lesson needs at least one practice question');
  problem(bad, new Set(practice.map((p) => p.id)).size === practice.length, 'practice ids must be different');
  steps.forEach((s, i) => {
    const at = `step ${i + 1}`;
    if (s?.type === 'say') problem(bad, isText(s.text), `${at}: text is missing`);
    else if (s?.type === 'see') problem(bad, isText(s.text) && Object.hasOwn(VISUALS, s.visual?.kind || '') && VISUALS[s.visual.kind](s.visual), `${at}: the picture is not valid`);
    else if (s?.type === 'example') problem(bad, isText(s.question) && Array.isArray(s.lines) && s.lines.length > 0 && s.lines.every((x) => isText(x)) && isText(s.answer, 60), `${at}: the example is not complete`);
    else if (s?.type === 'practice') {
      problem(bad, /^[a-z0-9]{1,10}$/.test(s.id || '') && isText(s.prompt) && isText(s.solution), `${at}: the question or its solution is missing`);
      problem(bad, ANSWER_TYPES.includes(s.answerType) && ANSWERS[s.answerType](s), `${at}: the answer is not valid`);
      problem(bad, Array.isArray(s.hints) && s.hints.length <= 3 && s.hints.every((h) => isText(h)), `${at}: at most three hints`);
    } else bad.push(`${at}: unknown step`);
  });
  return bad;
}

const bump = (version) => { const [a, b, c] = version.split('.').map(Number); return `${a}.${b}.${c + 1}`; };

module.exports = { CONTRACT, LESSON_KINDS, SOURCE_TYPES, checkGraph, checkSnapshot, checkLesson, bump, isText };
