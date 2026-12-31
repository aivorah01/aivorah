/**
 * services/syllabusTopics.js
 * Every topic in a grade's syllabus, as students and parents see it. This is
 * the one source for "X of Y topics" totals across the app.
 *
 * CBSE totals used to count distinct `topic` values on the raw textbook
 * chunks, which gave Grade 8 3,069 topics where the syllabus has about 350.
 */
const { listSubjects, listSyllabus } = require('./qdrant');
const { subjectsFor } = require('./syllabus-map');
const { isCbse } = require('./curriculumName');
const { isBoardWithoutBooks, listBoardSubjects, listBoardSyllabus } = require('./boardSyllabus');
const { ibPypSubjects } = require('./ibPyp');
const { currentUnits } = require('./syllabusUnits');

const TTL_MS = 30 * 60 * 1000;
const cache = new Map(); // "curriculum|grade" -> { promise, expiresAt }

// Seeding labels, not chapter names.
const chapterOf = (title) => (/^(topics?|unit 0)$/i.test(String(title || '').trim()) ? '' : String(title || '').trim());
const nameOf = (t) => (typeof t === 'string' ? t : t?.topic || t?.name);

async function load(curriculum, grade) {
  const cbse = isCbse(curriculum);
  const board = !cbse && isBoardWithoutBooks(curriculum);
  const subjects = cbse ? subjectsFor(grade)
    : board ? await listBoardSubjects(curriculum, grade)
      : ibPypSubjects(curriculum, grade) || await listSubjects(curriculum, grade);

  const perSubject = await Promise.all((subjects || []).map(async (s) => {
    const numbers = new Map((s.chapters || []).map((c) => [c.title, c.unitNo]));
    let rows = (s.topics || []).map((t) => ({ topic: nameOf(t), chapter: chapterOf(t?.chapter || t?.unit), chapterNo: t?.chapterNo ?? numbers.get(t?.unit) ?? null }));
    rows = rows.filter((r) => r.topic);
    if (!rows.length) {
      const units = cbse ? await currentUnits({ grade, subject: s.subject, curriculum })
        : board ? await listBoardSyllabus(curriculum, grade, s.subject)
          : await listSyllabus(curriculum, grade, s.subject);
      rows = (units || []).flatMap((u) => (u.topics || []).map((t) => ({ topic: nameOf(t), chapter: chapterOf(u.title), chapterNo: u.unitNo ?? null }))).filter((r) => r.topic);
    }
    return rows.map((r) => ({ subject: s.subject, ...r }));
  }));
  return perSubject.flat();
}

function refresh(key, curriculum, grade, previous) {
  const promise = load(curriculum, grade)
    .catch((err) => {
      console.error('[syllabusTopics] unavailable:', err.message);
      return [];
    })
    .then((topics) => {
      if (topics.length) return topics;
      cache.delete(key); // don't hold on to an outage
      return previous || topics;
    });
  cache.set(key, { promise, expiresAt: Date.now() + TTL_MS });
  return promise;
}

/**
 * [{ subject, topic, chapter, chapterNo }] for one curriculum + grade; [] when it can't be read.
 * An expired list is still served while a new one loads, because the first
 * load takes several seconds.
 */
async function syllabusTopics(curriculum, grade) {
  const key = `${curriculum}|${grade}`;
  const hit = cache.get(key);
  if (!hit) return refresh(key, curriculum, grade);
  if (hit.expiresAt <= Date.now()) refresh(key, curriculum, grade, hit.promise);
  return hit.promise;
}

module.exports = { syllabusTopics };
