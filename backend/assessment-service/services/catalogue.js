// What can be checked: concepts from the Content Engine (a versioned file is the
// copy used until it answers) and approved questions from the question bank.
const supabase = require('./supabase');
const { must } = require('./errors');
const { allRows } = require('./access');
const { log } = require('../middleware/context');
const { checkContent } = require('../domain/contracts');
const { validateConfig } = require('../domain/mastery');
const content = require('../data/content-snapshot.json');
const blueprints = require('../data/blueprints.json');
const config = validateConfig(require('../data/mastery-config.json'));

const problems = checkContent(content);
if (problems.length) throw new Error(`Content snapshot is not valid: ${problems.join('; ')}`);

const conceptById = new Map(content.concepts.map((c) => [c.id, c]));

/**
 * Takes over the Content Engine's published skill map. A map that is not valid,
 * or that drops a skill or micro-skill the questions use, is refused and the
 * last good one stays in use.
 */
async function refreshContent() {
  if (!process.env.CONTENT_ENGINE_URL) return false;
  try {
    const res = await fetch(`${process.env.CONTENT_ENGINE_URL}/v1/content`, { redirect: 'error', signal: AbortSignal.timeout(6000), headers: { 'x-engine-token': process.env.ENGINE_SERVICE_TOKEN || '' } });
    if (!res.ok) throw new Error(`status_${res.status}`);
    const next = await res.json();
    const bad = checkContent(next);
    const has = new Map(bad.length ? [] : next.concepts.map((c) => [c.id, new Set(c.microSkills.map((m) => m.id))]));
    if (!bad.length && content.concepts.some((c) => !has.has(c.id) || c.microSkills.some((m) => !has.get(c.id).has(m.id)))) bad.push('a skill in use is missing');
    if (bad.length) throw new Error(`not_valid: ${bad.join('; ')}`);
    if (next.version !== content.version) log('info', { event: 'content_updated', from: content.version, to: next.version });
    Object.assign(content, next); // same object, so every reader sees the new map
    conceptById.clear();
    for (const c of content.concepts) conceptById.set(c.id, c);
    return true;
  } catch (err) {
    log('error', { event: 'content_not_updated', why: String(err.message).slice(0, 200) });
    return false;
  }
}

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

module.exports = { refreshContent, content, conceptById, conceptsForGrade, blueprints, config, approvedItems, readyConcepts, itemsByRef, toItem };
