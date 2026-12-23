// What an engine must offer before it can take over a job. Pure functions.
const REQUIRED = {
  content: { title: 'Content Engine', contract: 'content.v1', accepts: [] },
  assessment: { title: 'Assessment Engine', contract: 'assessment.v1', accepts: [] },
  teaching: { title: 'Teaching Engine', contract: 'teaching.v1', accepts: ['assessment.completed.v1'] },
};
const EVENT_TYPES = ['assessment.completed.v1'];
const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 30) : []);

/** Compares what an engine says about itself (GET /version) with what the job needs. */
function checkManifest(engineId, m) {
  const need = Object.hasOwn(REQUIRED, engineId) ? REQUIRED[engineId] : null;
  if (!need) return [`unknown engine ${engineId}`];
  const bad = [];
  if (m?.engine !== engineId) bad.push(`it says it is "${m?.engine ?? 'nothing'}", not "${engineId}"`);
  if (m?.contract !== need.contract) bad.push(`it offers ${m?.contract ?? 'no contract'}, and ${need.contract} is needed`);
  if (!/^\d+\.\d+\.\d+$/.test(m?.version || '')) bad.push('its version is missing');
  for (const e of need.accepts) if (!list(m?.accepts).includes(e)) bad.push(`it does not accept ${e}`);
  return bad;
}
const summary = (m) => ({ version: m.version, contract: m.contract, capabilities: list(m.capabilities), publishes: list(m.publishes), accepts: list(m.accepts) });

/**
 * Where an engine may live: on this server ("self:/content"), or on an https
 * host the owner has allowed in ENGINE_ALLOWED_HOSTS. Anything else could turn
 * the gateway into a way into other systems. Returns the address, or null.
 */
function resolveUrl(baseUrl, env = process.env) {
  const self = /^self:(\/[a-z-]+)$/.exec(baseUrl || '');
  if (self) return `${env.ENGINES_SELF_URL || 'http://127.0.0.1:4000'}${self[1]}`;
  let url;
  try { url = new URL(baseUrl); } catch { return null; }
  const hosts = String(env.ENGINE_ALLOWED_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || !hosts.includes(url.host)) return null;
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}
const isSelf = (baseUrl) => String(baseUrl).startsWith('self:');

function checkEvent(e) {
  const bad = [];
  if (!EVENT_TYPES.includes(e?.type)) bad.push('type');
  if (typeof e?.eventId !== 'string' || e.eventId.length < 8 || e.eventId.length > 200) bad.push('eventId');
  if (Number.isNaN(Date.parse(e?.occurredAt))) bad.push('occurredAt');
  if (!e?.data || typeof e.data !== 'object') bad.push('data');
  return bad;
}

module.exports = { REQUIRED, checkManifest, summary, resolveUrl, isSelf, checkEvent };
