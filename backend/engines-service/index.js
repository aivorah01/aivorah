require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { context, errors } = require('./middleware/context');
const supabase = require('./services/supabase');
const { version } = require('./package.json');
const { REQUIRED } = require('./domain/contracts');
const openapi = require('./docs/openapi.json');

const app = express();
app.use(cors({ exposedHeaders: ['x-correlation-id', 'Retry-After'] }));
app.use(context);
app.use(express.json({ limit: '256kb' }));

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'aivorah-engines-service' }));
app.get('/ready', async (_req, res) => {
  let ok = false;
  try { ok = !(await supabase.from('engine_registry').select('id').limit(1)).error; } catch { /* not ready */ }
  res.status(ok ? 200 : 503).json({ status: ok ? 'ready' : 'not_ready', service: 'aivorah-engines-service' });
});
app.get('/version', (_req, res) => res.json({
  engine: 'registry', version, contract: 'registry.v1', apiContract: openapi.info.version, needs: Object.fromEntries(Object.entries(REQUIRED).map(([id, r]) => [id, r.contract])),
}));
app.get('/openapi.json', (_req, res) => res.json(openapi));
app.use('/v1', require('./routes/v1'));
app.use((_req, res) => res.status(404).json({ error: 'Not found', code: 'not_found' }));
app.use(errors);

const PORT = process.env.PORT || 3028;
if (require.main === module) app.listen(PORT, () => console.log(`Aivorah Engine registry on http://localhost:${PORT}`));

module.exports = app;
