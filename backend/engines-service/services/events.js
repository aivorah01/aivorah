// Passes an event to every engine that accepts it. The same event sent twice is
// delivered once; one that could not be delivered is tried again when it is
// sent again or from the admin page.
const supabase = require('./supabase');
const { ApiError, must } = require('./errors');
const { checkEvent } = require('../domain/contracts');
const registry = require('./registry');
const gateway = require('./gateway');
const { log } = require('../middleware/context');

async function deliver(row, correlationId) {
  const deliveries = { ...row.deliveries };
  const targets = (await registry.active()).filter((r) => r.status === 'active' && (r.manifest.accepts || []).includes(row.type));
  for (const t of targets) {
    if (deliveries[t.engine_id] === 'delivered') continue;
    let ok = false;
    try {
      const res = await gateway.send({
        engineId: t.engine_id, path: '/v1/events', method: 'POST', body: row.payload, correlationId,
        headers: { 'content-type': 'application/json', 'idempotency-key': row.event_id, 'x-engine-token': process.env.ENGINE_SERVICE_TOKEN },
      });
      ok = res.status >= 200 && res.status < 300;
      if (!ok) log('error', { event: 'event_refused', correlationId, target: t.engine_id, status: res.status });
    } catch (err) {
      log('error', { event: 'event_not_delivered', correlationId, target: t.engine_id, code: err.code || err.name });
    }
    deliveries[t.engine_id] = ok ? 'delivered' : 'failed';
  }
  const done = Object.values(deliveries).every((d) => d === 'delivered');
  must(await supabase.from('engine_events').update({ deliveries, delivered: done, attempts: row.attempts + 1 }).eq('event_id', row.event_id));
  return { deliveries, delivered: done };
}

async function publish(event, correlationId) {
  const problems = checkEvent(event);
  if (problems.length) throw new ApiError(400, 'event_not_valid', 'This event is not valid.', { problems });
  const { data, error } = await supabase.from('engine_events').insert({ event_id: event.eventId, type: event.type, payload: event, correlation_id: correlationId }).select('*').maybeSingle();
  let row = data;
  const duplicate = error?.code === '23505';
  if (duplicate) row = must(await supabase.from('engine_events').select('*').eq('event_id', event.eventId).maybeSingle());
  else must({ data, error });
  if (duplicate && row.delivered) return { duplicate: true, deliveries: row.deliveries, delivered: true };
  return { duplicate, ...(await deliver(row, correlationId)) };
}

async function recent() {
  const waiting = must(await supabase.from('engine_events').select('event_id, type, attempts, received_at').eq('delivered', false).order('received_at', { ascending: false }).limit(50));
  return { waiting: waiting.map((w) => ({ id: w.event_id, type: w.type, attempts: w.attempts, receivedAt: w.received_at })) };
}
async function retryWaiting(correlationId) {
  const rows = must(await supabase.from('engine_events').select('*').eq('delivered', false).order('received_at').limit(50));
  let delivered = 0;
  for (const r of rows) if ((await deliver(r, correlationId)).delivered) delivered += 1;
  return { tried: rows.length, delivered };
}

module.exports = { publish, recent, retryWaiting };
