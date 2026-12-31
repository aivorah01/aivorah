/**
 * services/ibPyp.js
 * The IB PYP course for the classes whose lessons are kept with the code (Class 3 and Class 5): subjects, chapters,
 * topics, and each topic's Learn, Listen and Practice content. Other PYP classes keep their Qdrant topics.
 * data/ib-pyp/class<N>.json is built from content/ib-pyp by scripts/build-ib-pyp.cjs; the books are Aivorah's own,
 * made from the same lessons by scripts/build-ib-books.cjs and served by the website (frontend/public/books/ib-pyp).
 */
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'data', 'ib-pyp');
const courses = new Map();
const BOOKS = '/books/ib-pyp';
// Pictures need a full address: the lesson blocks are also drawn by the phone app.
const PICTURES = `https://aivorah.ai${BOOKS}/pictures`;
let pages = null;
const pagesOf = (key) => (pages ||= JSON.parse(fs.readFileSync(path.join(DIR, 'book-pages.json'), 'utf8')))[key];

// The app and older profiles write a few subject names differently.
const ALIASES = { language: 'english', 'language arts': 'english', maths: 'mathematics', math: 'mathematics', technology: 'ict', pspe: 'physical education', uoi: 'units of inquiry', 'unit of inquiry': 'units of inquiry' };
const norm = (s) => String(s || '').trim().toLowerCase();

function courseFor(curriculum, grade) {
  if (!/^ib[\s_]?pyp$/i.test(String(curriculum || '').trim())) return null;
  const n = Number((String(grade || '').match(/\d{1,2}/) || [])[0]);
  if (n !== 3 && n !== 5) return null;
  if (!courses.has(n)) courses.set(n, JSON.parse(fs.readFileSync(path.join(DIR, `class${n}.json`), 'utf8')));
  return courses.get(n);
}

function subjectIn(course, subject) {
  const want = ALIASES[norm(subject)] || norm(subject);
  const name = Object.keys(course).find((s) => s.toLowerCase() === want);
  return name ? { subject: name, chapters: course[name] } : null;
}

const hasIbPyp = (curriculum, grade) => !!courseFor(curriculum, grade);

/** The shape listSubjects (qdrant.js) returns; null when this class is not kept with the code. */
function ibPypSubjects(curriculum, grade) {
  const course = courseFor(curriculum, grade);
  if (!course) return null;
  return Object.entries(course).map(([subject, chapters]) => {
    const topics = chapters.flatMap((c) => c.topics.map((t) => ({
      topic: t.topic, unit: c.title, chapter: c.title, chapterNo: c.chapterNo, description: t.blocks[0].text, grade,
    })));
    return { subject, topicCount: topics.length, topics, units: chapters.map((c) => c.title), chapters: chapters.map((c) => ({ unitNo: c.chapterNo, title: c.title })) };
  });
}

/** One subject's chapters, as the syllabus screen shows them; null when the class or subject is not kept with the code. */
function ibPypUnits(curriculum, grade, subject) {
  const course = courseFor(curriculum, grade);
  const found = course && subjectIn(course, subject);
  if (!found) return null;
  return found.chapters.map((c) => ({
    unitNo: c.chapterNo, title: c.title, pdfFile: c.key, hasExercises: true, pending: false,
    topics: c.topics.map((t) => ({ name: t.topic, kind: 'section', page: pagesOf(c.key).topics[t.topic].page, pdfFile: c.key })),
  }));
}

// The AI Tutor's examples, each with its page in the book and a question to try (the chapter's own practice on this topic).
function mathTutorOf(topic, printed, tries) {
  const examples = topic.blocks.map((b, i) => ({ b, page: printed.blocks[i] })).filter(({ b }) => b.type === 'worked_example').map(({ b, page }, i) => ({
    title: `Example ${i + 1}`, problem: b.problem, answer: b.finalAnswer, page,
    steps: b.steps.map((s) => ({ say: s.explanation, show: s.calculation || '' })),
    ...(tries[i] ? { yourTurn: { question: tries[i].text, answer: tries[i].answer } } : {}),
  }));
  const points = topic.blocks.find((b) => b.type === 'key_points');
  return examples.length ? { intro: topic.blocks[0].text, ...(points ? { keyIdea: points.items[0] } : {}), examples } : null;
}

/** The lesson of one topic as the AI_EXPLANATION payload, or null. `key` is the chapter's key, for a name used twice. */
function ibPypLesson(curriculum, grade, subject, topic, key) {
  const course = courseFor(curriculum, grade);
  const found = course && subjectIn(course, subject);
  if (!found) return null;
  const want = norm(topic);
  const chapters = found.chapters.filter((c) => c.topics.some((t) => norm(t.topic) === want));
  const chapter = chapters.find((c) => c.key === norm(key)) || chapters[0];
  if (!chapter) return null;
  const lesson = chapter.topics.find((t) => norm(t.topic) === want);
  const points = lesson.blocks.find((b) => b.type === 'key_points');
  const { boardListenScript } = require('./curriculum/boardListenScript');
  const printed = pagesOf(chapter.key).topics[lesson.topic];
  const picture = { type: 'image', url: `${PICTURES}/${printed.picture}.png`, caption: printed.caption, alt_text: printed.caption };
  const payload = {
    intro: lesson.blocks[0].text, body: [], section: lesson.topic, lang: 'en', contentType: 'concept',
    whatYoullLearn: points ? points.items : [], blocks: [lesson.blocks[0], picture, ...lesson.blocks.slice(1)], practiceQuiz: lesson.quiz,
    pdfFile: chapter.key, pdfPage: printed.page, bookUrl: `${BOOKS}/${chapter.key}`,
    bookTitle: `Aivorah IB ${found.subject}, Class ${chapter.key[3]}`,
  };
  // Every block is one part of the script, so each part opens the book at the page that prints it.
  const listenScript = boardListenScript(payload, { subject: found.subject })
    .map((part, i) => ({ ...part, lines: part.lines.map((l) => ({ ...l, page: printed.blocks[i] })) }));
  const sections = require('./chapterPractice/builtIn').getBuiltIn(chapter.key).sections;
  const tries = (sections.find((x) => x.heading === lesson.topic) || { questions: [] }).questions;
  const mathTutor = found.subject === 'Mathematics' ? mathTutorOf(lesson, printed, tries) : null;
  return { ...payload, listenScript, ...(mathTutor ? { mathTutor } : {}) };
}

module.exports = { hasIbPyp, ibPypSubjects, ibPypUnits, ibPypLesson };
