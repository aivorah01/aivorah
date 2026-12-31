// IB PYP Class 3 and Class 5: the course kept with the code (services/ibPyp.js, content/ib-pyp, scripts/build-ib-pyp.cjs).
jest.mock('../../services/supabase', () => ({ from: () => { throw new Error('the database must not be read'); } }));
jest.mock('../../services/qdrant', () => ({
  listSubjects: jest.fn(async () => [{ subject: 'From Qdrant', topicCount: 1, topics: [{ topic: 'Old topic' }], units: [] }]),
  listSyllabus: jest.fn(async () => [{ unitNo: 1, title: 'From Qdrant', topics: [] }]),
}));
const fs = require('fs');
const path = require('path');
const express = require('express');
const request = require('supertest');
const { ibPypSubjects, ibPypUnits, ibPypLesson, hasIbPyp } = require('../../services/ibPyp');
const { getBuiltIn } = require('../../services/chapterPractice/builtIn');
const { build } = require('../../scripts/build-ib-pyp.cjs');

const app = express();
app.use('/curriculum', require('../../routes/curriculum'));
app.use('/teacher/syllabus', require('../../routes/syllabus'));

const SITE = path.join(__dirname, '..', '..', '..', '..', 'frontend', 'public');
const COUNTS = (n) => ({ 'Units of Inquiry': n === 3 ? 18 : 22, English: 27, Mathematics: n === 3 ? 29 : 30, Science: 26, 'Social Studies': 25, Arts: 20, 'Physical Education': 21, ICT: 13 });

describe.each([3, 5])('Class %i', (n) => {
  const grade = `Grade ${n}`;

  test('has every subject and topic, each name once per subject', () => {
    const subjects = ibPypSubjects('IB PYP', grade);
    expect(Object.fromEntries(subjects.map((s) => [s.subject, s.topicCount]))).toEqual(COUNTS(n));
    for (const s of subjects) expect(new Set(s.topics.map((t) => t.topic.toLowerCase())).size).toBe(s.topicCount);
  });

  test('every topic has a lesson, something to listen to and a sound quiz', () => {
    for (const { subject } of ibPypSubjects('IB PYP', grade)) {
      for (const unit of ibPypUnits('IB PYP', grade, subject)) {
        for (const t of unit.topics) {
          const lesson = ibPypLesson('IB PYP', grade, subject, t.name, t.pdfFile);
          expect(lesson.blocks.length).toBeGreaterThanOrEqual(4);
          expect(lesson.whatYoullLearn.length).toBeGreaterThanOrEqual(3);
          expect(lesson.listenScript.length).toBeGreaterThanOrEqual(4);
          expect(lesson.practiceQuiz.length).toBeGreaterThanOrEqual(3);
          for (const q of lesson.practiceQuiz) {
            expect(new Set(q.options).size).toBe(4);
            expect(q.options[q.correctIndex]).toBeTruthy();
            expect(q.explanation).toBeTruthy();
          }
          // The book opens at this lesson, its picture is there, and every spoken line has its page.
          expect(lesson).toMatchObject({ pdfFile: unit.pdfFile, pdfPage: t.page, bookUrl: `/books/ib-pyp/${unit.pdfFile}` });
          expect(fs.existsSync(path.join(SITE, lesson.bookUrl))).toBe(true);
          expect(fs.existsSync(path.join(SITE, new URL(lesson.blocks[1].url).pathname))).toBe(true);
          for (const l of lesson.listenScript.flatMap((p) => p.lines)) expect(l.page).toBeGreaterThanOrEqual(t.page);
        }
        expect(getBuiltIn(unit.pdfFile).chapter).toMatchObject({ curriculum: 'IB PYP', grade: n, subject, chapter_title: unit.title, no_book: true });
      }
    }
  });

  test('the built files match the lesson texts', () => {
    const read = (...p) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', ...p), 'utf8'));
    const { course, practice } = build(n);
    expect(read('ib-pyp', `class${n}.json`)).toEqual(course);
    expect(read('chapter-practice', `ib-pyp-class${n}.json`)).toEqual(practice);
  });
});

test('Class 3 and Class 5 have their own chapter names, topic names and lessons', () => {
  const a = ibPypLesson('IB PYP', 'Grade 3', 'Mathematics', 'Place value to thousands');
  const b = ibPypLesson('IB PYP', 'Grade 5', 'Mathematics', 'Place value to billions and decimals');
  expect(a.intro).not.toBe(b.intro);
  const names = (grade) => require(`../../data/ib-pyp/class${grade}.json`);
  for (const subject of Object.keys(names(3))) {
    const list = (grade) => names(grade)[subject].flatMap((ch) => [ch.title, ...ch.topics.map((t) => t.topic)]);
    expect(list(3).filter((name) => list(5).includes(name))).toEqual([]);
  }
  expect(a.mathTutor.examples[0].steps[0]).toEqual({ say: '4 is in the thousands place', show: '4,000' });
  expect(a.mathTutor.examples[0]).toMatchObject({ page: expect.any(Number), yourTurn: { question: expect.any(String), answer: expect.any(String) } });
});

test('the parts of the Listen script follow the blocks of the lesson, picture first', () => {
  const lesson = ibPypLesson('IB PYP', 'Grade 3', 'Science', 'Parts of a plant');
  expect(lesson.listenScript).toHaveLength(lesson.blocks.length - 1);
  expect(lesson.listenScript[0].visual).toMatchObject({ kind: 'image', url: 'https://aivorah.ai/books/ib-pyp/pictures/class-3-sc01-parts-of-a-plant.png' });
});

test('other classes and boards are left alone', async () => {
  expect(hasIbPyp('IB PYP', 'Grade 4')).toBe(false);
  expect(hasIbPyp('CBSE', 'Grade 3')).toBe(false);
  const res = await request(app).get('/curriculum/subjects').query({ curriculum: 'IB PYP', grade: 'Grade 4' });
  expect(res.body.subjects[0].subject).toBe('From Qdrant');
});

test('the routes the app calls serve the course without the database', async () => {
  const q = { curriculum: 'IB_PYP', grade: 'Grade 3' };
  const subjects = await request(app).get('/curriculum/subjects').query(q);
  expect(subjects.body.subjects).toHaveLength(8);
  expect((await request(app).get('/curriculum/topic-count').query(q)).body.totalTopics).toBe(179);
  const current = await request(app).get('/teacher/syllabus/current').query({ ...q, subject: 'Science' });
  const syllabus = await request(app).get('/curriculum/syllabus').query({ ...q, subject: 'Science' });
  expect(current.body).toEqual(syllabus.body);
  const [unit] = current.body.units;
  expect(unit).toMatchObject({ title: 'Plants, Animals and Me', pdfFile: 'ibp3sc01.pdf', hasExercises: true, pending: false });
  const lesson = await request(app).get('/teacher/syllabus/topic-by-name/resources')
    .query({ ...q, subject: 'Science', topic: 'Parts of a plant', pdf: unit.topics[1].pdfFile });
  expect(lesson.body.resources).toEqual([expect.objectContaining({ resourceType: 'AI_EXPLANATION', status: 'READY' })]);
  expect(lesson.body.resources[0].payload.practiceQuiz).toHaveLength(3);
});
