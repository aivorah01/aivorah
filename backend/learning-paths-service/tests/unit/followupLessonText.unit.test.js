jest.mock('../../services/practiceFollowup/store', () => ({ getTopicLessonText: jest.fn(async () => '') }));
jest.mock('../../services/curriculum/lessonText', () => ({ lessonByTitle: jest.fn(async () => null) }));
const store = require('../../services/practiceFollowup/store');
const { lessonByTitle } = require('../../services/curriculum/lessonText');
const { lessonTextFor } = require('../../services/practiceFollowup/context');

const f = { topic_id: 't', grade: 'Grade 8', subject: 'Science', topic: '4.2 Does a Wire Get Hot?', skill_id: 'topic-x' };
const LINE = 'Understand why a current-carrying wire gets warm.';
const LESSON = 'Current heats a wire. '.repeat(40).trim();

describe('the lesson text a practice question is checked against', () => {
  test('one line from the page does not replace the built lesson', async () => {
    lessonByTitle.mockResolvedValueOnce({ text: LESSON });
    expect(await lessonTextFor(f, LINE)).toBe(LESSON);
  });
  test('one line alone counts as no lesson text', async () => {
    expect(await lessonTextFor(f, LINE)).toBe('');
  });
  test('a full text from the page is used as it is', async () => {
    lessonByTitle.mockClear();
    expect(await lessonTextFor(f, LESSON)).toBe(LESSON);
    expect(lessonByTitle).not.toHaveBeenCalled();
  });
  test('a failing lookup never breaks practice', async () => {
    store.getTopicLessonText.mockRejectedValueOnce(new Error('down'));
    lessonByTitle.mockRejectedValueOnce(new Error('down'));
    expect(await lessonTextFor(f, LINE)).toBe('');
  });
});
