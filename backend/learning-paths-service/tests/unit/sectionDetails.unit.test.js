const { placeDetails } = require('../../services/curriculum/sectionDetails');

const pic = (page) => ({ type: 'image', url: `https://x/aivorah/book-images/hepr101-p${page}-0.png`, caption: 'c' });
const d = (page) => ({ page, title: `T${page}`, text: `about page ${page}` });
const shape = (blocks) => blocks.map((b) => b.title || b.type);

test('each picture is followed by the explanation of its own page', () => {
  const out = placeDetails([{ type: 'overview', text: 'o' }, pic(1), { type: 'key_terms' }, pic(4)], [d(1), d(2), d(4)]);
  expect(shape(out)).toEqual(['overview', 'image', 'T1', 'key_terms', 'image', 'T4', 'T2']);
});

test('a lesson without pictures gets them after its paragraphs, the rest before the key points', () => {
  const out = placeDetails([{ type: 'explanation', text: 'a' }, { type: 'key_points', items: ['k'] }], [d(1), d(2), d(3)]);
  expect(shape(out)).toEqual(['explanation', 'T1', 'T2', 'T3', 'key_points']);
});

test('a lesson with no details, or only empty ones, is unchanged', () => {
  const blocks = [{ type: 'overview', text: 'o' }];
  expect(placeDetails(blocks, undefined)).toEqual(blocks);
  expect(placeDetails(blocks, [{ page: 1, text: ' ' }])).toEqual(blocks);
});
