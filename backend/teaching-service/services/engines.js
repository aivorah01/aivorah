// Reads the other two engines, only through their versioned APIs. The address
// is a setting, so a compatible engine (or a mock) can take over without a
// code change. In production both go through the gateway (engines-service).
const { ApiError } = require('./errors');
const { log } = require('../middleware/context');

const TIMEOUT_MS = 6000;
const RETRY_AFTER_MS = [150, 500];
const CONTENT_FRESH_MS = 60_000;
const CONTENT_KEEP_MS = 24 * 60 * 60 * 1000;
const REPORT_KEEP_MS = 15 * 60 * 1000;

const urls = { content: () => process.env.CONTENT_ENGINE_URL || 'http://localhost:3026', assessment: () => process.env.ASSESSMENT_ENGINE_URL || 'http://localhost:3025' };
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** One read. Tries again only when the engine did not answer properly; a clear "no" is final. */
async function read(engine, path, { authorization, correlationId } = {}) {
  let why;
  for (let i = 0; i <= RETRY_AFTER_MS.length; i += 1) {
    if (i) await pause(RETRY_AFTER_MS[i - 1]);
    try {
      const res = await fetch(`${urls[engine]()}${path}`, {
        redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'x-correlation-id': correlationId || '', 'x-engine-token': process.env.ENGINE_SERVICE_TOKEN || '', ...(authorization ? { authorization } : {}) },
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body) return body;
      if (res.status < 500 && res.status !== 429 && body) throw new ApiError(res.status, body.code || 'engine_refused', typeof body.error === 'string' ? body.error : 'That is not available.');
      why = `status_${res.status}`;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      why = err.name;
    }
  }
  log('error', { event: 'engine_unavailable', target: engine, why, correlationId });
  throw new ApiError(503, `${engine}_unavailable`, 'Lessons are taking a short break. Please try again in a minute.');
}

function expectContract(engine, body, contract) {
  if (body?.contract !== contract) {
    log('error', { event: 'contract_mismatch', target: engine, expected: contract });
    throw new ApiError(503, `${engine}_incompatible`, 'Lessons are taking a short break. Please try again in a minute.');
  }
  return body;
}

// The last good skill map and list of approved lessons.
let kept = null;
async function content(ctx) {
  if (kept && Date.now() - kept.at < CONTENT_FRESH_MS) return { ...kept, live: true };
  try {
    const [map, list] = await Promise.all([read('content', '/v1/content', ctx), read('content', '/v1/lessons', ctx)]);
    kept = { map: expectContract('content', map, 'content.v1'), lessons: list.lessons, at: Date.now() };
    return { ...kept, live: true };
  } catch (err) {
    if (kept && Date.now() - kept.at < CONTENT_KEEP_MS) return { ...kept, live: false };
    throw err;
  }
}

// A lesson version never changes, so a copy is always right.
const bodies = new Map();
async function lesson(id, version, ctx) {
  const key = `${id}@${version}`;
  if (!bodies.has(key)) {
    const body = await read('content', `/v1/lessons/${encodeURIComponent(id)}?version=${version}`, ctx);
    if (bodies.size > 500) bodies.clear();
    bodies.set(key, body);
  }
  return bodies.get(key);
}

// What the Assessment Engine last said about a learner. Used for a short time
// when it does not answer, and always marked as not live. Never made up.
const reports = new Map();
async function report(actor, ctx) {
  const key = `${actor.tenantKey}|${actor.id}`;
  try {
    const body = expectContract('assessment', await read('assessment', '/v1/learner-model', ctx), 'assessment.v1');
    if (reports.size > 2000) reports.clear();
    const entry = { at: Date.now(), masteryConfig: body.masteryConfig, concepts: new Map(body.concepts.map((c) => [c.id, c])) };
    reports.set(key, entry);
    return { ...entry, live: true };
  } catch (err) {
    const old = err.status === 503 && reports.get(key);
    if (old && Date.now() - old.at < REPORT_KEEP_MS) return { ...old, live: false };
    throw err;
  }
}

/** The Assessment Engine decides who may see this learner; it answers 404 when the adult may not. */
const learnerFor = (learnerId, asParent, ctx) => read('assessment', `/v1/learners/${encodeURIComponent(learnerId)}${asParent ? '?as=parent' : ''}`, ctx);

const forget = () => { kept = null; bodies.clear(); reports.clear(); };
/** Tests only: makes what is kept look older. */
const age = (ms) => { if (kept) kept.at -= ms; for (const r of reports.values()) r.at -= ms; };

module.exports = { content, lesson, report, learnerFor, forget, age };
