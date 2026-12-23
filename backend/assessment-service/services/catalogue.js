// What can be checked: concepts from the Content contract (a versioned file
// until a Content Engine exists) and approved questions from the question bank.
const supabase = require('./supabase');
const { must } = require('./errors');
const { allRows } = require('./access');
const { checkContent } = require('../domain/contracts');
const { validateConfig } = require('../domain/mastery');
const content = require('../data/content-snapshot.json');
const blueprints = require('../data/blueprints.json');
const config = validateConfig(require('../data/mastery-config.json'));

const problems = checkContent(content);
if (problems.length) throw new Error(`Content snapshot is not valid: ${problems.join('; ')}`);

const conceptById = new Map(content.concepts.map((c) => [c.id, c]));

/** "Grade 3", "3" and "Class 3" are all 3. */
const gradeNumber = (grade) => Number(String(grade || '').match(/\d+/)?.[0]) || null;
const conceptsForGrade = (grade) => content.concepts.filter((c) => c.grades.includes(gradeNumber(grade)));

const toItem = (r) => ({
  itemId: r.item_id, version: r.version, conceptId: r.concept_id, microSkillId: r.micro_skill_id, type: r.type, dimension: r.dimension,
  unfamiliar: r.unfamiliar, difficulty: r.difficulty, prompt: r.prompt, options: r.options, answer: r.answer, hints: r.hints,
  misconceptions: r.misconceptions, solution: r.solution, provenance: r.provenance, reviewStatus: r.review_status,
  reviewedAt: r.reviewed_at,
});

async function approvedItems(conceptId) {
  return (await allRows(() => supabase.from('assessment_items').select('*').eq('concept_id', conceptId).eq('review_status', 'approved').order('item_id'))).map(toItem);
}

/** Concepts with enough approved questions for a first check. */
async function readyConcepts() {
  const rows = await allRows(() => supabase.from('assessment_items').select('item_id, concept_id').eq('review_status', 'approved').order('item_id'));
  const counts = new Map();
  for (const r of rows) counts.set(r.concept_id, (counts.get(r.concept_id) || 0) + 1);
  return new Set([...counts].filter(([, n]) => n >= blueprints.blueprints.diagnostic.minItems).map(([id]) => id));
}

/** The exact versions a session used, whatever their status is now. */
async function itemsByRef(refs) {
  if (!refs.length) return [];
  const rows = must(await supabase.from('assessment_items').select('*').in('item_id', refs.map((r) => r.itemId)));
  const byRef = new Map(rows.map((r) => [`${r.item_id}@${r.version}`, toItem(r)]));
  return refs.map((r) => byRef.get(`${r.itemId}@${r.version}`)).filter(Boolean);
}

module.exports = { content, conceptById, conceptsForGrade, blueprints, config, approvedItems, readyConcepts, itemsByRef, toItem };
