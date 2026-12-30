import { dateTimeLabel } from '../dateLabels';

test('a plain date shows no time, a real time is shown, both in Indian order', () => {
  expect(dateTimeLabel('2026-12-30')).toBe('30 Dec 2026');
  expect(dateTimeLabel('2026-12-30T10:06:55Z')).toMatch(/^30 Dec 2026, \d{1,2}:\d{2}/);
  expect(dateTimeLabel(null)).toBe('—');
  expect(dateTimeLabel('soon', 'Unavailable')).toBe('Unavailable');
});
