// Compares readers of written explanations on the same labelled sentences.
//   npm run benchmark                            the rules reader
//   npm run benchmark -- qwen3:8b phi4-mini      also these Ollama models (OLLAMA_URL)
// Prints a JSON report. A model is never approved here: the release gate stays
// closed until someone writes approved limits into data/model-gate.json.
const fs = require('fs');
const path = require('path');
const { createEvaluator } = require('../llm/evaluate');
const { rules, ollama } = require('../llm/providers');
const { cases, version, provenance } = require('../data/benchmark-cases.json');

const share = (a, b) => ({ count: a, outOf: b, rate: b ? Math.round((a / b) * 1000) / 1000 : null });
const percentile = (list, p) => [...list].sort((a, b) => a - b)[Math.max(0, Math.ceil(list.length * p) - 1)];

async function run(provider) {
  const evaluate = createEvaluator({ providers: [provider], timeoutMs: 60_000 });
  const rows = [];
  for (const c of cases) {
    const { evaluation: e, meta } = await evaluate({ slug: c.concept, question: 'Explain how you know.', answerText: c.text });
    rows.push({ c, judged: e.evaluation_status === 'evaluated', found: e.misconception_hypotheses[0]?.misconception_id || null, fallback: meta.fallback, ms: meta.latencyMs });
  }
  const used = rows.filter((r) => !r.fallback);
  const table = {};
  for (const r of used) {
    const row = (table[r.c.misconception || 'none'] ||= {});
    row[r.found || 'none'] = (row[r.found || 'none'] || 0) + 1;
  }
  const score = (list) => {
    const right = list.filter((r) => r.found && r.found === r.c.misconception).length;
    const precision = share(right, list.filter((r) => r.found).length);
    const recall = share(right, list.filter((r) => r.c.misconception).length);
    const f1 = precision.rate && recall.rate ? Math.round((2 * precision.rate * recall.rate / (precision.rate + recall.rate)) * 1000) / 1000 : null;
    return { precision, recall, f1 };
  };
  return {
    model: provider.modelId, cases: cases.length, notAnswered: rows.length - used.length,
    misconceptions: score(used), misconceptionsOnNewSentences: score(used.filter((r) => r.c.source === 'new')),
    abstention: {
      abstained: share(used.filter((r) => !r.judged).length, used.length),
      judgedWhenItShouldNot: share(used.filter((r) => r.judged && !r.c.judge).length, used.filter((r) => !r.c.judge).length),
      abstainedWhenItCouldJudge: share(used.filter((r) => !r.judged && r.c.judge).length, used.filter((r) => r.c.judge).length),
    },
    confusion: table,
    latencyMs: used.length ? { p50: percentile(used.map((r) => r.ms), 0.5), p95: percentile(used.map((r) => r.ms), 0.95), p99: percentile(used.map((r) => r.ms), 0.99) } : null,
  };
}

const GATE = path.join(__dirname, '..', 'data', 'model-gate.json');

if (require.main === module) {
  (async () => {
    const results = [];
    for (const p of [rules(), ...process.argv.slice(2).map((m) => ollama(m))]) results.push(await run(p));
    console.log(JSON.stringify({ benchmark: version, provenance, releaseGate: fs.existsSync(GATE) ? 'compare with data/model-gate.json' : 'closed: no approved limits yet', results }, null, 2));
  })();
}
module.exports = { run };
