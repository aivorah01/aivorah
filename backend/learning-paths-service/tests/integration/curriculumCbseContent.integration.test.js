// CBSE students must get exactly the NCERT-book content legacy "NCERT"
// students got: same subjects, same chapters, same Qdrant content key.
// Uses the real syllabus-map.js book data; only Qdrant is mocked.

const mockListSubjects = jest.fn();
const mockCurrentUnits = jest.fn();
jest.mock('../../services/syllabusUnits', () => ({ currentUnits: (...args) => mockCurrentUnits(...args) }));
jest.mock('../../services/qdrant', () => ({
  listSubjects: (...args) => mockListSubjects(...args),
  listSyllabus: jest.fn(),
}));

const express = require('express');
const request = require('supertest');
const { normalizeCurriculumParams, toQdrantCurriculum } = require('../../services/curriculumName');

const app = express();
app.use(express.json());
app.use(normalizeCurriculumParams);
app.use('/curriculum', require('../../routes/curriculum'));

const subjectsFor = async (curriculum) =>
  (await request(app).get('/curriculum/subjects').query({ curriculum, grade: 'Grade 8' })).body;

describe('CBSE Grade 8 sees the same content NCERT Grade 8 did', () => {
  test('/curriculum/subjects: identical, non-empty subject + chapter lists', async () => {
    const cbse = await subjectsFor('CBSE');
    const ncert = await subjectsFor('NCERT');
    const lower = await subjectsFor(' ncert ');

    expect(cbse.subjects.length).toBeGreaterThan(0);
    expect(cbse.subjects.every((s) => (s.chapters || []).length > 0)).toBe(true);
    expect(ncert.subjects).toEqual(cbse.subjects);
    expect(lower.subjects).toEqual(cbse.subjects);
    // The response never echoes NCERT back as a curriculum.
    expect(ncert.curriculum).toBe('CBSE');
    expect(mockListSubjects).not.toHaveBeenCalled();
  });

  test('topic-count adds up the topics students see in each subject, same for CBSE and NCERT', async () => {
    mockCurrentUnits.mockResolvedValue([{ topics: [{ name: 'A' }, { name: 'B' }] }, { topics: [] }]);
    const count = async (curriculum) =>
      (await request(app).get('/curriculum/topic-count').query({ curriculum, grade: 'Grade 8' })).body.totalTopics;
    const { subjects } = await subjectsFor('CBSE');

    expect(await count('CBSE')).toBe(subjects.length * 2);
    expect(await count('NCERT')).toBe(subjects.length * 2);
    expect(mockCurrentUnits).toHaveBeenCalledTimes(subjects.length); // second call is cached
    expect(toQdrantCurriculum('CBSE')).toBe('NCERT');
  });
});
