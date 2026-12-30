// Worksheet MHLE-35: "Task 3: Conversion of time.(12 hour...)" has the clocks,
// "Task 4: Conversion of time." has none. The two headings nearly match.
const { movePicturesToTheirTask, taskRegions } = require('../../services/worksheet/regionCrops');
const { linkDocxPictures } = require('../../services/worksheet/documentModel');

const doc = {
  pageSizes: [{ page: 1, width: 595, height: 842 }],
  anchors: [
    { page: 1, y: 291, h: 12, text: 'Task 2: Build a decimal pyramid.' },
    { page: 1, y: 475, h: 12, text: 'Task 3: Conversion of time.(12 hour -24 hour format)' },
    { page: 1, y: 658, h: 12, text: 'Task 4: Conversion of time.' },
    { page: 1, y: 714, h: 12, text: 'a) 16 hrs. c)460 min' },
  ],
  pictures: [
    { id: 'img://p1-1', url: 'https://x/pyramid.png', page: 1, bbox: { x: 35, y: 341, w: 514, h: 121 } },
    { id: 'img://p1-2', url: 'https://x/clocks.png', page: 1, bbox: { x: 67, y: 490, w: 449, h: 147 } },
  ],
};
const quiz = (pyramid, three, four) => ({ tasks: [
  { title: 'Express the decimals as fractions', questions: [{ id: 1 }] },
  { title: 'Build a decimal pyramid', questions: [{ id: 2, imageUrl: pyramid }] },
  { title: 'Conversion of time', questions: [{ id: 3, imageUrl: three }] },
  { title: 'Conversion of time', questions: [{ id: 4, imageUrl: four }] },
] });
const shown = (q) => q.tasks.map((t) => t.questions[0].imageUrl);

test('two tasks with the same title each get their own heading', () => {
  expect(taskRegions(quiz(), doc).map((r) => [r.task.questions[0].id, r.top, r.bottom])).toEqual([[2, 305, 471], [3, 489, 654], [4, 672, 799.9]]);
});

test('a picture goes to the task it is printed under', () => {
  const q = quiz('img://p1-1', undefined, 'https://x/clocks.png');
  expect(movePicturesToTheirTask(q, doc)).toBe(1);
  expect(shown(q)).toEqual([undefined, 'img://p1-1', 'img://p1-2', undefined]);
});

test('a second copy is dropped, and right pictures stay', () => {
  const q = quiz('img://p1-1', 'img://p1-2', 'img://p1-2');
  movePicturesToTheirTask(q, doc);
  expect(shown(q)).toEqual([undefined, 'img://p1-1', 'img://p1-2', undefined]);
});

test('Word pictures are matched also when the logo is only in one list', () => {
  const pic = (y) => ({ page: 1, bbox: { x: 0, y, w: 9, h: 9 } });
  const [logo, a, b] = [pic(1), pic(50), pic(90)];
  const text = [1, 2, 3].map((n) => `[IMAGE: url=https://x/${n}.png]`).join('\n');
  linkDocxPictures(text, [a, b], [logo, a, b]);
  expect([logo.url, a.url, b.url]).toEqual([undefined, 'https://x/2.png', 'https://x/3.png']);
  expect(linkDocxPictures(text, [a, b], [a, b]).size).toBe(0);
});
