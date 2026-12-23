// Sends a call to whichever engine does the job now. The caller never needs to
// know its address, so an engine can be replaced without touching the caller.
const registry = require('./registry');
const { ApiError } = require('./errors');
const { REQUIRED, resolveUrl, isSelf } = require('../domain/contracts');
const { log } = require('../middleware/context');

const TIMEOUT_MS = 10_000;
const RETRY_AFTER_MS = [100, 300];
const OPEN_AFTER = 3; // failures in a row
const OPEN_FOR_MS = 15_000;
const REST = 'This part is taking a short break. Please try again in a minute.';

// Engines that just failed again and again are left alone for a moment.
const trouble = new Map();
const isOpen = (id) => (trouble.get(id)?.until || 0) > Date.now();
function failed(id) {
  const count = (trouble.get(id)?.count || 0) + 1;
  trouble.set(id, { count, until: count >= OPEN_AFTER ? Date.now() + OPEN_FOR_MS : 0 });
}
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function send({ engineId, path, method = 'GET', headers = {}, body, correlationId }) {
  if (!Object.hasOwn(REQUIRED, engineId)) throw new ApiError(404, 'unknown_engine', 'Not found');
  const row = (await registry.active()).find((r) => r.engine_id === engineId);
  if (!row || row.status === 'disabled') throw new ApiError(503, 'engine_off', REST);
  // The contract was checked when the engine was switched on; a row changed by hand is still refused.
  const base = row.contract === REQUIRED[engineId].contract && resolveUrl(row.base_url);
  if (!base) throw new ApiError(503, 'engine_not_compatible', REST);
  if (isOpen(row.id)) throw new ApiError(503, 'engine_unavailable', REST);

  const forward = { 'x-correlation-id': correlationId, accept: 'application/json' };
  for (const h of ['authorization', 'idempotency-key', 'content-type']) if (headers[h]) forward[h] = headers[h];
  // The engines' own secret stays on this server.
  if (isSelf(row.base_url) && headers['x-engine-token']) forward['x-engine-token'] = headers['x-engine-token'];

  // Repeating is safe for reads, and for writes that carry an idempotency key.
  const tries = method === 'GET' || headers['idempotency-key'] ? RETRY_AFTER_MS.length + 1 : 1;
  for (let i = 0; i < tries; i += 1) {
    if (i) await pause(RETRY_AFTER_MS[i - 1]);
    try {
      const res = await fetch(`${base}${path}`, { method, headers: forward, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS), ...(body === undefined || method === 'GET' ? {} : { body: JSON.stringify(body) }) });
      const text = await res.text();
      if (![502, 504].includes(res.status)) {
        trouble.delete(row.id);
        return { status: res.status, text, type: res.headers.get('content-type'), retryAfter: res.headers.get('retry-after') };
      }
    } catch (err) {
      log('error', { event: 'engine_call_failed', correlationId, target: engineId, kind: err.name, attempt: i + 1 });
    }
    failed(row.id);
    if (isOpen(row.id)) break;
  }
  throw new ApiError(503, 'engine_unavailable', REST);
}

const reset = () => trouble.clear();
module.exports = { send, reset, trouble };
