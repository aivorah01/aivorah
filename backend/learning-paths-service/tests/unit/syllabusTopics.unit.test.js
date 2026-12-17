// The topic list is kept for 30 minutes, and an expired list is still served
// while a new one loads.
const mockListSubjects = jest.fn();
jest.mock('../../services/qdrant', () => ({ listSubjects: (...a) => mockListSubjects(...a), listSyllabus: jest.fn() }));
jest.mock('../../services/syllabusUnits', () => ({ currentUnits: jest.fn() }));
const { syllabusTopics } = require('../../services/syllabusTopics');

const subject = (...topics) => [{ subject: 'ICT', topics }];
const flush = () => new Promise((r) => setImmediate(r));

test('an expired list is served at once and replaced in the background', async () => {
  const now = jest.spyOn(Date, 'now').mockReturnValue(0);
  mockListSubjects.mockResolvedValueOnce(subject('A'));
  expect(await syllabusTopics('IB PYP', 'Grade 1')).toHaveLength(1);
  expect(await syllabusTopics('IB PYP', 'Grade 1')).toHaveLength(1);
  expect(mockListSubjects).toHaveBeenCalledTimes(1);

  now.mockReturnValue(31 * 60 * 1000);
  mockListSubjects.mockResolvedValueOnce(subject('A', 'B'));
  expect(await syllabusTopics('IB PYP', 'Grade 1')).toHaveLength(1);
  await flush();
  expect(await syllabusTopics('IB PYP', 'Grade 1')).toHaveLength(2);
  now.mockRestore();
});
