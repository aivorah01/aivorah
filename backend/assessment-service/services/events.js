// Tells the other engines that a check was finished. Ids and numbers only.
const { log } = require('../middleware/context');

const TYPE = 'assessment.completed.v1';
const RETRY_AFTER_MS = [500, 2000];
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });

const eventFor = (actor, r) => ({
  // The same check always gives the same id, so sending it twice does no harm.
  eventId: `${TYPE}:${r.sessionId}`, type: TYPE, occurredAt: new Date().toISOString(),
  tenantKey: actor.tenantKey, learnerId: actor.id, conceptId: r.concept.id,
  data: { sessionId: r.sessionId, purpose: r.purpose, correct: r.marks.correct, total: r.marks.total, state: r.mastery.state },
});

/** Never throws and never holds up the learner. The Teaching Engine also reads the evidence itself, so a lost event loses no learning. */
async function announce(actor, result, correlationId) {
  if (!process.env.ENGINE_EVENTS_URL) return false;
  const body = JSON.stringify(eventFor(actor, result));
  for (let i = 0; i <= RETRY_AFTER_MS.length; i += 1) {
    if (i) await pause(RETRY_AFTER_MS[i - 1]);
    try {
      const res = await fetch(process.env.ENGINE_EVENTS_URL, { method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(15_000), headers: { 'content-type': 'application/json', 'x-correlation-id': correlationId, 'x-engine-token': process.env.ENGINE_SERVICE_TOKEN || '' } });
      if (res.ok) return true;
      if (res.status < 500) break;
    } catch { /* tried again below */ }
  }
  log('error', { event: 'event_not_sent', correlationId, type: TYPE });
  return false;
}

module.exports = { announce, eventFor, TYPE };
