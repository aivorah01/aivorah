// Reads and publishes content: the skill map (one immutable release per
// version), lessons, and the chapters that skills are linked to.
const supabase = require('./supabase');
const { ApiError, must } = require('./errors');
const { checkSnapshot, checkLesson, bump, isText, SOURCE_TYPES } = require('../domain/contracts');

const DUPLICATE = '23505';
const LESSON_META = 'lesson_id, version, concept_id, micro_skill_id, kind, title, goal, review_status';

async function activeRelease() {
  const row = must(await supabase.from('content_releases').select('*').eq('status', 'active').maybeSingle());
  if (!row) throw new ApiError(503, 'no_content', 'No skill map has been published yet.');
  return { ...row.snapshot, version: row.version, reviewStatus: row.review_status };
}

const meta = (r) => ({ id: r.lesson_id, version: r.version, conceptId: r.concept_id, microSkillId: r.micro_skill_id, kind: r.kind, title: r.title, goal: r.goal });
const full = (r) => ({ ...meta(r), steps: r.steps, provenance: r.provenance, reviewStatus: r.review_status, reviewedAt: r.reviewed_at });

async function lessons({ conceptId } = {}) {
  let query = supabase.from('content_lessons').select(LESSON_META).eq('review_status', 'approved');
  if (conceptId) query = query.eq('concept_id', conceptId);
  return must(await query.order('lesson_id')).map(meta);
}

/** The approved version, or an exact version that was approved once (a lesson someone is still in). */
async function lesson(id, version) {
  let query = supabase.from('content_lessons').select('*').eq('lesson_id', id);
  query = version ? query.eq('version', version).in('review_status', ['approved', 'retired']) : query.eq('review_status', 'approved');
  const row = must(await query.maybeSingle());
  if (!row) throw new ApiError(404, 'lesson_not_found', 'This lesson was not found.');
  return full(row);
}

async function chapters({ all = false } = {}) {
  let query = supabase.from('content_chapters').select('*');
  if (!all) query = query.eq('review_status', 'approved');
  const rows = must(await query.order('board').order('grade').order('title'));
  const links = rows.length ? must(await supabase.from('content_chapter_concepts').select('chapter_id, concept_id').in('chapter_id', rows.map((r) => r.id))) : [];
  return rows.map((r) => ({
    id: r.id, board: r.board, grade: r.grade, subject: r.subject, title: r.title, source: r.source, sourceType: r.source_type, reviewStatus: r.review_status,
    conceptIds: links.filter((l) => l.chapter_id === r.id).map((l) => l.concept_id),
  }));
}

async function concept(id) {
  const [content, list, all] = await Promise.all([activeRelease(), lessons({ conceptId: id }), chapters()]);
  const found = content.concepts.find((c) => c.id === id);
  if (!found) throw new ApiError(404, 'concept_not_found', 'This skill was not found.');
  return {
    ...found, contentVersion: content.version, lessons: list, chapters: all.filter((c) => c.conceptIds.includes(id)),
    unlocks: content.concepts.filter((c) => c.prerequisites.includes(id)).map((c) => c.id),
  };
}

// -------------------------------------------------------------------- admin
const audit = async (actor, action, details, correlationId) => must(await supabase.from('content_audit').insert({ actor_id: actor.id, action, details, correlation_id: correlationId }));

async function overview() {
  const [content, rows, links, releases] = await Promise.all([
    activeRelease(), supabase.from('content_lessons').select('*').order('lesson_id').order('version').then(must), chapters({ all: true }),
    supabase.from('content_releases').select('version, status, review_status, created_at').order('created_at', { ascending: false }).then(must),
  ]);
  const approved = rows.filter((r) => r.review_status === 'approved');
  const linked = new Set(links.filter((c) => c.reviewStatus === 'approved').flatMap((c) => c.conceptIds));
  const parts = content.concepts.flatMap((c) => c.microSkills);
  const micro = parts.map((m) => m.id);
  return {
    content, lessons: rows.map(full), chapters: links, releases: releases.map((r) => ({ version: r.version, status: r.status, reviewStatus: r.review_status, createdAt: r.created_at })),
    coverage: {
      concepts: content.concepts.length, withChapter: content.concepts.filter((c) => linked.has(c.id)).length,
      subConcepts: content.concepts.flatMap((c) => c.subConcepts || []).length, objectives: parts.flatMap((m) => m.objectives || []).length,
      microSkills: micro.length, microSkillsWithLesson: micro.filter((m) => approved.some((r) => r.micro_skill_id === m)).length,
      lessons: new Set(rows.map((r) => r.lesson_id)).size, lessonsApproved: approved.length,
    },
  };
}

async function reviewLessons(actor, { lessons: refs, status }, correlationId) {
  const valid = Array.isArray(refs) && refs.length > 0 && refs.length <= 100 && refs.every((r) => typeof r?.id === 'string' && Number.isInteger(r.version));
  if (!valid || !['approved', 'rejected', 'retired'].includes(status) || new Set(refs.map((r) => r.id)).size !== refs.length) throw new ApiError(400, 'bad_request', 'Choose lessons and a decision.');
  return must(await supabase.rpc('content_review_lessons', { p_lessons: refs.map((r) => ({ id: r.id, version: r.version })), p_status: status, p_actor: actor.id, p_correlation: correlationId }));
}

/** A corrected lesson is a new version. The one students are in never changes. */
async function addLesson(actor, body, correlationId) {
  const l = { id: body?.id, conceptId: body?.conceptId, microSkillId: body?.microSkillId, kind: body?.kind, title: body?.title, goal: body?.goal, steps: body?.steps, provenance: body?.provenance };
  const older = typeof l.id === 'string' ? must(await supabase.from('content_lessons').select('version').eq('lesson_id', l.id).order('version', { ascending: false }).limit(1)) : [];
  l.version = (older[0]?.version || 0) + 1;
  const problems = checkLesson(l, (await activeRelease()).concepts);
  if (problems.length) throw new ApiError(400, 'lesson_not_valid', 'This lesson is not ready to save.', { problems });
  const { error } = await supabase.from('content_lessons').insert({
    lesson_id: l.id, version: l.version, concept_id: l.conceptId, micro_skill_id: l.microSkillId, kind: l.kind, title: l.title, goal: l.goal,
    steps: l.steps, provenance: l.provenance, review_status: 'in_review',
  });
  if (error?.code === DUPLICATE) throw new ApiError(409, 'version_exists', 'Someone just saved this lesson. Please try again.');
  must({ error });
  await audit(actor, 'lesson_added', { id: l.id, version: l.version }, correlationId);
  return { id: l.id, version: l.version, reviewStatus: 'in_review' };
}

/** Publishes a new skill map. Skills already in use can change, but never disappear. */
async function publish(actor, body, correlationId) {
  const now = await activeRelease();
  const next = { contract: now.contract, version: bump(now.version), provenance: body?.provenance, reviewStatus: 'in_review', concepts: body?.concepts };
  const problems = checkSnapshot(next);
  if (!problems.length) {
    const has = new Map(next.concepts.map((c) => [c.id, new Set(c.microSkills.map((m) => m.id))]));
    for (const c of now.concepts) {
      if (!has.has(c.id)) problems.push(`concept ${c.id} is in use and cannot be removed`);
      else for (const m of c.microSkills) if (!has.get(c.id).has(m.id)) problems.push(`micro-skill ${m.id} is in use and cannot be removed`);
      // A map sent by an older tool must not quietly lose what is already there.
      const after = next.concepts.find((x) => x.id === c.id);
      if (c.subConcepts && after && !after.subConcepts) problems.push(`concept ${c.id} would lose its sub-concepts`);
      if (after && c.microSkills.some((m) => m.objectives && after.microSkills.some((x) => x.id === m.id && !x.objectives))) problems.push(`concept ${c.id} would lose its learning objectives`);
    }
  }
  if (problems.length) throw new ApiError(400, 'content_not_valid', 'This skill map cannot be published.', { problems });
  const { data, error } = await supabase.rpc('content_publish', { p_version: next.version, p_snapshot: next, p_actor: actor.id, p_correlation: correlationId });
  if (error?.code === DUPLICATE) throw new ApiError(409, 'version_exists', 'Someone just published a skill map. Please look again.');
  must({ data, error });
  return { version: next.version };
}

async function reviewRelease(actor, status, correlationId) {
  if (!['approved', 'in_review'].includes(status)) throw new ApiError(400, 'bad_request', 'Choose a decision.');
  const { version } = await activeRelease();
  must(await supabase.from('content_releases').update({ review_status: status }).eq('version', version));
  await audit(actor, `release_${status}`, { version }, correlationId);
  return { version, reviewStatus: status };
}

async function addChapter(actor, body, correlationId) {
  const b = body || {};
  const known = new Set((await activeRelease()).concepts.map((c) => c.id));
  const ids = Array.isArray(b.conceptIds) ? [...new Set(b.conceptIds)] : [];
  const ok = isText(b.board, 40) && Number.isInteger(b.grade) && b.grade >= 1 && b.grade <= 12 && isText(b.subject, 60) && isText(b.title, 160) && isText(b.source, 300)
    && SOURCE_TYPES.includes(b.sourceType) && ids.length > 0 && ids.every((id) => known.has(id));
  if (!ok) throw new ApiError(400, 'chapter_not_valid', 'Fill in the board, class, chapter, where it comes from, and at least one skill.');
  const { data, error } = await supabase.rpc('content_add_chapter', {
    p_chapter: { board: b.board.trim(), grade: b.grade, subject: b.subject.trim(), title: b.title.trim(), source: b.source.trim(), sourceType: b.sourceType, conceptIds: ids }, p_actor: actor.id, p_correlation: correlationId,
  });
  if (error?.code === DUPLICATE) throw new ApiError(409, 'chapter_exists', 'This chapter is already in the list.');
  return { id: must({ data, error }), reviewStatus: 'in_review' };
}

async function reviewChapter(actor, id, status, correlationId) {
  if (!/^[0-9a-f-]{36}$/i.test(id) || !['approved', 'rejected'].includes(status)) throw new ApiError(400, 'bad_request', 'Choose a decision.');
  const row = must(await supabase.from('content_chapters').update({ review_status: status, reviewed_by: actor.id, reviewed_at: new Date().toISOString() }).eq('id', id).select('id').maybeSingle());
  if (!row) throw new ApiError(404, 'chapter_not_found', 'This chapter was not found.');
  await audit(actor, `chapter_${status}`, { id }, correlationId);
  return { id, reviewStatus: status };
}

module.exports = { activeRelease, lessons, lesson, chapters, concept, overview, reviewLessons, addLesson, publish, reviewRelease, addChapter, reviewChapter };
