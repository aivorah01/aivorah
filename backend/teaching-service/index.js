require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { context, errors } = require('./middleware/context');
const supabase = require('./services/supabase');
const { version } = require('./package.json');
const policy = require('./domain/policy');
const events = require('./domain/events');
const openapi = require('./docs/openapi.json');

const app = express();
app.use(cors({ exposedHeaders: ['x-correlation-id', 'Retry-After'] }));
app.use(context);
app.use(express.json({ limit: '64kb' }));

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'aivorah-teaching-service' }));
app.get('/ready', async (_req, res) => {
  let ok = false;
  try { ok = !(await supabase.from('teaching_sessions').select('id').limit(1)).error; } catch { /* not ready */ }
  res.status(ok ? 200 : 503).json({ status: ok ? 'ready' : 'not_ready', service: 'aivorah-teaching-service' });
});
app.get('/version', (_req, res) => res.json({
  engine: 'teaching', version, contract: 'teaching.v1', apiContract: openapi.info.version, policy: policy.VERSION, capabilities: ['path', 'lessons', 'practice'], publishes: [], accepts: [events.TYPE],
}));
app.get('/openapi.json', (_req, res) => res.json(openapi));
app.use('/v1', require('./routes/v1'));
app.use((_req, res) => res.status(404).json({ error: 'Not found', code: 'not_found' }));
app.use(errors);

const PORT = process.env.PORT || 3027;
if (require.main === module) app.listen(PORT, () => console.log(`Aivorah Teaching service on http://localhost:${PORT}`));

module.exports = app;
