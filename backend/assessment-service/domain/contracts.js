// Checks what crosses the engine's borders: the content it reads, the question
// bank it loads and the mastery results it gives out.
const { STATES, DIMENSIONS } = require('./mastery');
const { OBJECTIVE_TYPES, evaluate } = require('./evaluators');

const problem = (list, ok, text) => { if (!ok) list.push(text); };
const isText = (v) => typeof v === 'string' && v.trim().length > 0;

function checkContent(snapshot) {
  const bad = [];
  problem(bad, snapshot?.contract === 'content.v1', 'contract must be content.v1');
  problem(bad, isText(snapshot?.version) && isText(snapshot?.provenance) && isText(snapshot?.reviewStatus), 'version, provenance and reviewStatus are required');
  const concepts = Array.isArray(snapshot?.concepts) ? snapshot.concepts : [];
  problem(bad, concepts.length > 0, 'concepts are required');
  const ids = new Set();
  for (const c of concepts) {
    problem(bad, isText(c.id) && isText(c.slug) && isText(c.title) && isText(c.subject), `concept ${c.id}: id, slug, title and subject are required`);
    problem(bad, Array.isArray(c.grades) && c.grades.length && c.grades.every(Number.isInteger), `concept ${c.id}: grades are required`);
    problem(bad, Array.isArray(c.microSkills) && c.microSkills.length > 0, `concept ${c.id}: microSkills are required`);
    problem(bad, !ids.has(c.id), `concept ${c.id}: duplicate id`);
    ids.add(c.id);
  }
  const next = new Map(concepts.map((c) => [c.id, c.prerequisites || []]));
  for (const [id, list] of next) for (const p of list) problem(bad, next.has(p), `concept ${id}: unknown prerequisite ${p}`);
  const state = new Map();
  const loops = (id) => {
    if (state.get(id) === 'open') return true;
    if (state.has(id)) return false;
    state.set(id, 'open');
    const found = (next.get(id) || []).some(loops);
    state.set(id, 'done');
    return found;
  };
  problem(bad, ![...next.keys()].some(loops), 'prerequisites form a loop');
  return bad;
}

const DIMENSION_OF_ITEM = ['accuracy', 'conceptual', 'application', 'reasoning'];
function checkItem(item, content, misconceptions) {
  const bad = [];
  const concept = content.concepts.find((c) => c.id === item.conceptId);
  problem(bad, /^[a-z0-9_.-]{3,80}$/.test(item.itemId || ''), 'bad item id');
  problem(bad, Number.isInteger(item.version) && item.version > 0, 'bad version');
  problem(bad, !!concept, 'unknown concept');
  problem(bad, concept?.microSkills.some((m) => m.id === item.microSkillId), 'unknown micro-skill');
  problem(bad, isText(item.prompt) && item.prompt.length <= 600, 'the question text is missing or too long');
  problem(bad, isText(item.solution), 'the worked answer is missing');
  problem(bad, isText(item.provenance), 'the source is missing');
  problem(bad, DIMENSION_OF_ITEM.includes(item.dimension), 'unknown dimension');
  problem(bad, Array.isArray(item.hints) && item.hints.length <= 2 && item.hints.every(isText), 'at most two hints');
  for (const id of Object.values(item.misconceptions || {})) problem(bad, misconceptions.has(id), `unknown misconception ${id}`);
  if (item.type === 'explain') { problem(bad, item.dimension === 'reasoning', 'an explanation question must be reasoning'); return bad; }
  if (!OBJECTIVE_TYPES.includes(item.type)) { bad.push('unknown question type'); return bad; }
  if (item.type === 'mcq') {
    const texts = (item.options || []).map((o) => o.text);
    problem(bad, texts.length >= 2 && new Set(texts).size === texts.length && texts.every(isText), 'options must be different and not empty');
    problem(bad, (item.options || []).some((o) => o.id === item.answer?.optionId), 'the right option is missing');
    return bad;
  }
  try {
    const key = item.type === 'division' ? `${item.answer.quotient} remainder ${item.answer.remainder}` : item.type === 'unit' ? `${item.answer.value} ${item.answer.unit}` : item.answer.value;
    problem(bad, evaluate(item, String(key)).verdict === 'correct', 'the answer key does not mark itself correct');
  } catch { bad.push('the answer key cannot be read'); }
  return bad;
}

function checkMastery(m) {
  const bad = [];
  problem(bad, STATES.includes(m?.state), `unknown mastery state ${m?.state}`);
  problem(bad, typeof m?.provisional === 'boolean' && typeof m?.sufficient === 'boolean', 'provisional and sufficient are required');
  problem(bad, m?.overall === null || (m?.overall >= 0 && m?.overall <= 1), 'overall must be null or 0 to 1');
  for (const d of DIMENSIONS) { const v = m?.scores?.[d]; problem(bad, v === null || (v >= 0 && v <= 1), `score ${d} must be null or 0 to 1`); }
  problem(bad, isText(m?.configVersion), 'configVersion is required');
  return bad;
}

module.exports = { checkContent, checkItem, checkMastery };
