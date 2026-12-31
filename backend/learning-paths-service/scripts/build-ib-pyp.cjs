#!/usr/bin/env node
/**
 * Builds the IB PYP Class 3 and Class 5 course files from the plain-text lessons in content/ib-pyp/<class>-<subject>.txt.
 *   data/ib-pyp/class<N>.json                  lessons, read by services/ibPyp.js
 *   data/chapter-practice/ib-pyp-class<N>.json chapter practice, read by services/chapterPractice/builtIn.js
 * Lines: "= Subject", "== 1 Chapter", "# Topic", then one letter and its text, parts split by " | ":
 *   O overview · X explanation · V term: meaning | … · P title | step | … · C title | name: text | … · E example ·
 *   W problem | say => working | … | = answer · A activity · M common mistake · T tip · K point | … ·
 *   Q question | right answer | wrong | wrong | wrong | why · S practice question | answer · F question | answer (chapter)
 * Page numbers of the practice come from data/ib-pyp/book-pages.json, so after a change to a lesson run this, then
 * build-ib-books.cjs, then this again.
 * Usage: node scripts/build-ib-pyp.cjs
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'content', 'ib-pyp');
const CODES = { 'Units of Inquiry': 'ui', English: 'en', Mathematics: 'ma', Science: 'sc', 'Social Studies': 'ss', Arts: 'ar', 'Physical Education': 'pe', ICT: 'ic' };

const pair = (s, at) => {
  const i = s.indexOf(':');
  if (i < 1) throw new Error(`${at}: "name: text" expected in "${s}"`);
  return [s.slice(0, i).trim(), s.slice(i + 1).trim()];
};
// The right answer's place varies from question to question, the same way on every build.
const placeOf = (text) => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 4;

const BLOCKS = {
  O: (p) => ({ type: 'overview', text: p.join(' | ') }),
  X: (p) => ({ type: 'explanation', text: p.join(' | ') }),
  E: (p) => ({ type: 'example', text: p.join(' | ') }),
  A: (p) => ({ type: 'activity', text: p.join(' | ') }),
  M: (p) => ({ type: 'common_mistake', text: p.join(' | ') }),
  T: (p) => ({ type: 'tip', text: p.join(' | ') }),
  K: (p) => ({ type: 'key_points', items: p }),
  P: ([title, ...steps]) => ({ type: 'process', title, steps }),
  V: (p, at) => ({ type: 'vocabulary', items: p.map((x) => pair(x, at)).map(([term, meaning]) => ({ term, meaning })) }),
  C: ([title, ...items], at) => ({ type: 'comparison', title, items: items.map((x) => pair(x, at)).map(([name, description]) => ({ name, description: description[0].toUpperCase() + description.slice(1) })) }),
  W: ([problem, ...rest], at) => {
    const last = rest.pop();
    if (!last || !last.startsWith('=') || !rest.length) throw new Error(`${at}: a worked example needs steps and "= answer"`);
    return {
      type: 'worked_example', problem, finalAnswer: last.slice(1).trim(),
      steps: rest.map((s) => { const [explanation, calculation] = s.split('=>').map((x) => x.trim()); return { explanation, ...(calculation ? { calculation } : {}) }; }),
    };
  },
};

function parse(text, name) {
  const chapters = [];
  let subject; let chapter; let topic;
  text.split(/\r?\n/).forEach((raw, n) => {
    const line = raw.trim();
    const at = `${name}:${n + 1}`;
    if (!line) return;
    if (line.startsWith('== ')) {
      const m = line.match(/^== (\d+) (.+)$/);
      chapter = { chapterNo: Number(m[1]), title: m[2], topics: [], faqs: [] };
      topic = null;
      chapters.push(chapter);
    } else if (line.startsWith('= ')) subject = line.slice(2);
    else if (line.startsWith('# ')) {
      topic = { topic: line.slice(2), blocks: [], quiz: [], practice: [] };
      chapter.topics.push(topic);
    } else {
      const kind = line[0];
      const parts = line.slice(2).split(' | ').map((s) => s.trim());
      if (line[1] !== ' ' || parts.some((p) => !p)) throw new Error(`${at}: cannot read "${line.slice(0, 60)}"`);
      if (kind === 'F') chapter.faqs.push({ question: parts[0], answer: parts[1] });
      else if (kind === 'S') {
        if (parts.length !== 2) throw new Error(`${at}: S needs a question and an answer`);
        topic.practice.push({ text: parts[0], answer: parts[1] });
      } else if (kind === 'Q') {
        if (parts.length !== 6 || new Set(parts.slice(1, 5)).size !== 4) throw new Error(`${at}: Q needs 4 different options and a reason`);
        const [question, right, ...others] = parts;
        const explanation = others.pop();
        const correctIndex = placeOf(question);
        others.splice(correctIndex, 0, right);
        topic.quiz.push({ question, options: others, correctIndex, explanation });
      } else if (BLOCKS[kind]) topic.blocks.push(BLOCKS[kind](parts, at));
      else throw new Error(`${at}: unknown line "${kind}"`);
    }
  });
  return { subject, chapters };
}

const RUBRIC = (title) => ({
  criteria: [
    { criterion: `Understanding of “${title}”`, excellent: 'Explains the ideas correctly in own words.', good: 'Explains most ideas correctly.', developing: 'Knows some ideas, but mixes others up.', beginning: 'The ideas are not clear yet.' },
    { criterion: 'Examples and working', excellent: 'Gives fitting examples or full working every time.', good: 'Gives examples or working most of the time.', developing: 'Some examples or steps are missing.', beginning: 'No examples or steps yet.' },
  ],
  byType: { short: 'A correct answer in one or two sentences, with the working or an example where asked.' },
});

function build(grade) {
  const pagesFile = path.join(ROOT, 'data', 'ib-pyp', 'book-pages.json');
  const pages = fs.existsSync(pagesFile) ? JSON.parse(fs.readFileSync(pagesFile, 'utf8')) : {};
  const course = {};
  const practice = {};
  for (const [subject, code] of Object.entries(CODES)) {
    const name = `class${grade}-${subject.toLowerCase().replace(/ /g, '-')}.txt`;
    const parsed = parse(fs.readFileSync(path.join(SRC, name), 'utf8'), name);
    if (parsed.subject !== subject) throw new Error(`${name}: the subject line must be "= ${subject}"`);
    course[subject] = parsed.chapters.map((c) => {
      const key = `ibp${grade}${code}${String(c.chapterNo).padStart(2, '0')}.pdf`;
      const printed = pages[key];
      const withPage = (page) => (page ? { page } : {});
      practice[key] = {
        curriculum: 'IB PYP', grade, subject, chapterNo: c.chapterNo, chapterTitle: c.title, noBook: true,
        sections: c.topics.filter((t) => t.practice.length).map((t, n) => ({
          heading: t.topic, ...withPage(printed?.practice[n]), questions: t.practice.map((q, i) => ({ number: String(i + 1), text: q.text, type: 'short', answer: q.answer })),
        })),
        illustrations: c.topics.flatMap((t) => t.blocks.map((b, n) => ({ b, page: printed?.topics[t.topic]?.blocks[n] })).filter(({ b }) => b.type === 'worked_example').map(({ b, page }) => ({
          title: t.topic, ...withPage(page), problem: b.problem, steps: b.steps.map((s) => [s.explanation, s.calculation].filter(Boolean).join(': ')), answer: b.finalAnswer,
        }))),
        faqs: c.faqs,
        rubric: RUBRIC(c.title),
      };
      return { chapterNo: c.chapterNo, title: c.title, key, topics: c.topics.map(({ topic, blocks, quiz }) => ({ topic, blocks, quiz })) };
    });
  }
  return { course, practice };
}

module.exports = { parse, build };

if (require.main === module) {
  for (const grade of [3, 5]) {
    const { course, practice } = build(grade);
    fs.mkdirSync(path.join(ROOT, 'data', 'ib-pyp'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'data', 'ib-pyp', `class${grade}.json`), `${JSON.stringify(course, null, 1)}\n`);
    fs.writeFileSync(path.join(ROOT, 'data', 'chapter-practice', `ib-pyp-class${grade}.json`), `${JSON.stringify(practice, null, 1)}\n`);
    const topics = Object.values(course).flat().flatMap((c) => c.topics);
    console.log(`Class ${grade}: ${Object.keys(course).length} subjects, ${Object.values(course).flat().length} chapters, ${topics.length} topics, ${topics.reduce((n, t) => n + t.quiz.length, 0)} quiz questions, ${Object.values(practice).flatMap((c) => c.sections).reduce((n, s) => n + s.questions.length, 0)} practice questions`);
  }
}
