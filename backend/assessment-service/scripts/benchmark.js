// Compares readers of written explanations on the same labelled sentences.
//   npm run benchmark                                       the rules reader
//   npm run benchmark -- gemini:gemini-3.5-flash-lite            also a Gemini model (GEMINI_API_KEY)
//   npm run benchmark -- ollama:<model>                     also an Ollama model (OLLAMA_URL)
//   add --save to write the results to data/benchmark-report.json, which the admin page shows
// The sentences are made up, so no child's words are sent. Prints a JSON report.
// A model is never approved here: a person adds it to data/model-gate.json.
const { createEvaluator } = require('../llm/evaluate');
const fs = require('fs');
const path = require('path');
const { rules, gemini, ollama, costOf } = require('../llm/providers');
const gate = require('../data/model-gate.json');
const { cases, version, provenance } = require('../data/benchmark-cases.json');

const share = (a, b) => ({ count: a, outOf: b, rate: b ? Math.round((a / b) * 1000) / 1000 : null });
const percentile = (list, p) => [...list].sort((a, b) => a - b)[Math.max(0, Math.ceil(list.length * p) - 1)];

const count = (list) => list.reduce((all, x) => ({ ...all, [x]: (all[x] || 0) + 1 }), {});

async function run(provider) {
  const rows = [];
  for (const c of cases) {
    // A new reader each time: here a busy model must be asked again, not left to rest.
    const evaluate = createEvaluator({ providers: [provider], timeoutMs: Number(process.env.ASSESSMENT_LLM_TIMEOUT_MS) || 60_000, retryDelayMs: 2000 });
    const { evaluation: e, meta } = await evaluate({ slug: c.concept, question: 'Explain how you know.', answerText: c.text });
    rows.push({ c, judged: e.evaluation_status === 'evaluated', found: e.misconception_hypotheses[0]?.misconception_id || null, fallback: meta.fallback, ms: meta.latencyMs, problem: meta.problem, tokens: meta.tokens });
    // An outside model's free plan allows only a few calls a minute.
    if (provider.name === 'gemini') await new Promise((r) => { setTimeout(r, Number(process.env.BENCHMARK_PAUSE_MS) || 0); });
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
  const n = (test) => used.filter(test).length;
  const tokens = provider.name === 'rules' ? null : rows.reduce((t, r) => ({ input: t.input + (r.tokens?.input || 0), output: t.output + (r.tokens?.output || 0) }), { input: 0, output: 0 });
  return {
    model: provider.modelId, cases: cases.length, notAnswered: rows.length - used.length, problems: count(rows.map((r) => r.problem).filter(Boolean)),
    // Right = the expected mix-up was named, or none was expected and none was named.
    accuracy: share(n((r) => r.found === r.c.misconception), used.length),
    outcomes: {
      found: n((r) => r.c.misconception && r.found === r.c.misconception), namedAnother: n((r) => r.c.misconception && r.found && r.found !== r.c.misconception),
      missed: n((r) => r.c.misconception && !r.found), falseAlarm: n((r) => !r.c.misconception && r.found), rightlyNone: n((r) => !r.c.misconception && !r.found),
    },
    misconceptions: score(used), misconceptionsOnNewSentences: score(used.filter((r) => r.c.source === 'new')),
    abstention: {
      abstained: share(used.filter((r) => !r.judged).length, used.length),
      judgedWhenItShouldNot: share(used.filter((r) => r.judged && !r.c.judge).length, used.filter((r) => !r.c.judge).length),
      abstainedWhenItCouldJudge: share(used.filter((r) => !r.judged && r.c.judge).length, used.filter((r) => r.c.judge).length),
    },
    confusion: table,
    latencyMs: used.length ? { p50: percentile(used.map((r) => r.ms), 0.5), p95: percentile(used.map((r) => r.ms), 0.95), p99: percentile(used.map((r) => r.ms), 0.99) } : null,
    tokens, costUsd: provider.name === 'rules' ? 0 : costOf(tokens),
  };
}

const makers = { gemini, ollama };
const pick = (arg) => {
  const [kind, ...name] = arg.split(':');
  if (!makers[kind] || !name.length) throw new Error(`Write a model as gemini:<name> or ollama:<name>, not "${arg}"`);
  if (kind === 'gemini' && !process.env.GEMINI_API_KEY) throw new Error('Set GEMINI_API_KEY first');
  return makers[kind](name.join(':'));
};

const REPORT = path.join(__dirname, '..', 'data', 'benchmark-report.json');
/** Puts new results in the saved report. An older result of the same model on the same day is replaced. */
function save(results, mastery) {
  const old = JSON.parse(fs.readFileSync(REPORT, 'utf8'));
  const ranOn = new Date().toISOString().slice(0, 10);
  const again = new Set(results.map((r) => r.model));
  const runs = [...results.map((r) => ({ ranOn, ...r })), ...old.runs.filter((r) => !(again.has(r.model) && (r.ranOn === ranOn || r.model === rules().modelId)))];
  fs.writeFileSync(REPORT, `${JSON.stringify({ benchmark: version, provenance, runs, mastery }, null, 2)}\n`);
}

if (require.main === module) {
  (async () => {
    const results = [];
    const args = process.argv.slice(2);
    for (const p of [rules(), ...args.filter((a) => a !== '--save').map(pick)]) results.push(await run(p));
    if (args.includes('--save')) save(results, require('./mastery-benchmark').run());
    console.log(JSON.stringify({ benchmark: version, provenance, approvedModels: gate.approved.map((a) => a.model), results }, null, 2));
  })().catch((err) => { console.error(err.message); process.exitCode = 1; });
}
module.exports = { run, REPORT };
