// Practice test results for the adults who may see a student. The tests are
// saved by leaderboard-service (POST /student/track-attempt) in topic_attempts.
const supabase = require('./supabase');
const { must } = require('./errors');
const { allRows } = require('./access');
const catalogue = require('./catalogue');
const { topicsFrom, countOutcomes, addCounts, averageParts, meanParts, breakdown, gradeOf, testParts, questionView, asked, NEWEST_TESTS } = require('../domain/practice');

const { chaptersFor } = require('./chapters');

const TESTS_SHOWN = 100;

const measures = (parts) => averageParts(parts, catalogue.config.floors);

const groups = (learners) => breakdown(learners, catalogue.config.floors);
/** What one student's groups are made of: every practised topic with its chapter, and every Skill Check skill. */
const entriesOf = (topics, checks, chapterOf, grade) => [
  ...topics.map((t) => {
    const c = chapterOf(t);
    return { subject: t.subject, grade: t.grade, kind: c ? 'chapter' : 'other', chapter: c?.chapter, chapterNo: c?.chapterNo ?? null, name: t.topic, parts: t.parts };
  }),
  ...checks.map((c) => ({ subject: c.subject, grade, kind: 'skill_check', name: c.title, parts: c.scores })),
].filter((e) => Object.values(e.parts).some((v) => typeof v === 'number'));

/** The saved Skill Check results of these learners, by learner id. */
async function checkResults(learners) {
  const concepts = new Map(catalogue.content.concepts.map((c) => [c.id, c]));
  const out = new Map(learners.map((l) => [l.id, []]));
  const tenant = new Map(learners.map((l) => [l.id, l.school_id ? `school:${l.school_id}` : `learner:${l.id}`]));
  for (let i = 0; i < learners.length; i += 100) {
    const ids = learners.slice(i, i + 100).map((l) => l.id);
    const rows = await allRows(() => supabase.from('assessment_mastery').select('tenant_key, learner_id, concept_id, state, result').in('learner_id', ids).order('learner_id').order('concept_id'));
    for (const r of rows) if (r.tenant_key === tenant.get(r.learner_id)) out.get(r.learner_id).push({ conceptId: r.concept_id, title: concepts.get(r.concept_id)?.title || r.concept_id, subject: concepts.get(r.concept_id)?.subject || 'Mathematics', state: r.state, scores: r.result?.scores || {} });
  }
  return out;
}

/** The results of each class. Every student counts once. */
async function classResults(learners, topicsOf, checks) {
  const { complete, chapterOf } = await chaptersFor([...topicsOf.values()].flat());
  const classes = new Map();
  const tested = [];
  for (const l of learners) {
    const grade = gradeOf(l.grade);
    const k = JSON.stringify([grade, l.section || null]);
    if (!classes.has(k)) classes.set(k, { grade, section: l.section || null, students: 0, tested: [] });
    const c = classes.get(k);
    c.students += 1;
    const entries = entriesOf(topicsOf.get(l.id), checks.get(l.id), chapterOf, l.grade);
    if (entries.length) { c.tested.push(entries); tested.push(entries); }
  }
  return {
    chaptersComplete: complete, subjects: groups(tested),
    classes: [...classes.values()].map((c) => ({
      ...c, tested: c.tested.length, subjects: groups(c.tested),
      measures: measures(c.tested.map((entries) => meanParts(entries.map((e) => e.parts)))),
    })),
  };
}

/** `compare` adds the results by class. Parents never get them, not even for their own child's class. */
async function practiceList(learners, { compare = false } = {}) {
  const byLearner = new Map();
  const checks = await checkResults(learners);
  for (let i = 0; i < learners.length; i += 100) {
    const rows = must(await supabase.rpc('assessment_practice_tests', { p_learners: learners.slice(i, i + 100).map((l) => l.id), p_each: NEWEST_TESTS })) || [];
    for (const r of rows) byLearner.set(r.student_id, [...(byLearner.get(r.student_id) || []), r]);
  }
  const topicsOf = new Map(learners.map((l) => [l.id, topicsFrom(byLearner.get(l.id) || [])]));
  const rows = learners.map((l) => {
    const topics = topicsOf.get(l.id);
    return {
      id: l.id, name: l.name, grade: l.grade, section: l.section,
      tests: topics.reduce((n, t) => n + t.tests, 0), lastAt: topics[0]?.lastAt || null, counts: addCounts(topics.map((t) => t.counts)),
      topics: topics.map(({ topic, subject, level }) => ({ topic, subject, level })),
      checks: checks.get(l.id).map(({ conceptId, title, state }) => ({ conceptId, title, state })),
      measures: measures([...topics.map((t) => t.parts), ...checks.get(l.id).map((c) => c.scores)]),
    };
  });
  return { learners: rows, ...(compare ? await classResults(learners, topicsOf, checks) : { classes: [], subjects: [], chaptersComplete: true }) };
}

async function practiceDetail(learner) {
  const rows = must(await supabase.from('topic_attempts')
    .select('id, topic, subject, grade, curriculum, score, attempt_number, total_questions, correct_answers, time_spent_seconds, per_question_results, created_at')
    .eq('student_id', learner.id).gte('total_questions', 1).order('created_at', { ascending: false }).limit(TESTS_SHOWN));
  const topics = topicsFrom(rows);
  const checks = (await checkResults([learner])).get(learner.id);
  const { complete, chapterOf } = await chaptersFor(topics);
  const entries = entriesOf(topics, checks, chapterOf, learner.grade);
  return {
    learner: { id: learner.id, name: learner.name, grade: learner.grade, section: learner.section },
    counts: addCounts(topics.map((t) => t.counts)), limited: rows.length === TESTS_SHOWN,
    measures: measures([...topics.map((t) => t.parts), ...checks.map((c) => c.scores)]),
    chaptersComplete: complete, subjects: groups([entries]),
    // A student who also practises topics of another class sees each class on its own.
    classes: [...new Set(entries.map((e) => gradeOf(e.grade)))].map((grade) => {
      const own = entries.filter((e) => gradeOf(e.grade) === grade);
      return { grade, section: null, students: 1, tested: 1, measures: measures(own.map((e) => e.parts)), subjects: groups([own]) };
    }),
    topics: topics.map(({ rows: tests, tests: total, parts, curriculum, ...t }) => ({
      ...t, chapter: chapterOf({ ...t, curriculum })?.chapter || null, total, measures: measures([parts]),
      tests: tests.map((r) => ({
        id: r.id, at: r.created_at, score: Math.round(Number(r.score)), correct: r.correct_answers, total: r.total_questions,
        seconds: r.time_spent_seconds || 0, counts: countOutcomes(asked(r)), scores: testParts(r), questions: asked(r).map(questionView),
      })),
    })),
  };
}

module.exports = { practiceList, practiceDetail };
