// Class 6, 7 and 8 practice kept with the code: data/chapter-practice/cbse-class*.json through services/chapterPractice/store.js.
jest.mock('../../services/qdrant', () => ({ client: { scroll: jest.fn() } }));
const { client } = require('../../services/qdrant');
const store = require('../../services/chapterPractice/store');
const { findQuestion, normalizeExercises, numberingGaps, questionKey } = require('../../services/chapterExercises/shape');
const data = require('../../data/chapter-practice/cbse-class6.json');
const computer = require('../../data/chapter-practice/cbse-class6-computer.json');
const handbook = require('../../data/chapter-practice/cbse-class6-ctai.json');
const class7 = require('../../data/chapter-practice/cbse-class7.json');
const computer7 = require('../../data/chapter-practice/cbse-class7-computer.json');
const handbook7 = require('../../data/chapter-practice/cbse-class7-ctai.json');
const class8 = require('../../data/chapter-practice/cbse-class8.json');
const computer8 = require('../../data/chapter-practice/cbse-class8-computer.json');
const handbook8 = require('../../data/chapter-practice/cbse-class8-ctai.json');

const chapterList = (file) => require(`../../data/curricula/${file}`).chapters.map((c) => c.pdfFile);
const PDFS = [
  ...chapterList('cbse-g6-sanskrit-fsde1-chapters.json'),
  ...chapterList('cbse-g6-physical_education-feky1-chapters.json'),
  ...chapterList('cbse-g6-vocational_education-fekb1-chapters.json'),
];

beforeEach(() => client.scroll.mockReset().mockResolvedValue({ points: [] }));

test('every chapter of Class 6 Sanskrit, Physical Education and Vocational Education has practice, and nothing else is in the file', () => {
  expect(Object.keys(data).sort()).toEqual([...PDFS].sort());
  expect(PDFS).toHaveLength(27);
});

test('the five Computer Science units with no textbook carry their own questions', async () => {
  expect(Object.keys(computer)).toEqual(chapterList('cbse-g6-computer_science-f6cs1-chapters.json'));
  const p = await store.getPractice('f6cs101.pdf');
  expect(p.chapter).toMatchObject({ subject: 'Computer Science', no_book: true, page_from: null });
});

test.each(Object.entries({ ...data, ...computer, ...handbook, ...class7, ...computer7, ...handbook7, ...class8, ...computer8, ...handbook8 }))('%s is in the stored shape and every question can be answered', (pdf, c) => {
  const norm = normalizeExercises({ sections: c.sections });
  const plain = c.sections.map((s) => ({ ...s, questions: s.questions.map(({ answer, ...q }) => q) }));
  expect(norm.sections).toEqual(plain); // nothing cut, dropped or merged, so answers stay with their questions
  expect(numberingGaps(c.sections)).toEqual([]);
  const keys = [];
  c.sections.forEach((s, si) => s.questions.forEach((q) => {
    if (!c.noBook) expect(q.page).toBeGreaterThan(0);
    if (q.type === 'mcq' && q.options[0].label) expect(q.options.some((o) => q.answer.startsWith(o.label))).toBe(true);
    if (q.type === 'activity') expect(q.answer).toBeUndefined();
    else expect(q.answer).toBeTruthy();
    for (const label of q.parts?.length ? q.parts.map((p) => p.label) : [undefined]) {
      const key = questionKey(si, q.number, label);
      keys.push(key);
      expect(key.length).toBeLessThanOrEqual(40);
      expect(findQuestion(c.sections, key)?.question).toBe(q);
    }
  }));
  expect(new Set(keys).size).toBe(keys.length);
  expect(c.faqs.length).toBeGreaterThanOrEqual(c.reworded ? 3 : 4);
  expect(c.rubric.criteria).toHaveLength(4);
});

test('every chapter of the CBSE computer handbook has its exercises, on pages of that chapter', async () => {
  expect(Object.keys(handbook)).toEqual(chapterList('cbse-g6-computer_science-f6ct1-chapters.json'));
  const p = await store.getPractice('f6ct111.pdf');
  expect(p.chapter).toMatchObject({ subject: 'Computer Science', chapter_no: 16, reworded: true });
  expect(p.chapter.no_book).toBeUndefined();
});

test('Class 7 Sanskrit, Hindi, Computer Science and the two new Arts chapters have practice', async () => {
  expect(Object.keys(class7)).toEqual([
    ...chapterList('cbse-g7-sanskrit-gsde1-chapters.json'), ...chapterList('cbse-g7-hindi-ghml1-chapters.json'), 'gekr111.pdf', 'gekr112.pdf',
  ]);
  expect(Object.keys(computer7)).toEqual(chapterList('cbse-g7-computer_science-g7cs1-chapters.json'));
  expect(Object.keys(handbook7)).toEqual(chapterList('cbse-g7-computer_science-g7ct1-chapters.json'));
  expect((await store.getPractice('g7cs103.pdf')).chapter).toMatchObject({ grade: 7, no_book: true, page_from: null });
  expect((await store.getPractice('g7ct101.pdf')).chapter).toMatchObject({ grade: 7, chapter_no: 6, reworded: true });
});

test('Class 8 Sanskrit, Hindi, Computer Science and the three new Arts chapters have practice', async () => {
  expect(Object.keys(class8)).toEqual([
    ...chapterList('cbse-g8-sanskrit-hsde1-chapters.json'), ...chapterList('cbse-g8-hindi-hhml1-chapters.json'), 'hekr111.pdf', 'hekr113.pdf', 'hekr115.pdf',
  ]);
  expect(Object.keys(computer8)).toEqual(chapterList('cbse-g8-computer_science-g8cs1-chapters.json'));
  expect(Object.keys(handbook8)).toEqual(chapterList('cbse-g8-computer_science-g8ct1-chapters.json'));
  expect((await store.getPractice('g8cs103.pdf')).chapter).toMatchObject({ grade: 8, no_book: true, page_from: null });
  expect((await store.getPractice('g8ct101.pdf')).chapter).toMatchObject({ grade: 8, chapter_no: 6, reworded: true });
});

test('a chapter kept with the code opens without asking Qdrant', async () => {
  const p = await store.getPractice('FSDE103.pdf');
  expect(p.chapter).toMatchObject({ pdf_file: 'fsde103.pdf', curriculum: 'CBSE', grade: 6, subject: 'Sanskrit', chapter_no: 3 });
  expect(p.chapter.page_from).toBeLessThanOrEqual(p.chapter.page_to);
  expect(p.sections[0].questions).toHaveLength(9);
  expect(client.scroll).not.toHaveBeenCalled();
});

test('practiceAmong adds the chapters kept with the code to those in the RAG', async () => {
  client.scroll.mockResolvedValue({ points: [{ payload: { chapter_key: 'fecu101.pdf' } }] });
  expect([...await store.practiceAmong(['fekb101.pdf', 'fecu101.pdf', 'none.pdf'])].sort()).toEqual(['fecu101.pdf', 'fekb101.pdf']);
  expect(client.scroll.mock.calls[0][1].filter.must[1].match.any).toEqual(['fecu101.pdf', 'none.pdf']);
});

test('the three subjects still show practice when Qdrant is down', async () => {
  client.scroll.mockRejectedValue(new Error('down'));
  expect([...await store.practiceAmong(PDFS)].sort()).toEqual([...PDFS].sort());
});

test('other chapters still come from the RAG', async () => {
  expect(await store.getPractice('eehn101.pdf')).toBeNull();
  expect(client.scroll).toHaveBeenCalledTimes(1);
});
