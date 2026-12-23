// Who reads a written explanation. The default is 'rules': plain code, no AI
// model, no network, no cost, always the same answer.
//   ASSESSMENT_LLM_PROVIDER=rules   (default)
//   ASSESSMENT_LLM_PROVIDER=ollama  a model running on your own server
//   ASSESSMENT_LLM_PROVIDER=hosted  an outside AI company. Also needs
//     ASSESSMENT_LLM_ALLOW_HOSTED=yes, set only after a data-policy review.
const { detectInText } = require('../domain/misconceptions');
const { SYSTEM_PROMPT, buildPrompt } = require('./prompt');

class ProviderError extends Error {
  constructor(kind, message) { super(message); this.kind = kind; } // 'timeout' | 'unavailable' | 'refused'
}

// Ideas that show understanding of each concept. Each hit is a quote from the learner.
const IDEAS = {
  addition: [/\b(?:ones|units|once)\b[^.]{0,40}/i, /\btens?\b[^.]{0,30}/i, /\b(?:carry|carried|carrying|regroup\w*|exchange\w*|trade\w*)\b[^.]{0,30}/i],
  place_value: [/\b(?:ones|units|tens|hundreds|thousands) (?:place|column)\b/i, /\b\d (?:tens|hundreds|thousands)\b/i, /\b(?:worth|means|value(?: of)?|stands for) \d+0\b/i],
  multiplication: [/\b\d+ (?:equal )?(?:groups?|gruops?|bags?|plates?|rows?|boxes|sets) (?:of|with) \d+/i, /\b(\d+)(?: ?\+ ?\1){1,}/, /\b(?:equal groups|same number in each|array|repeated addition)\b/i],
  division: [/\b(?:each|every|equal(?:ly)?)\b[^.,]{0,25}/i, /\b\d+ (?:\w+ )?(?:were|was|are|is)? ?(?:left|remain\w*|extra)\b/i, /\bremainder\b/i],
  fractions: [/\bequal (?:parts?|pieces?|shares?)\b|\bsame size\b/i, /\b(?:\w+) (?:out )?of (?:the )?(?:\w+) (?:equal )?(?:parts?|pieces?)\b/i, /\bone (?:half|third|fourth|quarter)\b/i],
};
const EMPTY_REASON = /\b(?:i (?:just )?(?:know|knew|guessed|guess)|just because|my (?:teacher|friend|mom|mum|dad) (?:said|told)|it'?s easy|don'?t know|no idea)\b/i;

function rulesEvaluate({ slug, text }) {
  const wrong = detectInText(slug, text);
  const hits = (IDEAS[slug] || []).map((re) => re.exec(text)?.[0].trim()).filter(Boolean);
  const base = { misconception_hypotheses: wrong, abstain_reason: null };
  if (!wrong.length && (text.split(' ').length < 4 || !hits.length || (EMPTY_REASON.test(text) && hits.length < 2))) {
    return { ...base, evaluation_status: 'abstain', rubric_scores: { conceptual_understanding: null, explanation_reasoning: null, application: null }, confidence: 0, evidence: [],
      abstain_reason: EMPTY_REASON.test(text) ? 'no_reasoning_given' : 'not_enough_to_judge' };
  }
  const level = hits.length >= 2 ? 1 : 0.5;
  return {
    ...base,
    evaluation_status: 'evaluated',
    rubric_scores: { conceptual_understanding: wrong.length ? 0 : level, explanation_reasoning: wrong.length ? Math.min(level, 0.5) : level, application: null },
    confidence: wrong.length ? wrong[0].confidence : hits.length >= 2 ? 0.7 : 0.55,
    evidence: [...new Set([...hits, ...wrong.flatMap((w) => w.evidence)])],
  };
}

const rules = () => ({ name: 'rules', modelId: 'rules-baseline-1', timeoutMs: 0, evaluate: async (input) => rulesEvaluate(input) });

async function post(url, body, headers, signal) {
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal });
  } catch (err) {
    throw new ProviderError(signal.aborted ? 'timeout' : 'unavailable', err.name);
  }
  if (!res.ok) throw new ProviderError(res.status === 429 || res.status >= 500 ? 'unavailable' : 'refused', `HTTP ${res.status}`);
  try {
    return await res.json();
  } catch (err) {
    throw new ProviderError(signal.aborted ? 'timeout' : 'unavailable', err.name);
  }
}

function ollama(model, env = process.env) {
  const base = (env.OLLAMA_URL || 'http://localhost:11434').replace(/\/$/, '');
  return {
    name: 'ollama', modelId: `ollama:${model}`,
    async evaluate(input, signal) {
      const data = await post(`${base}/api/chat`, {
        model, stream: false, format: input.schema, options: { temperature: 0, seed: 7 }, think: false,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: buildPrompt(input) }],
      }, {}, signal);
      return data.message?.content ?? '';
    },
  };
}

// Any OpenAI-compatible chat endpoint.
function hosted(model, env = process.env) {
  const base = (env.ASSESSMENT_LLM_BASE_URL || '').replace(/\/$/, '');
  return {
    name: 'hosted', modelId: `hosted:${model}`,
    async evaluate(input, signal) {
      const data = await post(`${base}/chat/completions`, {
        model, temperature: 0, response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: buildPrompt(input) }],
      }, { Authorization: `Bearer ${env.ASSESSMENT_LLM_API_KEY}` }, signal);
      return data.choices?.[0]?.message?.content ?? '';
    },
  };
}

/** The configured readers, first one leading. A second model is optional and used to check the first. */
function providersFromEnv(env = process.env) {
  const kind = (env.ASSESSMENT_LLM_PROVIDER || 'rules').trim().toLowerCase();
  const models = [env.ASSESSMENT_LLM_MODEL, env.ASSESSMENT_LLM_SECOND_MODEL].map((m) => (m || '').trim()).filter(Boolean);
  if (kind === 'ollama') return (models.length ? models : ['qwen3:8b']).map((m) => ollama(m, env));
  if (kind === 'hosted') {
    const ready = env.ASSESSMENT_LLM_ALLOW_HOSTED === 'yes' && env.ASSESSMENT_LLM_BASE_URL && env.ASSESSMENT_LLM_API_KEY && models.length;
    if (ready) return models.map((m) => hosted(m, env));
    console.warn('[assessment] hosted AI is not fully configured or not allowed; using the rules reader');
  }
  return [rules()];
}

module.exports = { rules, ollama, hosted, providersFromEnv, ProviderError };
