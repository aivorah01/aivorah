// CBSE Class 1 Arts and Physical Education: learning units with no NCERT
// textbook, taken from edurev-platform's Class 1 curriculum. They must reach
// the Learning Path subject list, their topics must group into chapters, and
// no chapter or lesson may offer a "View in Book" that has no book behind it.

const mockScroll = jest.fn();
jest.mock('@qdrant/js-client-rest', () => ({
  QdrantClient: jest.fn().mockImplementation(() => ({ scroll: (...args) => mockScroll(...args) })),
}));

const { subjectsFor, chaptersFor } = require('../../services/syllabus-map');
const { resolveTopicContent, topicsByPdfFile } = require('../../services/qdrant');
const chunks = require('../../data/cbse-class1-arts-pe-chunks.json');

const PE = 'Physical Education and Well Being';

beforeEach(() => jest.clearAllMocks());

describe('CBSE Class 1 Arts and PE', () => {
  test('Class 1 lists Arts and PE beside English, Hindi and Mathematics', () => {
    const subjects = subjectsFor('Grade 1').map((s) => s.subject).sort();
    expect(subjects).toEqual(['Arts', 'English', 'Hindi', 'Mathematics', PE]);
  });

  test.each([
    ['Arts', ['Drawing and Colours', 'Shapes and Patterns in Art', 'Music and Rhythm', 'Movement and Dance', 'Stories and Role Play']],
    [PE, ['Body Awareness and Movement', 'Balance and Coordination', 'Playing Together', 'Healthy Habits', 'Simple Yoga and Breathing']],
  ])('%s has its five units, with no book to open', (subject, titles) => {
    const chapters = chaptersFor(1, subject);
    expect(chapters.map((c) => c.title)).toEqual(titles);
    expect(chapters.every((c) => c.noBook && c.bookPath === null && /\.pdf$/.test(c.pdfFile))).toBe(true);
  });

  test('every chunk belongs to a unit of its subject, and every unit has lessons', () => {
    for (const subject of ['Arts', PE]) {
      const files = new Set(chaptersFor(1, subject).map((c) => c.pdfFile));
      const own = chunks.filter((c) => c.subject === subject);
      expect(own.every((c) => files.has(c.source.split('/').pop()) && c.no_book === true && c.grade === 1)).toBe(true);
      expect(new Set(own.map((c) => c.source.split('/').pop()))).toEqual(files);
    }
  });

  test('topics group under their unit', async () => {
    mockScroll.mockResolvedValueOnce({ points: chunks.filter((c) => c.subject === PE).map((payload) => ({ payload })), next_page_offset: null });
    const byFile = await topicsByPdfFile('CBSE', 'Grade 1', PE);
    expect(byFile.get('a1pe101.pdf').map((t) => t.name)).toEqual(['Body Parts and Personal Space', 'Walking and Running']);
  });

  test('a lesson resolves without a book link', async () => {
    const topic = 'Taking Turns';
    mockScroll.mockResolvedValueOnce({ points: chunks.filter((c) => c.topic === topic).map((payload) => ({ payload })), next_page_offset: null });
    const lesson = await resolveTopicContent('CBSE', 'Grade 1', PE, topic);
    expect(lesson.intro).toMatch(/^Taking Turns/);
    expect(lesson.body.length).toBe(2);
    expect(lesson.pdfFile).toBeNull();
  });
});
