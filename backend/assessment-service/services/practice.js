// Practice test results for the adults who may see a student. The tests are
// saved by leaderboard-service (POST /student/track-attempt) in topic_attempts.
const supabase = require('./supabase');
const { must } = require('./errors');
const { allRows } = require('./access');
const catalogue = require('./catalogue');
const { topicsFrom, countOutcomes, addCounts, averageParts, questionView, asked, NEWEST_TESTS } = require('../domain/practice');

const TESTS_SHOWN = 100;

const measures = (parts) => averageParts(parts, catalogue.config.floors);

/** The saved Skill Check results of these learners, by learner id. */
async function checkResults(learners) {
  const titles = new Map(catalogue.content.concepts.map((c) => [c.id, c.title]));
  const out = new Map(learners.map((l) => [l.id, []]));
  const tenant = new Map(learners.map((l) => [l.id, l.school_id ? `school:${l.school_id}` : `learner:${l.id}`]));
  for (let i = 0; i < learners.length; i += 100) {
    const ids = learners.slice(i, i + 100).map((l) => l.id);
    const rows = await allRows(() => supabase.from('assessment_mastery').select('tenant_key, learner_id, concept_id, state, result').in('learner_id', ids).order('learner_id').order('concept_id'));
    for (const r of rows) if (r.tenant_key === tenant.get(r.learner_id)) out.get(r.learner_id).push({ conceptId: r.concept_id, title: titles.get(r.concept_id) || r.concept_id, state: r.state, scores: r.result?.scores || {} });
  }
  return out;
}

async function practiceList(learners) {
  const byLearner = new Map();
  const checks = await checkResults(learners);
  for (let i = 0; i < learners.length; i += 100) {
    const rows = must(await supabase.rpc('assessment_practice_tests', { p_learners: learners.slice(i, i + 100).map((l) => l.id), p_each: NEWEST_TESTS })) || [];
    for (const r of rows) byLearner.set(r.student_id, [...(byLearner.get(r.student_id) || []), r]);
  }
  return learners.map((l) => {
    const topics = topicsFrom(byLearner.get(l.id) || []);
    return {
      id: l.id, name: l.name, grade: l.grade, section: l.section,
      tests: topics.reduce((n, t) => n + t.tests, 0), lastAt: topics[0]?.lastAt || null, counts: addCounts(topics.map((t) => t.counts)),
      topics: topics.map(({ topic, subject, level }) => ({ topic, subject, level })),
      checks: checks.get(l.id).map(({ conceptId, title, state }) => ({ conceptId, title, state })),
      measures: measures([...topics.map((t) => t.parts), ...checks.get(l.id).map((c) => c.scores)]),
    };
  });
}

async function practiceDetail(learner) {
  const rows = must(await supabase.from('topic_attempts')
    .select('id, topic, subject, grade, score, attempt_number, total_questions, correct_answers, time_spent_seconds, per_question_results, created_at')
    .eq('student_id', learner.id).gte('total_questions', 1).order('created_at', { ascending: false }).limit(TESTS_SHOWN));
  const topics = topicsFrom(rows);
  const checks = (await checkResults([learner])).get(learner.id);
  return {
    learner: { id: learner.id, name: learner.name, grade: learner.grade, section: learner.section },
    counts: addCounts(topics.map((t) => t.counts)), limited: rows.length === TESTS_SHOWN,
    measures: measures([...topics.map((t) => t.parts), ...checks.map((c) => c.scores)]),
    topics: topics.map(({ rows: tests, tests: total, parts, ...t }) => ({
      ...t, total, measures: measures([parts]),
      tests: tests.map((r) => ({
        id: r.id, at: r.created_at, score: Math.round(Number(r.score)), correct: r.correct_answers, total: r.total_questions,
        seconds: r.time_spent_seconds || 0, counts: countOutcomes(asked(r)), questions: asked(r).map(questionView),
      })),
    })),
  };
}

module.exports = { practiceList, practiceDetail };
