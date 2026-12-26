const mockGroqCreate = jest.fn();
jest.mock('groq-sdk', () => jest.fn().mockImplementation(() => ({
  chat: { completions: { create: (...args) => mockGroqCreate(...args) } },
})));
jest.mock('axios');
const axios = require('axios');
const { complete, waitForModelMs, retryAfterMs, __reset } = require('../../services/aiText');
const { createLlm } = require('../../current-affairs/pipeline/llm');

const answer = (content) => ({ choices: [{ message: { content } }] });
const limit = (text) => Object.assign(new Error(`429 Rate limit reached. Please try again in ${text}.`), { status: 429 });
const ASK = [[{ role: 'system', content: 'Be short.' }, { role: 'user', content: 'Hello' }], { temperature: 0.2, maxTokens: 100 }];
const modelsAsked = () => mockGroqCreate.mock.calls.map(([req]) => req.model);

beforeEach(() => {
  jest.resetAllMocks();
  __reset();
  delete process.env.GEMINI_API_KEY;
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { jest.useRealTimers(); delete process.env.GEMINI_API_KEY; });

test('a model at its daily limit is replaced by the next one and not asked again', async () => {
  mockGroqCreate.mockImplementation(async ({ model }) => {
    if (model === 'openai/gpt-oss-20b') throw limit('14m24s');
    return answer(`from ${model}`);
  });
  expect(await complete(...ASK)).toBe('from openai/gpt-oss-120b');
  expect(await complete(...ASK)).toBe('from openai/gpt-oss-120b');
  expect(modelsAsked()).toEqual(['openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'openai/gpt-oss-120b']);
  expect(waitForModelMs()).toBe(0);
});

test('Gemini answers when every Groq model is at its limit', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  mockGroqCreate.mockRejectedValue(limit('2h'));
  axios.post.mockResolvedValue({ data: { candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text: 'from Gemini' }] } }] } });
  expect(await complete(...ASK)).toBe('from Gemini');
  const [url, body, options] = axios.post.mock.calls[0];
  expect(url).not.toContain('test-key');
  expect(options.headers['x-goog-api-key']).toBe('test-key');
  expect(body.systemInstruction.parts[0].text).toBe('Be short.');
});

test('all at the limit: an error without the request, and how long to wait', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  mockGroqCreate.mockRejectedValue(limit('14m24s'));
  axios.post.mockRejectedValue(Object.assign(new Error('Request failed with status code 429'), { response: { status: 429 }, config: { headers: { 'x-goog-api-key': 'test-key' } } }));
  const err = await complete(...ASK).catch((e) => e);
  expect(err).toBeInstanceOf(Error);
  expect(err.config).toBeUndefined();
  expect(waitForModelMs()).toBeGreaterThan(50000);
  mockGroqCreate.mockClear();
  await expect(complete(...ASK)).rejects.toThrow('Every AI model is at its limit');
  expect(mockGroqCreate).not.toHaveBeenCalled();
});

test('the pipeline waits for a limit of this minute, but not for a daily one', async () => {
  let busy = true;
  mockGroqCreate.mockImplementation(async () => { if (busy) throw limit('20ms'); return answer('{"ok":true}'); });
  setTimeout(() => { busy = false; }, 10);
  expect(await createLlm().json('select', 'Pick')).toEqual({ ok: true });

  __reset();
  busy = true;
  mockGroqCreate.mockReset().mockRejectedValue(limit('3h'));
  await expect(createLlm().json('select', 'Pick')).rejects.toThrow();
  expect(mockGroqCreate).toHaveBeenCalledTimes(3); // each model once
});

test('reads the waiting time that Groq gives', () => {
  expect(retryAfterMs('Please try again in 7m12s.')).toBe(432000);
  expect(retryAfterMs('try again in 1h2m3.5s')).toBe(3723500);
  expect(retryAfterMs('try again in 640ms')).toBe(640);
  expect(retryAfterMs('no time given')).toBeNull();
});
