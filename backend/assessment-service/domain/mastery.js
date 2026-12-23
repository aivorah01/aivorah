// Works out what a learner's evidence shows about one concept. A pure function
// of the evidence, the settings and the time: the same input always gives the
// same answer, and it can be re-run for any past moment.
//
// Evidence row:
//   { itemId, sessionId, purpose: 'diagnostic'|'check'|'retention',
//     dimension: 'accuracy'|'conceptual'|'application'|'reasoning',
//     source: 'objective'|'teacher', score: 0..1, hintsUsed, prompted, unfamiliar, at }
//
// AI (advisory) scores are never evidence. A written explanation counts only
// after a teacher has confirmed a score for it (source 'teacher').
const STATES = ['not_started', 'insufficient_evidence', 'developing', 'provisional_mastery', 'retained_mastery', 'retention_not_confirmed'];
const DIMENSIONS = ['conceptual', 'accuracy', 'independence', 'application', 'reasoning'];
const DAY = 24 * 60 * 60 * 1000;

const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
const round = (v) => (v === null ? null : Math.round(v * 1000) / 1000);
const time = (v) => new Date(v).getTime();
const isIndependent = (e) => !e.hintsUsed && !e.prompted;

/** One piece of evidence per question (the latest), newest questions first, within the window. */
function latestPerItem(evidence, windowItems) {
  const byItem = new Map();
  for (const e of [...evidence].sort((a, b) => time(a.at) - time(b.at))) {
    byItem.delete(e.itemId);
    byItem.set(e.itemId, e);
  }
  return [...byItem.values()].reverse().slice(0, windowItems);
}

/** Scores and missing evidence for everything except retention. */
function assess(evidence, config) {
  const rows = latestPerItem(evidence.filter((e) => e.purpose !== 'retention'), config.windowItems);
  const objective = rows.filter((e) => e.source === 'objective');
  const of = (dimension) => rows.filter((e) => e.dimension === dimension);
  // An explanation given only after prompting is shown, but it is not proof of reasoning.
  const reasoning = of('reasoning').filter((e) => !e.prompted);
  const scores = {
    conceptual: mean(of('conceptual').map((e) => e.score)),
    accuracy: mean(objective.map((e) => e.score)),
    independence: mean(objective.map((e) => (isIndependent(e) ? e.score : 0))),
    application: mean(of('application').map((e) => e.score)),
    reasoning: mean(reasoning.map((e) => e.score)),
  };

  const need = config.sufficiency;
  const missing = [];
  const want = (code, have, min) => { if (have < min) missing.push({ code, have, need: min }); };
  want('distinct_items', rows.length, need.distinctItems);
  want('sessions', new Set(rows.map((e) => e.sessionId)).size, need.sessions);
  want('independent_items', objective.filter(isIndependent).length, need.independentItems);
  want('conceptual_items', of('conceptual').length, need.perDimension.conceptual);
  want('application_items', of('application').length, need.perDimension.application);
  want('reasoning_items', reasoning.length, need.perDimension.reasoning);
  want('unfamiliar_application', of('application').filter((e) => e.unfamiliar).length, need.unfamiliarApplication);

  const complete = DIMENSIONS.every((d) => scores[d] !== null);
  const overall = complete ? DIMENSIONS.reduce((sum, d) => sum + scores[d] * config.weights[d], 0) : null;
  const below = DIMENSIONS.filter((d) => scores[d] !== null && scores[d] < config.floors[d]);
  const sufficient = missing.length === 0;
  return {
    scores, overall, missing, below, sufficient,
    passes: sufficient && overall !== null && overall >= config.masteryScore - 1e-9 && below.length === 0,
    counts: { items: rows.length, sessions: new Set(rows.map((e) => e.sessionId)).size },
    flags: [
      ...(rows.some((e) => e.dimension === 'reasoning' && e.prompted) ? ['prompted_explanation'] : []),
      ...(scores.accuracy !== null && scores.independence !== null && scores.accuracy - scores.independence >= 0.3 ? ['depends_on_hints'] : []),
    ],
  };
}

function sessionsInOrder(evidence) {
  const map = new Map();
  for (const e of evidence) {
    if (!map.has(e.sessionId)) map.set(e.sessionId, { id: e.sessionId, purpose: e.purpose, rows: [], at: 0 });
    const s = map.get(e.sessionId);
    s.rows.push(e);
    s.at = Math.max(s.at, time(e.at));
  }
  return [...map.values()].sort((a, b) => a.at - b.at);
}

function computeMastery(evidence, config, now = new Date()) {
  const current = assess(evidence, config);
  let provisionalAt = null; // when the learner last reached provisional mastery
  let retention = null; // the latest delayed check that counted
  const seen = [];
  for (const s of sessionsInOrder(evidence)) {
    if (s.purpose !== 'retention') {
      seen.push(...s.rows);
      if (assess(seen, config).passes) {
        // After a failed delayed check, passing again starts a new wait.
        if (provisionalAt === null || (retention && !retention.passed)) { provisionalAt = s.at; retention = null; }
      } else { provisionalAt = null; retention = null; }
      continue;
    }
    // Same-day "retention" proves nothing: it counts only after the gap, with enough questions.
    if (provisionalAt === null || s.at < provisionalAt + config.retention.delayDays * DAY) continue;
    if (retention && !retention.passed) continue; // re-learn first, then a new delayed check
    if (s.rows.length < config.retention.minItems) continue;
    const score = mean(s.rows.map((e) => (isIndependent(e) ? e.score : 0)));
    retention = { score: round(score), passed: score >= config.retention.passScore, at: new Date(s.at).toISOString(), items: s.rows.length };
  }

  let state;
  if (!evidence.length) state = 'not_started';
  else if (!current.sufficient) state = 'insufficient_evidence';
  else if (provisionalAt === null) state = 'developing';
  else if (!retention) state = 'provisional_mastery';
  else state = retention.passed ? 'retained_mastery' : 'retention_not_confirmed';

  const dueAt = state === 'provisional_mastery' ? provisionalAt + config.retention.delayDays * DAY : null;
  return {
    state,
    provisional: config.status === 'provisional',
    overall: current.sufficient ? round(current.overall) : null,
    scores: Object.fromEntries(DIMENSIONS.map((d) => [d, round(current.scores[d])])),
    sufficient: current.sufficient,
    missing: current.missing,
    below: current.below,
    flags: current.flags,
    counts: current.counts,
    retention,
    retentionDueAt: dueAt === null ? null : new Date(dueAt).toISOString(),
    retentionDue: dueAt !== null && time(now) >= dueAt,
    configVersion: config.version,
  };
}

function validateConfig(config) {
  const sum = Object.values(config.weights).reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > 1e-9) throw new Error(`Mastery weights add up to ${sum}, not 1`);
  for (const d of DIMENSIONS) if (typeof config.weights[d] !== 'number' || typeof config.floors[d] !== 'number') throw new Error(`Mastery config is missing ${d}`);
  return config;
}

module.exports = { computeMastery, validateConfig, STATES, DIMENSIONS };
