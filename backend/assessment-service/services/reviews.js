// Teachers read written explanations. Their score is what counts; the
// automatic reading is only a suggestion shown next to the child's words.
const supabase = require('./supabase');
const { ApiError, must } = require('./errors');
const { visibleLearners, allRows, UUID } = require('./access');
const { itemsByRef, conceptById } = require('./catalogue');
const { refreshMastery, latest } = require('./evidence');
const { byId } = require('../domain/misconceptions');

const LIST_LIMIT = 50;

async function listReviews(actor) {
  const learners = new Map((await visibleLearners(actor)).map((l) => [l.id, l]));
  const waiting = [];
  const rows = await allRows(() => supabase.from('assessment_responses').select('*').eq('tenant_key', actor.tenantKey).eq('verdict', 'written').order('answered_at').order('id'));
  const mine = rows.filter((r) => learners.has(r.learner_id) && r.answer !== null);
  for (let i = 0; i < mine.length && waiting.length < LIST_LIMIT; i += 100) {
    const part = mine.slice(i, i + 100);
    const evals = must(await supabase.from('assessment_evaluations').select('*').in('response_id', part.map((r) => r.id)));
    for (const r of part) {
      const own = evals.filter((e) => e.response_id === r.id);
      if (!latest(own, 'teacher')) waiting.push({ row: r, advisory: latest(own, 'advisory') });
    }
  }
  const page = waiting.slice(0, LIST_LIMIT);
  const items = await itemsByRef([...new Map(page.map(({ row }) => [`${row.item_id}@${row.item_version}`, { itemId: row.item_id, version: row.item_version }])).values()]);
  return page.map(({ row, advisory }) => {
    const item = items.find((i) => i.itemId === row.item_id && i.version === row.item_version);
    const e = advisory?.evaluation;
    const mix = e?.misconception_hypotheses?.[0];
    return {
      id: row.id, learner: { id: row.learner_id, name: learners.get(row.learner_id).name },
      concept: conceptById.get(row.concept_id)?.title || row.concept_id, question: item?.prompt || '', solution: item?.solution || '',
      answer: row.answer, followUpAnswer: row.follow_up_answer, prompted: row.prompted, answeredAt: row.answered_at,
      suggestion: e ? {
        status: e.evaluation_status, score: e.rubric_scores.explanation_reasoning ?? null, reason: e.abstain_reason || null, evidence: e.evidence,
        misconception: mix ? { id: mix.misconception_id, title: byId.get(mix.misconception_id)?.title || '', confidence: mix.confidence } : null,
      } : null,
    };
  });
}

async function saveReview(actor, responseId, body) {
  const score = body?.score;
  if (![0, 0.5, 1, null].includes(score)) throw new ApiError(400, 'bad_score', 'Choose one of the scores.');
  const mis = body.misconceptionConfirmed ?? null;
  if (![true, false, null].includes(mis)) throw new ApiError(400, 'bad_request', 'That request could not be read.');
  const row = UUID.test(responseId) && must(await supabase.from('assessment_responses').select('*').eq('id', responseId).eq('tenant_key', actor.tenantKey).eq('verdict', 'written').maybeSingle());
  if (!row || !(await visibleLearners(actor)).some((l) => l.id === row.learner_id)) throw new ApiError(404, 'answer_not_found', 'This answer was not found.');
  must(await supabase.from('assessment_evaluations').insert({ response_id: row.id, kind: 'teacher', evaluation: { score, misconceptionConfirmed: mis }, reviewer_id: actor.id }));
  const mastery = await refreshMastery({ tenantKey: row.tenant_key, learnerId: row.learner_id, conceptId: row.concept_id });
  return { id: row.id, saved: true, state: mastery.state };
}

module.exports = { listReviews, saveReview };
