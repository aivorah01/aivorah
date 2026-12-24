// Unit tests for routes/curriculum.js — GET /subjects, GET /syllabus.
// The Qdrant client is mocked; these tests only verify the route's contract
// (grouping/shape, and the "never break the screen" fallback), not Qdrant itself.

const mockListSubjects = jest.fn();
const mockListSyllabus = jest.fn();
jest.mock('../../services/supabase', () => ({ from: jest.fn() }));
jest.mock('../../services/qdrant', () => ({
  listSubjects: (...args) => mockListSubjects(...args),
  listSyllabus: (...args) => mockListSyllabus(...args),
}));

const mockBoardSubjects = jest.fn();
const mockBoardSyllabus = jest.fn();
jest.mock('../../services/boardSyllabus', () => ({
  ...jest.requireActual('../../services/boardSyllabus'),
  listBoardSubjects: (...args) => mockBoardSubjects(...args),
  listBoardSyllabus: (...args) => mockBoardSyllabus(...args),
}));

const express = require('express');
const request = require('supertest');
const curriculumRoute = require('../../routes/curriculum');

const app = express();
app.use(express.json());
app.use('/curriculum', curriculumRoute);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('GET /curriculum/subjects', () => {
  test('missing curriculum or grade -> 400', async () => {
    const res = await request(app).get('/curriculum/subjects').query({ grade: 'Grade 11' });
    expect(res.status).toBe(400);
  });

  test('nothing ingested yet -> empty subjects list, not an error', async () => {
    mockListSubjects.mockResolvedValueOnce([]);

    const res = await request(app).get('/curriculum/subjects').query({ curriculum: 'IB DP', grade: 'Grade 11' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ grade: 'Grade 11', curriculum: 'IB DP', subjects: [] });
  });

  test('subjects found -> passed through as-is', async () => {
    mockListSubjects.mockResolvedValueOnce([{ subject: 'Mathematics', topicCount: 2, topics: [] }]);

    const res = await request(app).get('/curriculum/subjects').query({ curriculum: 'IB DP', grade: 'Grade 11' });

    expect(res.body.subjects).toEqual([{ subject: 'Mathematics', topicCount: 2, topics: [] }]);
  });

  test('Qdrant throws -> degrades to empty list instead of a 500', async () => {
    mockListSubjects.mockRejectedValueOnce(new Error('Qdrant unreachable'));

    const res = await request(app).get('/curriculum/subjects').query({ curriculum: 'IB DP', grade: 'Grade 11' });

    expect(res.status).toBe(200);
    expect(res.body.subjects).toEqual([]);
  });
});

describe('GET /curriculum/syllabus', () => {
  test('missing subject -> 400', async () => {
    const res = await request(app).get('/curriculum/syllabus').query({ curriculum: 'IB DP', grade: 'Grade 11' });
    expect(res.status).toBe(400);
  });

  test('no topics ingested -> empty units, not an error', async () => {
    mockListSyllabus.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/curriculum/syllabus')
      .query({ curriculum: 'IB DP', grade: 'Grade 11', subject: 'Mathematics' });

    expect(res.status).toBe(200);
    expect(res.body.units).toEqual([]);
  });

  test('Qdrant throws -> degrades to empty units instead of a 500', async () => {
    mockListSyllabus.mockRejectedValueOnce(new Error('Qdrant unreachable'));

    const res = await request(app)
      .get('/curriculum/syllabus')
      .query({ curriculum: 'IB DP', grade: 'Grade 11', subject: 'Mathematics' });

    expect(res.status).toBe(200);
    expect(res.body.units).toEqual([]);
  });
});

describe('GET /curriculum/topic-count', () => {
  test('missing curriculum or grade -> 400', async () => {
    const res = await request(app).get('/curriculum/topic-count').query({ grade: 'Grade 3' });
    expect(res.status).toBe(400);
  });

  test('counts the topics listed on each subject', async () => {
    mockListSubjects.mockResolvedValueOnce([
      { subject: 'Mathematics', topics: [{ topic: 'Fractions' }, { topic: 'Shapes' }] },
      { subject: 'Arts', topics: ['Colour'] },
    ]);
    const query = { curriculum: 'IB PYP', grade: 'Grade 3' };

    const count = await request(app).get('/curriculum/topic-count').query(query);
    const names = await request(app).get('/curriculum/syllabus-topics').query(query);

    expect(count.body).toEqual({ totalTopics: 3 });
    expect(names.body.topics).toEqual([
      { subject: 'Mathematics', topic: 'Fractions', chapter: '', chapterNo: null },
      { subject: 'Mathematics', topic: 'Shapes', chapter: '', chapterNo: null },
      { subject: 'Arts', topic: 'Colour', chapter: '', chapterNo: null },
    ]);
  });

  test('names the chapter of each topic, and leaves seeding labels out', async () => {
    mockBoardSubjects.mockResolvedValueOnce([
      { subject: 'English', chapters: [{ unitNo: 2, title: 'Wit and Wisdom' }], topics: [{ topic: 'The Wit that Won Hearts', unit: 'Wit and Wisdom' }, { topic: 'Loose', unit: 'Topics' }] },
      { subject: 'Hindi', topics: [] },
    ]);
    mockBoardSyllabus.mockResolvedValueOnce([{ unitNo: 1, title: 'Swadesh', topics: [{ name: 'Poem' }] }]);
    const res = await request(app).get('/curriculum/syllabus-topics').query({ curriculum: 'Cambridge', grade: 'Grade 7' });
    expect(res.body.topics).toEqual([
      { subject: 'English', topic: 'The Wit that Won Hearts', chapter: 'Wit and Wisdom', chapterNo: 2 },
      { subject: 'English', topic: 'Loose', chapter: '', chapterNo: null },
      { subject: 'Hindi', topic: 'Poem', chapter: 'Swadesh', chapterNo: 1 },
    ]);
  });

  test('a subject with no topics of its own is counted from its syllabus units', async () => {
    mockBoardSubjects.mockResolvedValueOnce([{ subject: 'English', topics: [] }]);
    mockBoardSyllabus.mockResolvedValueOnce([{ topics: [{ name: 'T1' }, { name: 'T2' }] }]);
    const res = await request(app).get('/curriculum/topic-count').query({ curriculum: 'Cambridge', grade: 'Grade 5' });
    expect(res.body).toEqual({ totalTopics: 2 });
  });

  test('an outage reads as 0 and is not remembered', async () => {
    const query = { curriculum: 'IB PYP', grade: 'Grade 4' };
    mockListSubjects.mockRejectedValueOnce(new Error('down'));
    expect((await request(app).get('/curriculum/topic-count').query(query)).body).toEqual({ totalTopics: 0 });
    mockListSubjects.mockResolvedValueOnce([{ subject: 'ICT', topics: ['Files'] }]);
    expect((await request(app).get('/curriculum/topic-count').query(query)).body).toEqual({ totalTopics: 1 });
  });
});

describe('ICSE / Cambridge (no textbook yet) route to the board syllabus reader', () => {
  test.each(['ICSE', 'Cambridge'])('%s /subjects uses listBoardSubjects, not the Qdrant-only listSubjects', async (curriculum) => {
    mockBoardSubjects.mockResolvedValueOnce([{ subject: 'English', topicCount: 1, topics: [], units: ['U1'], chapters: [{ unitNo: 1, title: 'U1' }], comingSoon: true }]);
    const res = await request(app).get('/curriculum/subjects').query({ curriculum, grade: 'Grade 6' });
    expect(res.status).toBe(200);
    expect(res.body.subjects[0]).toMatchObject({ subject: 'English', comingSoon: true });
    expect(mockBoardSubjects).toHaveBeenCalledWith(curriculum, 'Grade 6');
    expect(mockListSubjects).not.toHaveBeenCalled();
  });

  test.each(['ICSE', 'Cambridge'])('%s /syllabus uses listBoardSyllabus', async (curriculum) => {
    mockBoardSyllabus.mockResolvedValueOnce([{ unitNo: 1, title: 'U1', topics: [{ id: 't', name: 'T', kind: 'coming_soon', page: '', comingSoon: true }], comingSoon: true, pending: false }]);
    const res = await request(app).get('/curriculum/syllabus').query({ curriculum, grade: 'Grade 3', subject: 'English' });
    expect(res.body.units[0].topics[0].comingSoon).toBe(true);
    expect(mockListSyllabus).not.toHaveBeenCalled();
  });

  test('a board reader failure still degrades to an empty list, not a 500', async () => {
    mockBoardSubjects.mockRejectedValueOnce(new Error('boom'));
    const res = await request(app).get('/curriculum/subjects').query({ curriculum: 'ICSE', grade: 'Grade 6' });
    expect(res.status).toBe(200);
    expect(res.body.subjects).toEqual([]);
  });
});
