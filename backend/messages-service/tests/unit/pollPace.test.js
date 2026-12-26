const pace = require('../../services/pollPace');

afterEach(() => { jest.useRealTimers(); pace.__reset(); });
const online = (n) => { let ms; for (let i = 0; i < n; i += 1) ms = pace.nextPollMs(`p${i}`); return ms; };

test('8 seconds while few people are online, slower with more', () => {
  expect(online(400)).toBe(8000);
  expect(online(1000)).toBe(16667);
  expect(online(2000)).toBe(33333);
  expect(online(20000)).toBe(60000);
  expect(pace.currentPaceMs()).toBe(60000);
});

test('the same person counts once, and the pace recovers when people leave', () => {
  jest.useFakeTimers();
  pace.__reset();
  for (let i = 0; i < 3000; i += 1) pace.nextPollMs('one');
  expect(pace.currentPaceMs()).toBe(8000);
  online(2000);
  jest.advanceTimersByTime(91000);
  expect(pace.nextPollMs('one')).toBeGreaterThan(33000); // the last 90 s still count
  jest.advanceTimersByTime(91000);
  expect(pace.nextPollMs('one')).toBe(8000);
});
