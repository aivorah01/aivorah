// The World & You GK fact comes from the checked important-days book
// (current-affairs/data/gk-events.json), by India date — real data, no mocks.
const { bookGKFact } = require('../../services/gkBookFact');
const gk = require('../../current-affairs/services/gk-facts');

test("today's important day and one of its facts", () => {
  const r = bookGKFact(new Date('2026-11-17T06:00:00Z'));
  expect(r.date).toBe('2026-11-17');
  expect(r.gk).toMatchObject({ category: 'Important Day', eventName: "International Students' Day", eventDate: '11-17' });
  expect(r.gk.fact).toMatch(/^Today is International Students' Day! \S/);
});

test('uses the India date: 20:00 UTC on 25 Jan is already Republic Day', () => {
  const r = bookGKFact(new Date('2026-01-25T20:00:00Z'));
  expect(r.date).toBe('2026-01-26');
  expect(r.gk.eventName).toBe('Republic Day');
  const facts = gk.getEventsForDate('01-26').find((e) => e.event_name === 'Republic Day').facts;
  expect(facts.some((f) => r.gk.fact.endsWith(f))).toBe(true);
});

test('a date the book skips gets the next important day', () => {
  expect(gk.getEventsForDate('03-02')).toEqual([]);
  const r = bookGKFact(new Date('2026-03-02T06:00:00Z'));
  expect(r.date).toBe('2026-03-02');
  expect(r.gk.fact).toMatch(/^Coming up on \d{1,2} March: /);
});

test('every day of the year has a fact', () => {
  for (let d = new Date('2026-01-01T06:00:00Z'); d.getUTCFullYear() === 2026; d.setUTCDate(d.getUTCDate() + 1)) {
    const r = bookGKFact(d);
    expect(r && r.gk.fact.length).toBeGreaterThan(30);
  }
});

// The book once listed wrong second dates ("National Science Day (alternate)" on 28 December).
test('every day is on its real date, once', () => {
  const gk = require('../../current-affairs/services/gk-facts');
  const names = (d) => gk.getEventsForDate(d).map((e) => e.event_name);
  expect(names('02-28')).toContain('National Science Day');
  expect(names('12-28')).not.toContain('National Science Day (alternate)');
  expect(names('12-22')).toContain('National Mathematics Day');
  expect(names('03-05')).toEqual(['International Day for Disarmament and Non-Proliferation']);
  const all = gk.loadEvents().map((e) => e.event_name);
  expect(all.filter((n) => /alternate/i.test(n))).toEqual([]);
  expect(all.filter((n) => n === 'National Science Day')).toHaveLength(1);
});
