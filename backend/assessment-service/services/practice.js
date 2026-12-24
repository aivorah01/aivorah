// Practice test results for the adults who may see a student. The tests are
// saved by leaderboard-service (POST /student/track-attempt) in topic_attempts.
const supabase = require('./supabase');
const { must } = require('./errors');
const { topicsFrom, countOutcomes, addCounts, questionView, asked, NEWEST_TESTS } = require('../domain/practice');

const TESTS_SHOWN = 100;

async function practiceList(learners) {
  const byLearner = new Map();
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
    };
  });
}

async function practiceDetail(learner) {
  const rows = must(await supabase.from('topic_attempts')
    .select('id, topic, subject, grade, score, attempt_number, total_questions, correct_answers, time_spent_seconds, per_question_results, created_at')
    .eq('student_id', learner.id).gte('total_questions', 1).order('created_at', { ascending: false }).limit(TESTS_SHOWN));
  const topics = topicsFrom(rows);
  return {
    learner: { id: learner.id, name: learner.name, grade: learner.grade, section: learner.section },
    counts: addCounts(topics.map((t) => t.counts)), limited: rows.length === TESTS_SHOWN,
    topics: topics.map(({ rows: tests, tests: total, ...t }) => ({
      ...t, total,
      tests: tests.map((r) => ({
        id: r.id, at: r.created_at, score: Math.round(Number(r.score)), correct: r.correct_answers, total: r.total_questions,
        seconds: r.time_spent_seconds || 0, counts: countOutcomes(asked(r)), questions: asked(r).map(questionView),
      })),
    })),
  };
}

module.exports = { practiceList, practiceDetail };
