// The chapter of a practised topic, from the syllabus the student sees in My
// Learning Paths. A saved test knows its topic, class and curriculum, not its chapter.
const { gradeOf } = require('../domain/practice');

const baseUrl = () => process.env.LEARNING_PATHS_SERVICE_URL || 'http://localhost:3014';
const WAIT_MS = 8000; // the first list of a class takes several seconds to load

// "1.2 Cubic numbers", "1.2 Cubic Numbers " and "1.2  Cubic numbers..." are one topic.
const plain = (v) => String(v || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim();
const unnumbered = (v) => v.replace(/^(\d+ )+(?=\D)/, '');

async function syllabus(curriculum, grade) {
  const res = await fetch(`${baseUrl()}/curriculum/syllabus-topics?${new URLSearchParams({ curriculum, grade })}`, { redirect: 'error', signal: AbortSignal.timeout(WAIT_MS) });
  if (!res.ok) throw new Error(`syllabus answered ${res.status}`);
  const { topics } = await res.json();
  if (!Array.isArray(topics) || !topics.length) throw new Error('syllabus is empty');
  const chapters = new Map();
  const add = (t, name) => {
    const k = `${plain(t.subject)}|${name}`;
    if (name && !chapters.has(k)) chapters.set(k, { chapter: t.chapter, chapterNo: Number.isFinite(t.chapterNo) ? t.chapterNo : null });
  };
  const known = topics.filter((t) => t?.topic && t.chapter);
  for (const t of known) add(t, plain(t.topic));
  for (const t of known) add(t, plain(t.chapter)); // a test on the whole chapter
  for (const t of known) add(t, unnumbered(plain(t.topic)));
  return chapters;
}

/**
 * Finds the chapters of these topics. `complete` is false when a syllabus could
 * not be read: its topics then have no chapter, and the page says why.
 */
async function chaptersFor(topics) {
  const setOf = (t) => JSON.stringify([t.curriculum || 'CBSE', gradeOf(t.grade)]);
  const lists = new Map();
  let complete = true;
  await Promise.all([...new Set(topics.map(setOf))].map(async (k) => {
    const [curriculum, grade] = JSON.parse(k);
    if (!grade) return;
    try { lists.set(k, await syllabus(curriculum, grade)); } catch (err) {
      complete = false;
      console.warn(JSON.stringify({ level: 'warn', msg: 'chapters unavailable', curriculum, grade, reason: err.message }));
    }
  }));
  const chapterOf = (t) => {
    const list = lists.get(setOf(t));
    const name = plain(t.topic);
    return list?.get(`${plain(t.subject)}|${name}`) || list?.get(`${plain(t.subject)}|${unnumbered(name)}`) || null;
  };
  return { complete, chapterOf };
}

module.exports = { chaptersFor };
