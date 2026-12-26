// Grading photos of a worksheet: the textbook text must reach the marking prompt.
const { makeSupabaseMock } = require('../helpers/supabaseMock');
const mockSb = makeSupabaseMock();
jest.mock('../../services/supabase', () => mockSb.supabase);

const mockGroqCreate = jest.fn();
jest.mock('groq-sdk', () => jest.fn().mockImplementation(() => ({
  chat: { completions: { create: (...args) => mockGroqCreate(...args) } },
})));
jest.mock('../../services/embeddings', () => ({ embed: jest.fn().mockResolvedValue(new Array(384).fill(0.1)) }));
const mockVision = jest.fn();
jest.mock('../../services/worksheet/providers', () => ({
  ...jest.requireActual('../../services/worksheet/providers'),
  callGroqVision: (...args) => mockVision(...args),
}));
jest.mock('../../services/quizVision', () => ({
  ...jest.requireActual('../../services/quizVision'),
  geminiModel: () => { throw new Error('off in this test'); },
}));

process.env.GROQ_API_KEY = process.env.GROQ_API_KEY || 'test-key';
process.env.QDRANT_URL = process.env.QDRANT_URL || 'http://localhost:6333';
const request = require('supertest');
const app = require('../../index');
const { client } = require('../../services/qdrant');

const PHOTO = Buffer.from('photo').toString('base64');
const assignment = {
  id: 'a1', title: 'Spreadsheet worksheet', subject: 'Computer Science', chapter: 'My chapter', grade: 'Grade 7',
  curriculum: 'CBSE', due_date: '2099-01-01', created_by_id: null, created_by_role: 'teacher',
  questions: [], quiz_questions: [], task_steps: [], success_criteria: [], document_urls: [],
};
const json = (o) => ({ choices: [{ message: { content: JSON.stringify(o) } }] });

const submit = () => request(app).post('/assignments/a1/submit').send({
  studentId: '11111111-1111-1111-1111-111111111111',
  questionImages: [{ imageBase64: PHOTO, imageMime: 'image/jpeg' }],
});

beforeEach(() => {
  mockSb.reset();
  mockSb.setTable('assignments', { data: assignment, error: null });
  mockSb.setTable('assignment_submissions', { data: {}, error: null });
  mockGroqCreate.mockReset().mockResolvedValue(json({ text: 'Well done', wellDone: 'a', improve: 'b' }));
  mockVision.mockReset().mockResolvedValue(JSON.stringify({ answered: true, score: 80, studentAnswer: '=A1+B1', correct: true, comment: 'Good' }));
});
afterEach(() => jest.restoreAllMocks());

test('a CBSE worksheet is marked with the text of its own book', async () => {
  jest.spyOn(client, 'query').mockImplementation(async (_collection, { filter }) => {
    const tags = Object.fromEntries(filter.must.map((m) => [m.key, m.match.value]));
    const hit = tags.curriculum === 'NCERT' && tags.grade === 7 && tags.subject === 'Computer Science';
    return { points: hit ? [{ payload: { subject: 'Computer Science', topic: 'Formulas', text: 'A formula starts with an equals sign.' } }] : [] };
  });
  const res = await submit();
  expect(res.status).toBe(200);
  expect(res.body.score).toBe(80);
  expect(mockVision.mock.calls[0][1]).toContain('TEXTBOOK REFERENCE');
  expect(mockVision.mock.calls[0][1]).toContain('A formula starts with an equals sign.');
});

test('marking still works when Qdrant does not answer', async () => {
  jest.spyOn(client, 'query').mockRejectedValue(new Error('down'));
  const res = await submit();
  expect(res.status).toBe(200);
  expect(res.body.score).toBe(80);
  expect(mockVision.mock.calls[0][1]).not.toContain('TEXTBOOK REFERENCE');
});
