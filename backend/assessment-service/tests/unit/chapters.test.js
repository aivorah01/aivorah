const { chaptersFor } = require('../../services/chapters');

const SYLLABUS = [
  { subject: 'Mathematics', topic: '1.1 Square Numbers', chapter: 'A Square and A Cube', chapterNo: 1 },
  { subject: 'Mathematics', topic: 'Introduction', chapter: 'Quadrilaterals', chapterNo: 4 },
  { subject: 'Science', topic: 'Loose topic', chapter: '', chapterNo: null },
];
const topic = (name, more) => ({ topic: name, subject: 'Mathematics', grade: '8', curriculum: 'CBSE', ...more });
beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ topics: SYLLABUS }) }));
});
afterEach(() => jest.restoreAllMocks());

test('a topic finds its chapter, however it is written; the wrong subject does not', async () => {
  const all = [topic('1.1 Square Numbers'), topic('square numbers ', { grade: 'Grade 8' }), topic('A square and a cube'), topic('1.1 Square Numbers', { subject: 'Science' }), topic('Loose topic', { subject: 'Science' }), topic('Unknown')];
  const { complete, chapterOf } = await chaptersFor(all);
  expect(complete).toBe(true);
  expect(all.map((t) => chapterOf(t)?.chapterNo ?? null)).toEqual([1, 1, 1, null, null, null]);
  expect(fetch).toHaveBeenCalledTimes(1); // one class, one list
  expect(String(fetch.mock.calls[0][0])).toContain('/curriculum/syllabus-topics?curriculum=CBSE&grade=Grade+8');
});

test('a syllabus that cannot be read is said, and the other classes still work', async () => {
  fetch.mockImplementation(async (url) => { if (/Grade\+9/.test(url)) throw new Error('down'); return { ok: true, json: async () => ({ topics: SYLLABUS }) }; });
  const all = [topic('1.1 Square Numbers'), topic('1.1 Square Numbers', { grade: '9' })];
  const { complete, chapterOf } = await chaptersFor(all);
  expect(complete).toBe(false);
  expect(all.map((t) => chapterOf(t)?.chapter)).toEqual(['A Square and A Cube', undefined]);
  expect((await chaptersFor([])).complete).toBe(true);
});
