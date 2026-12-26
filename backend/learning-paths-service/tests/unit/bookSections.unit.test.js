// The lesson a student opens by its title (services/curriculum/bookSections.js, sectionByTitle).
const mockRows = [
  { grade: 6, subject: 'Physical Education and Well Being', pdf_file: 'fekr101.pdf', section_title: 'Objects and Still Life', page_from: 1, lang: 'en', learn: { blocks: [] }, listen: [], quiz: [] },
  { grade: 6, subject: 'Physical Education and Well Being', pdf_file: 'feky101.pdf', section_title: 'Warm Up', page_from: 2, lang: 'en', learn: { blocks: [] }, listen: [], quiz: [] },
];
jest.mock('../../services/supabase', () => ({
  from: () => {
    let rows = mockRows;
    const query = {
      select: () => query,
      eq: (k, v) => { rows = rows.filter((r) => r[k] === v); return query; },
      in: (k, list) => { rows = rows.filter((r) => list.includes(r[k])); return query; },
      limit: () => Promise.resolve({ data: rows, error: null }),
    };
    return query;
  },
}));
const { sectionByTitle } = require('../../services/curriculum/bookSections');

test('a Kriti lesson opens from Arts although it is stored under Physical Education', async () => {
  expect(await sectionByTitle('Grade 6', 'Arts', 'Objects and Still Life', 'fekr101.pdf')).toMatchObject({ pdfFile: 'fekr101.pdf', pdfPage: 1 });
  expect(await sectionByTitle('Grade 6', 'Arts', 'Objects and Still Life')).toMatchObject({ pdfFile: 'fekr101.pdf' });
});

test('a lesson from another subject\'s book is not used', async () => {
  expect(await sectionByTitle('Grade 6', 'Arts', 'Warm Up', 'feky101.pdf')).toBeNull();
  expect(await sectionByTitle('Grade 6', 'Physical Education and Well Being', 'Warm Up')).toMatchObject({ pdfFile: 'feky101.pdf' });
});
