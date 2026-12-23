// Which engine does which job: register, check, switch over, turn off.
const supabase = require('./supabase');
const { ApiError, must } = require('./errors');
const { REQUIRED, checkManifest, summary, resolveUrl } = require('../domain/contracts');
const { log } = require('../middleware/context');

const KEEP_MS = 15_000;
const HEALTH_MS = 60_000;
const TIMEOUT_MS = 5000;
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

// The engines doing the jobs. If the database does not answer, the last known list is used.
let kept = null;
async function active() {
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.rows;
  try {
    const rows = must(await supabase.from('engine_registry').select('*').in('status', ['active', 'disabled']));
    kept = { rows, at: Date.now() };
  } catch (err) {
    log('error', { event: 'registry_unreadable', kind: err.name, dbCode: err.dbCode || null });
    if (!kept) throw new ApiError(503, 'registry_unavailable', 'This part is taking a short break. Please try again in a minute.');
  }
  return kept.rows;
}
const forget = () => { kept = null; };

async function getJson(url) {
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
  return { ok: res.ok, body: await res.json().catch(() => null) };
}

// Health is remembered for a minute, never longer: an old "healthy" proves nothing.
const health = new Map();
async function healthOf(row) {
  const last = health.get(row.id);
  if (last && Date.now() - last.at < HEALTH_MS) return last;
  const url = resolveUrl(row.base_url);
  const started = Date.now();
  let healthy = false;
  try { healthy = !!url && (await getJson(`${url}${row.health_path}`)).ok; } catch { /* not healthy */ }
  const now = { healthy, at: Date.now(), ms: Date.now() - started };
  health.set(row.id, now);
  return now;
}

/** Asks the engine what it is. Throws when it cannot do the job. */
async function inspect(engineId, baseUrl) {
  if (!Object.hasOwn(REQUIRED, engineId)) throw new ApiError(400, 'unknown_engine', 'There is no such engine.');
  const url = resolveUrl(baseUrl);
  if (!url) throw new ApiError(400, 'address_not_allowed', 'This address is not allowed.');
  let manifest = null;
  try { manifest = (await getJson(`${url}/version`)).body; } catch { /* handled below */ }
  if (!manifest) throw new ApiError(409, 'engine_not_reachable', 'The engine did not answer at this address.');
  const problems = checkManifest(engineId, manifest);
  if (problems.length) throw new ApiError(409, 'engine_not_compatible', `This engine cannot do the job: ${problems.join('; ')}.`, { problems });
  return summary(manifest);
}

const shape = (r, h) => ({
  id: r.id, engineId: r.engine_id, title: REQUIRED[r.engine_id]?.title || r.engine_id, needs: REQUIRED[r.engine_id]?.contract || null, baseUrl: r.base_url, version: r.version, contract: r.contract,
  capabilities: r.manifest.capabilities || [], publishes: r.manifest.publishes || [], accepts: r.manifest.accepts || [], status: r.status, verifiedAt: r.verified_at,
  health: h ? { healthy: h.healthy, checkedAt: new Date(h.at).toISOString(), ms: h.ms } : null,
});

async function list() {
  const rows = must(await supabase.from('engine_registry').select('*').order('engine_id').order('created_at'));
  return Promise.all(rows.map(async (r) => shape(r, r.status === 'registered' ? null : await healthOf(r))));
}

async function find(id) {
  const row = UUID.test(id) && must(await supabase.from('engine_registry').select('*').eq('id', id).maybeSingle());
  if (!row) throw new ApiError(404, 'engine_not_found', 'This engine is not in the list.');
  return row;
}

/** Adds an engine without using it yet. */
async function register(actor, { engineId, baseUrl }, correlationId) {
  const manifest = await inspect(engineId, baseUrl);
  const { data, error } = await supabase.from('engine_registry').insert({ engine_id: engineId, base_url: baseUrl, manifest, version: manifest.version, contract: manifest.contract, status: 'registered', verified_at: new Date().toISOString() }).select('*').maybeSingle();
  if (error?.code === '23505') throw new ApiError(409, 'already_registered', 'This engine is already in the list.');
  const row = must({ data, error });
  await audit(actor, 'engine_registered', row, correlationId);
  return shape(row, null);
}

/** Hands the job over. The engine is asked again, because it may have changed since it was added. */
async function activate(actor, id, correlationId) {
  const row = await find(id);
  const manifest = await inspect(row.engine_id, row.base_url);
  if (!(await fresh(row)).healthy) throw new ApiError(409, 'engine_not_healthy', 'The engine is not healthy, so nothing was changed.');
  must(await supabase.rpc('engine_activate', { p_id: id, p_manifest: manifest, p_actor: actor.id, p_correlation: correlationId }));
  forget();
  return { id, status: 'active' };
}
const fresh = (row) => { health.delete(row.id); return healthOf(row); };

async function disable(actor, id, correlationId) {
  const row = await find(id);
  if (row.status !== 'active') throw new ApiError(409, 'not_active', 'This engine is not in use.');
  must(await supabase.from('engine_registry').update({ status: 'disabled' }).eq('id', id));
  await audit(actor, 'engine_disabled', row, correlationId);
  forget();
  return { id, status: 'disabled' };
}

async function audit(actor, action, row, correlationId) {
  must(await supabase.from('engine_audit').insert({ actor_id: actor.id, action, details: { id: row.id, engineId: row.engine_id, version: row.version, baseUrl: row.base_url }, correlation_id: correlationId }));
}

module.exports = { active, list, register, activate, disable, forget, health, healthOf, inspect };
