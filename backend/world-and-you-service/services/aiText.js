// The one place this service asks an AI model for text.
//
// Groq counts its limits per model (gpt-oss-20b: 100 requests a day), so one
// model alone ran out and the brain teaser, the news stories and the weekly
// quiz all stopped. Each request now goes down a list of models: a model that
// is at its limit is skipped, without asking it again, until it is free.
// Google Gemini comes last, when the server has a GEMINI_API_KEY.
const Groq = require('groq-sdk');
const axios = require('axios');

const list = (value) => String(value || '').split(',').map((s) => s.trim()).filter(Boolean);
const GROQ_MODELS = list(process.env.WORLD_GROQ_MODELS || 'openai/gpt-oss-20b,openai/gpt-oss-120b,qwen/qwen3.8-27b');
const GEMINI_MODELS = list(process.env.WORLD_GEMINI_MODELS || 'gemini-3.5-flash-lite');
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const GEMINI_TIMEOUT_MS = 60000;
// gpt-oss thinks before it answers and that counts against the token limit.
const REASONING_BUDGET = 1024;
const DEFAULT_PAUSE_MS = 60 * 1000;

// No retries inside the SDK: the next model is the retry.
const groq = new Groq({ fetch: require('../../shared/groqKeys').groqFetch, apiKey: process.env.GROQ_API_KEY, maxRetries: 0 });
const pausedUntil = new Map(); // model -> time (ms) from which it may be asked again

const statusOf = (err) => err?.status || err?.response?.status;
const isRateLimit = (err) => statusOf(err) === 429 || /rate.?limit/i.test(err?.message || '');

// "Please try again in 7m12s" / "in 8.5s" / "in 640ms"; null when not said.
function retryAfterMs(message) {
  const m = String(message || '').match(/try again in ((?:[\d.]+(?:ms|h|m|s))+)/i);
  if (!m) return null;
  const unit = { h: 3600000, m: 60000, s: 1000, ms: 1 };
  return [...m[1].matchAll(/([\d.]+)(ms|h|m|s)/gi)].reduce((sum, [, n, u]) => sum + Number(n) * unit[u.toLowerCase()], 0);
}

async function askGroq(model, messages, { temperature, maxTokens }) {
  const thinks = /gpt-oss/.test(model);
  const resp = await groq.chat.completions.create({
    model,
    messages,
    temperature,
    reasoning_effort: thinks ? 'low' : 'none',
    max_completion_tokens: maxTokens + (thinks ? REASONING_BUDGET : 0),
  });
  return resp?.choices?.[0]?.message?.content;
}

async function askGemini(model, messages, { temperature, maxTokens }) {
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const user = messages.filter((m) => m.role !== 'system').map((m) => m.content).join('\n\n');
  const { data } = await axios.post(`${GEMINI_URL}/${model}:generateContent`, {
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    contents: [{ role: 'user', parts: [{ text: user || system }] }],
    generationConfig: { temperature, maxOutputTokens: maxTokens + REASONING_BUDGET },
  }, { timeout: GEMINI_TIMEOUT_MS, headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY } });
  return (data?.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('');
}

function models() {
  return [
    ...GROQ_MODELS.map((model) => ({ model, ask: askGroq })),
    ...(process.env.GEMINI_API_KEY ? GEMINI_MODELS.map((model) => ({ model, ask: askGemini })) : []),
  ];
}

// The text of the first model that answers. Throws the last error when none does.
async function complete(messages, { temperature, maxTokens }) {
  let lastError;
  for (const { model, ask } of models()) {
    if ((pausedUntil.get(model) || 0) > Date.now()) continue;
    try {
      const text = String((await ask(model, messages, { temperature, maxTokens })) || '').trim();
      if (text) return text;
      lastError = new Error(`${model} gave an empty answer`);
    } catch (err) {
      lastError = err;
      if (isRateLimit(err)) {
        const wait = retryAfterMs(err.message) ?? DEFAULT_PAUSE_MS;
        pausedUntil.set(model, Date.now() + wait);
        console.warn(`[ai] ${model} is at its limit, not asked again for ${Math.ceil(wait / 1000)} s`);
      } else {
        // Only the status and the short message: an axios error also holds the key.
        console.warn(`[ai] ${model} failed: ${statusOf(err) || ''} ${String(err?.message || '').slice(0, 200)}`);
      }
    }
  }
  if (lastError && !lastError.response) throw lastError;
  throw new Error(lastError ? `AI failed: ${lastError.message}` : 'Every AI model is at its limit');
}

// Milliseconds until the first model may be asked again; 0 when one is free now.
function waitForModelMs() {
  const now = Date.now();
  return Math.max(0, Math.min(...models().map(({ model }) => (pausedUntil.get(model) || 0) - now)));
}

module.exports = { complete, waitForModelMs, retryAfterMs, __reset: () => pausedUntil.clear() };
