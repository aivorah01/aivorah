const mockGroqCreate = jest.fn();
jest.mock('groq-sdk', () => jest.fn().mockImplementation(() => ({
  chat: { completions: { create: (...args) => mockGroqCreate(...args) } },
})));
jest.mock('axios');
const axios = require('axios');

const { getWorldDaily, prewarmWorldDaily, indiaToday, ALL_GRADES, __reset } = require('../../services/world');
const onThisDay = require('../../services/onThisDay');
const aiText = require('../../services/aiText');

const NOW = new Date('2026-11-12T09:00:00');

function groqResponse(content) {
  return { choices: [{ message: { content } }] };
}
// One reply holds a puzzle for every grade of the band.
const ALL = ['Nursery', 'LKG', 'UKG', ...Array.from({ length: 12 }, (_, i) => `Grade ${i + 1}`)];
const challengeReply = (q = 'Why is the sky blue?', a = 'Light scattering.', grades = ALL) =>
  groqResponse(JSON.stringify({ challenges: grades.map((grade) => ({ grade, question: q, answer: a })) }));

// Wikipedia's "selected" feed for 12 November (shape of the real API).
const WIKI_SELECTED = {
  selected: [
    { year: 2014, text: "The European Space Agency's lander Philae touched down on a comet, the first spacecraft to land on one." },
    { year: 2001, text: 'American Airlines Flight 587 crashed into residential buildings shortly after takeoff.' },
    { year: 1973, text: 'The first episode of Last of the Summer Wine (pictured), the longest-running sitcom, premiered on the BBC.' },
    { year: 1944, text: 'Second World War: the Royal Air Force sank the German battleship Tirpitz, killing about 1,000.' },
    { year: 1911, text: 'The Corozal, the most powerful dredger ever built, was launched in London.' },
    { year: 1892, text: 'William Heffelfinger became the first professional American football player.' },
  ],
};

function mockWikipedia(data = WIKI_SELECTED) {
  axios.get.mockImplementation((url) => (url.includes('/selected/')
    ? Promise.resolve({ data })
    : Promise.resolve({ data: { events: [] } })));
}

beforeEach(() => {
  jest.clearAllMocks();
  __reset();
  aiText.__reset();
  onThisDay.__reset();
  mockWikipedia();
});

describe('On This Day comes from Wikipedia, not the AI', () => {
  test('three real, child-safe events for the date, newest first', async () => {
    mockGroqCreate.mockResolvedValueOnce(challengeReply());
    const result = await getWorldDaily('Grade 6', { now: NOW });

    expect(axios.get).toHaveBeenCalledWith(
      'https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/selected/11/12',
      expect.objectContaining({ headers: expect.objectContaining({ 'User-Agent': expect.any(String) }) }),
    );
    expect(result.onThisDay).toHaveLength(3);
    const text = result.onThisDay.map((e) => e.fact).join(' ');
    expect(text).not.toMatch(/crashed|killing|sank/);
    expect(result.onThisDay[0].year).toBe(2014);
    expect(text).not.toMatch(/\(pictured\)/);
    // The AI is only asked for the puzzle.
    expect(mockGroqCreate).toHaveBeenCalledTimes(1);
    expect(mockGroqCreate.mock.calls[0][0].messages[0].content).not.toMatch(/On This Day/);
  });

  test('Wikipedia unreachable → no On This Day (the card hides) rather than made-up history', async () => {
    axios.get.mockRejectedValue(new Error('offline'));
    mockGroqCreate.mockResolvedValueOnce(challengeReply());
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const result = await getWorldDaily('Grade 6', { now: NOW });
    expect(result.onThisDay).toEqual([]);
    expect(result.funChallenge.answer).toBe('Light scattering.');
    warn.mockRestore();
  });

  test('fetched once per day for every grade', async () => {
    mockGroqCreate.mockResolvedValue(challengeReply());
    await getWorldDaily('Grade 3', { now: NOW });
    await getWorldDaily('Grade 9', { now: NOW });
    expect(axios.get.mock.calls.filter(([u]) => u.includes('/selected/'))).toHaveLength(1);
  });
});

describe('speed: a student never waits for the AI', () => {
  test('full content is cached: the second request makes no new calls', async () => {
    mockGroqCreate.mockResolvedValueOnce(challengeReply());
    const first = await getWorldDaily('Grade 6', { now: NOW });
    mockGroqCreate.mockClear();
    axios.get.mockClear();
    const second = await getWorldDaily('Grade 6', { now: NOW });
    expect(second).toBe(first);
    expect(mockGroqCreate).not.toHaveBeenCalled();
    expect(axios.get).not.toHaveBeenCalled();
    expect(first.partial).toBeUndefined();
  });

  test('a slow AI → a ready-made puzzle at once (partial), the AI one is cached for later', async () => {
    let finish;
    mockGroqCreate.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));

    const quick = await getWorldDaily('Grade 10', { now: NOW, fastReplyMs: 20 });
    expect(quick.partial).toBe(true);
    expect(quick.onThisDay).toHaveLength(3); // real events even in the quick reply
    expect(quick.funChallenge.question).toBeTruthy();

    finish(challengeReply('AI puzzle?', 'AI answer'));
    await new Promise((r) => setTimeout(r, 0));
    const later = await getWorldDaily('Grade 10', { now: NOW });
    expect(later.partial).toBeUndefined();
    expect(later.funChallenge).toEqual({ question: 'AI puzzle?', answer: 'AI answer' });
  });

  test('an AI error or unusable reply answers with the ready-made puzzle instead of a 500', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockGroqCreate.mockResolvedValueOnce(groqResponse('not json at all'));
    const result = await getWorldDaily('Nursery', { now: NOW });
    expect(result.partial).toBe(true);
    expect(result.funChallenge.question).toMatch(/moo|red, blue/);
    warn.mockRestore();
  });

  test('current affairs are no longer generated here (they have their own tab)', async () => {
    mockGroqCreate.mockResolvedValueOnce(challengeReply());
    const result = await getWorldDaily('Grade 6', { now: NOW });
    expect(result.currentAffairs).toEqual([]);
    expect(result.gkFact.fact).toBeTruthy();
    expect(result.date).toBe('November 12');
  });

  test('prewarm prepares all 15 grades with 4 AI requests, two at a time', async () => {
    let running = 0;
    let peak = 0;
    mockGroqCreate.mockImplementation(async () => {
      running += 1; peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      running -= 1;
      return challengeReply();
    });
    await prewarmWorldDaily({ now: NOW });
    expect(mockGroqCreate).toHaveBeenCalledTimes(4);
    expect(peak).toBe(2);
    mockGroqCreate.mockClear();
    for (const grade of ALL_GRADES) expect((await getWorldDaily(grade, { now: NOW })).partial).toBeUndefined();
    expect(mockGroqCreate).not.toHaveBeenCalled();
  });

  test('a failing AI is not asked again by every visitor', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockGroqCreate.mockResolvedValue(groqResponse('not json'));
    for (let i = 0; i < 5; i += 1) expect((await getWorldDaily('Grade 6', { now: NOW })).partial).toBe(true);
    expect(mockGroqCreate).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  test('"Class 6" gets the content of Grade 6', async () => {
    mockGroqCreate.mockResolvedValueOnce(challengeReply());
    const first = await getWorldDaily('Grade 6', { now: NOW });
    expect(await getWorldDaily('Class 6', { now: NOW })).toBe(first);
  });

  test('the day changes at midnight in India, not at 5:30 in the morning', () => {
    const day = indiaToday(new Date('2026-12-26T21:00:00Z')); // 27 December, 2:30 in India
    expect([day.getMonth() + 1, day.getDate()]).toEqual([12, 27]);
  });
});

describe('pickEvents (child-safety filter)', () => {
  test('drops violent or tragic events and keeps one per year', () => {
    const picked = onThisDay.pickEvents([
      { year: 2000, text: 'A rocket was launched to study the Sun.' },
      { year: 2000, text: 'A museum opened.' },
      { year: 1990, text: 'Troops invaded the city.' },
      { year: 1980, text: 'An earthquake caused deaths.' },
      { year: 1970, text: 'The first email was sent.' },
    ]);
    expect(picked.map((e) => e.year)).toEqual([2000, 1970]);
  });

  test('drops diseases, soap-opera weddings and crime; TV alone no longer ranks an event up', () => {
    // Real Wikipedia entries for 16 November that reached Grade 5 students.
    const picked = onThisDay.pickEvents([
      { year: 2002, text: 'The first case of SARS, a zoonotic respiratory coronavirus disease, was recorded in Guangdong, China.' },
      { year: 1981, text: 'About 30 million people watched the fictional couple Luke Spencer and Laura Webber wed on the television show General Hospital in the highest-rated hour in American soap opera history.' },
      { year: 1995, text: 'The famous singer was arrested for drug smuggling.' },
      { year: 1992, text: 'The largest hoard of Roman silver and gold in Britain was found in the village of Hoxne in Suffolk.' },
      { year: 1959, text: 'The Sound of Music opened on Broadway.' },
    ]);
    expect(picked.map((e) => e.year)).toEqual([1992, 1959]);
  });
});

test('a puzzle about a picture is not used: the page shows words only', async () => {
  mockGroqCreate.mockResolvedValue(groqResponse(JSON.stringify({ challenges: [
    { grade: 'Grade 1', question: 'How many apples are in the picture?', answer: '5' },
    { grade: 'Grade 2', question: 'What has hands but cannot clap?', answer: 'A clock' },
  ] })));
  expect(JSON.stringify(await getWorldDaily('Grade 1', { now: NOW }))).not.toContain('picture');
  expect((await getWorldDaily('Grade 2', { now: NOW })).funChallenge.answer).toBe('A clock');
});
