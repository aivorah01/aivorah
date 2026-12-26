jest.mock('../../services/supabase', () => ({}));
const { createScheduler, dueJobs } = require('../../current-affairs/scheduler');
const { applyPicks, select } = require('../../current-affairs/pipeline/select');

// Just enough of the Supabase client for the reads of the scheduler.
function db({ stories = {}, quiz = [] }) {
  return {
    from(table) {
      let from; let to; let week;
      const q = {
        select: () => q,
        eq: (col, value) => { if (col === 'week_start') week = value; return q; },
        gte: (_c, v) => { from = v; return q; },
        lte: (_c, v) => { to = v; return q; },
        then: (resolve) => resolve({
          error: null,
          data: table === 'ca_stories'
            ? Object.entries(stories).filter(([d]) => d >= from && d <= to).flatMap(([, n]) => Array.from({ length: n }, (_, id) => ({ id })))
            : quiz.filter((x) => x.week_start === week),
        }),
      };
      return q;
    },
  };
}
const QUIZ = ['7-12', '13-15'].map((age_group) => ({ week_start: '2027-01-10', age_group }));
const india = (time) => new Date(`2027-01-10T${time}:00+05:30`); // a Sunday
const keys = async (state, time) => (await dueJobs(db(state), india(time))).map((j) => j.key);

test('an empty day and an empty quiz are both due', async () => {
  expect(await keys({ stories: { '2027-01-09': 1 } }, '09:00')).toEqual(['daily 2027-01-10', 'quiz 2027-01-10']);
});

test('nothing is due when the day has stories and the quiz is there', async () => {
  expect(await keys({ stories: { '2027-01-10': 3 }, quiz: QUIZ }, '09:00')).toEqual([]);
});

test("tomorrow's stories are filled only from 17:00", async () => {
  const state = { stories: { '2027-01-10': 6, '2027-01-11': 4 }, quiz: QUIZ };
  expect(await keys(state, '16:59')).toEqual([]);
  expect(await keys(state, '17:00')).toEqual(['daily 2027-01-11']);
});

test('the quiz waits until 03:00 on Sunday, and for stories to ask about', async () => {
  expect(await keys({ stories: { '2027-01-09': 5, '2027-01-10': 6 } }, '02:00')).toEqual([]);
  expect(await keys({ stories: { '2027-01-10': 6 } }, '04:00')).toEqual([]);
});

test('27 December 2026 stays empty; the next day is prepared that evening', async () => {
  const at = async (time) => (await dueJobs(db({ stories: { '2026-12-26': 1 } }), new Date(time))).map((j) => j.key);
  expect(await at('2026-12-27T04:00:00+05:30')).toEqual([]);
  expect(await at('2026-12-27T17:30:00+05:30')).toEqual(['daily 2026-12-28']);
  expect(await at('2026-12-28T09:00:00+05:30')).toEqual(['daily 2026-12-28', 'quiz 2026-12-27']);
});

test('each job has two tries, two hours apart, and one failure does not stop the other job', async () => {
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  const daily = { runDailyPipeline: jest.fn().mockRejectedValue(new Error('feeds down')), summarize: jest.fn() };
  const weekly = { generateWeeklyQuiz: jest.fn().mockResolvedValue({}), summarizeQuiz: () => 'done' };
  const { look } = createScheduler({ supabase: db({ stories: { '2027-01-09': 5 } }), daily, weekly, env: { CA_PIPELINE_ENABLED: 'true' } });
  for (const time of ['09:00', '09:30', '11:00', '13:00', '15:00']) await look(india(time));
  expect(daily.runDailyPipeline).toHaveBeenCalledTimes(2);
  expect(daily.runDailyPipeline.mock.calls[0][0].env.CA_DIGEST_DAYS_AHEAD).toBe('0');
  expect(weekly.generateWeeklyQuiz).toHaveBeenCalledTimes(2);
  log.mockRestore(); error.mockRestore();
});

test('nothing runs unless the pipeline is switched on', async () => {
  const daily = { runDailyPipeline: jest.fn(), summarize: jest.fn() };
  await createScheduler({ supabase: db({}), daily, env: {} }).look(india('09:00'));
  expect(daily.runDailyPipeline).not.toHaveBeenCalled();
});

test('a choice of one story out of many is asked again and joined', async () => {
  const items = Array.from({ length: 25 }, (_, i) => ({ title: `Item ${i}`, summary: 'News.', source: 'S', feedCategory: 'india' }));
  const pick = (index, category) => ({ index, category, score: 4, key_facts: ['A fact'] });
  const json = jest.fn()
    .mockResolvedValueOnce({ selected: [pick(0, 'india')] })
    .mockResolvedValueOnce({ selected: [pick(0, 'india'), pick(1, 'india'), pick(2, 'world'), pick(3, 'science')] });
  const { picks } = await select(items, { json });
  expect(picks.map((p) => p.title)).toEqual(['Item 0', 'Item 1', 'Item 2', 'Item 3']);
  expect(applyPicks(items, null)).toEqual([]);
});
