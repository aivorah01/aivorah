// Units with no textbook in the chapter list a student sees (services/syllabusUnits.js, currentUnits).
const mockSections = [
  { pdf_file: 'g7cs101.pdf', section_no: 1, section_title: 'Cells, Rows and Columns', page_from: 1 },
  { pdf_file: 'g7ct101.pdf', section_no: 1, section_title: 'Place Value Machines', page_from: 2 },
  { pdf_file: 'kcen101.pdf', section_no: 1, section_title: 'Functions of an Entrepreneur', page_from: 1 },
  { pdf_file: 'a1art101.pdf', section_no: 1, section_title: 'Not for this unit', page_from: 1 },
];
let mockTopics = new Map();
jest.mock('../../services/supabase', () => ({
  from: (table) => {
    let rows = table === 'unit_content_sections' ? mockSections : [];
    const query = {
      in: (k, list) => { rows = rows.filter((r) => list.includes(r[k])); return query; },
      then: (ok, no) => Promise.resolve({ data: rows, error: null }).then(ok, no),
    };
    for (const m of ['select', 'match', 'order', 'eq', 'limit']) query[m] = () => query;
    return query;
  },
}));
jest.mock('../../services/qdrant', () => ({
  client: { scroll: jest.fn().mockResolvedValue({ points: [] }) },
  topicsByPdfFile: async () => mockTopics,
}));
const { currentUnits } = require('../../services/syllabusUnits');

beforeEach(() => { mockTopics = new Map(); });

test('a unit with no book shows its built lessons as topics, without a page number', async () => {
  const [unit, , , , , book] = await currentUnits({ grade: 'Grade 7', subject: 'Computer Science' });
  expect(unit).toMatchObject({ title: 'Spreadsheets and Data', pdfFile: null, pending: false, hasExercises: true });
  expect(unit.topics).toEqual([{ name: 'Cells, Rows and Columns', kind: 'section', page: null, pdfFile: 'g7cs101.pdf' }]);
  expect(book.topics).toEqual([{ name: 'Place Value Machines', kind: 'section', page: 2, pdfFile: 'g7ct101.pdf' }]);
});

test('a unit with no book that already has topics keeps them (Class 1 Arts)', async () => {
  const topic = { id: 'q1', name: 'Drawing and Colours', kind: 'qdrant', page: '', pdfFile: 'a1art101.pdf' };
  mockTopics = new Map([['a1art101.pdf', [topic]]]);
  const [unit] = await currentUnits({ grade: 'Grade 1', subject: 'Arts' });
  expect(unit.topics).toEqual([topic]);
});

test('a unit with no book that asks for its built lessons shows them, not the old loose topics (Class 11 Entrepreneurship)', async () => {
  mockTopics = new Map([['kcen101.pdf', [{ id: 'q2', name: 'Loose topic', kind: 'qdrant', page: '', pdfFile: 'kcen101.pdf' }]]]);
  const [unit] = await currentUnits({ grade: 'Grade 11', subject: 'Entrepreneurship' });
  expect(unit).toMatchObject({ pdfFile: null, pending: false });
  expect(unit.topics).toEqual([{ name: 'Functions of an Entrepreneur', kind: 'section', page: null, pdfFile: 'kcen101.pdf' }]);
});
