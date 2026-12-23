// Reads one written explanation and returns an ADVISORY result in the agreed
// format (data/llm-evaluation.schema.json). It can always say "I can't tell".
// Nothing here changes mastery: that needs a teacher (services/reviews.js).
const Ajv2020 = require('ajv/dist/2020');
const schema = require('../data/llm-evaluation.schema.json');
const rubrics = require('../data/rubrics.json');
const { byId } = require('../domain/misconceptions');
const { sanitize } = require('./sanitize');
const { rules, providersFromEnv, ProviderError } = require('./providers');
const { PROMPT_VERSION } = require('./prompt');

const validateSchema = new Ajv2020({ allErrors: false }).compile(schema);

const MIN_CONFIDENCE = 0.5;
const DISAGREEMENT = 0.4;
const NO_SCORES = { conceptual_understanding: null, explanation_reasoning: null, application: null };
// After repeated failures the model is left alone for a minute, so children do not wait for it.
const BREAKER = { failures: 3, coolDownMs: 60_000 };

// Only so many calls to one model at a time, and only so many children waiting
// behind them. Anyone else gets the rules reader at once instead of a long wait.
const LANE = { atOnce: 4, waiting: 12, waitMs: 3000 };

function lane({ atOnce, waiting, waitMs }) {
  let running = 0;
  const line = [];
  return {
    /** true: go ahead, and call leave() after. false: too busy. */
    enter() {
      if (running < atOnce) { running += 1; return Promise.resolve(true); }
      if (line.length >= waiting) return Promise.resolve(false);
      return new Promise((resolve) => {
        const turn = { go: () => { clearTimeout(turn.timer); resolve(true); } };
        turn.timer = setTimeout(() => { line.splice(line.indexOf(turn), 1); resolve(false); }, waitMs);
        line.push(turn);
      });
    },
    leave() { const next = line.shift(); if (next) next.go(); else running -= 1; }, // the place goes straight to the next one
  };
}

const plain = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}+=/]+/gu, ' ').trim();

const abstain = (reason, modelId, status = 'abstain') => ({
  evaluation_status: status, rubric_scores: { ...NO_SCORES }, misconception_hypotheses: [], confidence: 0, evidence: [],
  abstain_reason: reason, prompt_version: PROMPT_VERSION, model_id: modelId,
});

/** Turns a raw model reply into a safe result: valid format, every claim backed by the learner's own words. */
function check(raw, { text, slug, modelId }) {
  let data = raw;
  if (typeof raw === 'string') {
    try { data = JSON.parse(raw); } catch { return { evaluation: abstain('invalid_json', modelId), problem: 'invalid_json' }; }
  }
  if (!data || typeof data !== 'object') return { evaluation: abstain('invalid_json', modelId), problem: 'invalid_json' };
  // The server knows which prompt and model ran; the model's own claim is not trusted.
  data = { ...data, prompt_version: PROMPT_VERSION, model_id: modelId };
  if (!validateSchema(data)) return { evaluation: abstain('schema_mismatch', modelId), problem: 'schema_mismatch' };

  const written = ` ${plain(text)} `;
  const quoted = (list) => list.filter((q) => plain(q) && written.includes(` ${plain(q)} `));
  const evidence = quoted(data.evidence);
  const hypotheses = data.misconception_hypotheses
    .map((h) => ({ ...h, evidence: quoted(h.evidence) }))
    .filter((h) => h.evidence.length && byId.get(h.misconception_id)?.concept === slug)
    .sort((a, b) => b.confidence - a.confidence);

  if (data.evaluation_status !== 'evaluated') {
    return { evaluation: { ...data, rubric_scores: { ...NO_SCORES }, misconception_hypotheses: hypotheses, evidence, abstain_reason: data.abstain_reason || 'not_enough_to_judge' } };
  }
  const scored = Object.values(data.rubric_scores).some((v) => typeof v === 'number');
  if (!scored) return { evaluation: abstain('no_scores', modelId), problem: 'no_scores' };
  if (!evidence.length) return { evaluation: abstain('unsupported_judgement', modelId), problem: 'unsupported_judgement' };
  const evaluation = { ...data, rubric_scores: { ...NO_SCORES, ...data.rubric_scores }, misconception_hypotheses: hypotheses, evidence, abstain_reason: null };
  if (data.confidence < MIN_CONFIDENCE) return { evaluation: { ...evaluation, evaluation_status: 'needs_human_review', abstain_reason: 'low_confidence' } };
  return { evaluation };
}

function disagree(a, b) {
  if (a.evaluation_status !== b.evaluation_status) return true;
  if ((a.misconception_hypotheses[0]?.misconception_id || null) !== (b.misconception_hypotheses[0]?.misconception_id || null)) return true;
  return Object.keys(NO_SCORES).some((k) => {
    const [x, y] = [a.rubric_scores[k], b.rubric_scores[k]];
    return x !== null && y !== null && Math.abs(x - y) > DISAGREEMENT;
  });
}

function createEvaluator({ providers = providersFromEnv(), timeoutMs = Number(process.env.ASSESSMENT_LLM_TIMEOUT_MS) || 8000, retryDelayMs = 300, now = Date.now, limits = {} } = {}) {
  const lanes = new Map(); // modelId -> its lane
  const health = new Map(); // modelId -> { failures, until }

  async function once(provider, input) {
    if (!timeoutMs || provider.name === 'rules') return provider.evaluate(input);
    const ctrl = new AbortController();
    let timer;
    const late = new Promise((_, reject) => { timer = setTimeout(() => { ctrl.abort(); reject(new ProviderError('timeout', 'timed out')); }, timeoutMs); });
    const run = provider.evaluate(input, ctrl.signal);
    run.catch(() => {}); // a late failure after the timeout is already handled
    try { return await Promise.race([run, late]); } finally { clearTimeout(timer); }
  }

  /** Waits for a turn with the model. The rules reader needs none. */
  async function ask(provider, input) {
    if (provider.name === 'rules') return tryTwice(provider, input);
    if (!lanes.has(provider.modelId)) lanes.set(provider.modelId, lane({ ...LANE, ...limits }));
    const mine = lanes.get(provider.modelId);
    const asked = now();
    if (!(await mine.enter())) return { failed: 'busy', attempts: 0, queuedMs: now() - asked };
    const queuedMs = now() - asked;
    const tokens = { input: 0, output: 0 };
    const onTokens = (used) => { tokens.input += used.input || 0; tokens.output += used.output || 0; };
    try {
      return { ...(await tryTwice(provider, { ...input, onTokens })), queuedMs, tokens };
    } finally { mine.leave(); }
  }

  /** At most two tries. Returns { evaluation, attempts } or { failed, attempts }. */
  async function tryTwice(provider, input) {
    const h = health.get(provider.modelId) || { failures: 0, until: 0 };
    if (h.until > now()) return { failed: 'cooling_down', attempts: 0 };
    let failed;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const { evaluation, problem } = check(await once(provider, input), { text: input.text, slug: input.slug, modelId: provider.modelId });
        health.set(provider.modelId, { failures: 0, until: 0 });
        if (!['invalid_json', 'schema_mismatch'].includes(problem) || attempt === 2) return { evaluation, attempts: attempt, problem };
      } catch (err) {
        failed = err.kind || 'unavailable';
        h.failures += 1;
        health.set(provider.modelId, { ...h, until: h.failures >= BREAKER.failures ? now() + BREAKER.coolDownMs : 0 });
        if (failed === 'refused' || attempt === 2) return { failed, attempts: attempt };
      }
      await new Promise((r) => setTimeout(r, retryDelayMs));
    }
    return { failed, attempts: 2 };
  }

  return async function evaluateExplanation({ slug, question, answerText, names }) {
    const started = now();
    const rubric = rubrics.rubrics[slug];
    const { text, instructionLike } = sanitize(answerText, { names });
    const done = (evaluation, meta) => ({
      evaluation,
      followUp: evaluation.evaluation_status === 'abstain' || (slug === 'division' && (text.match(/\d+/g) || []).length < 3) ? rubric.followUp : null,
      meta: { rubricVersion: rubrics.version, latencyMs: now() - started, fallback: false, attempts: 0, problem: null, ...meta },
    });
    if (!text) return done(abstain('empty', providers[0].modelId), { provider: providers[0].name });
    if (instructionLike) return done(abstain('instruction_like_text', providers[0].modelId, 'needs_human_review'), { provider: 'none' });

    const input = { slug, text, question, rubric, schema };
    const answers = await Promise.all(providers.slice(0, 2).map((p) => ask(p, input)));
    const usable = answers.filter((a) => a.evaluation);
    const sum = (key) => answers.reduce((n, a) => n + (a.tokens?.[key] || 0), 0);
    // What the reading cost: time in line and the words the models counted.
    const used = answers.some((a) => a.tokens) ? { queuedMs: Math.max(...answers.map((a) => a.queuedMs || 0)), tokens: { input: sum('input'), output: sum('output') } } : {};
    if (!usable.length) {
      const { evaluation } = check(await rules().evaluate(input), { text, slug, modelId: rules().modelId });
      return done(evaluation, { provider: 'rules', fallback: true, attempts: answers[0].attempts, problem: answers[0].failed, ...used });
    }
    const [first, second] = usable;
    const meta = { provider: providers[answers.indexOf(first)].name, attempts: first.attempts, problem: first.problem || null, secondModel: second?.evaluation.model_id || null, ...used };
    if (second && disagree(first.evaluation, second.evaluation)) {
      return done({ ...first.evaluation, evaluation_status: 'needs_human_review', rubric_scores: { ...NO_SCORES }, confidence: Math.min(first.evaluation.confidence, second.evaluation.confidence, 0.4), abstain_reason: 'models_disagree' }, { ...meta, problem: 'models_disagree' });
    }
    return done(first.evaluation, meta);
  };
}

module.exports = { createEvaluator, check, validateSchema };
