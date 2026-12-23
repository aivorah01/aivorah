require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { context, errors, log } = require('./middleware/context');
const supabase = require('./services/supabase');
const { version } = require('./package.json');
const { content, config, blueprints, refreshContent } = require('./services/catalogue');
const { TYPE } = require('./services/events');
const openapi = require('./docs/openapi.json');

const app = express();
app.use(cors({ exposedHeaders: ['x-correlation-id', 'Retry-After'] }));
app.use(context);
app.use(express.json({ limit: '64kb' }));

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'aivorah-assessment-service' }));
// Ready = the database answers and its tables are there.
app.get('/ready', async (_req, res) => {
  let ok = false;
  try { ok = !(await supabase.from('assessment_items').select('item_id').limit(1)).error; } catch { /* not ready */ }
  res.status(ok ? 200 : 503).json({ status: ok ? 'ready' : 'not_ready', service: 'aivorah-assessment-service' });
});
app.get('/version', (_req, res) => res.json({
  engine: 'assessment', version, contract: 'assessment.v1', capabilities: ['checks', 'mastery', 'learner-model'], publishes: [TYPE], accepts: [], apiContract: openapi.info.version, contentContract: content.contract,
  contentVersion: content.version, masteryConfig: config.version, blueprints: blueprints.version,
}));
app.get('/openapi.json', (_req, res) => res.json(openapi));
app.use('/v1', require('./routes/v1'));
app.use((_req, res) => res.status(404).json({ error: 'Not found', code: 'not_found' }));
app.use(errors);

const DAY = 24 * 60 * 60 * 1000;
/** Once a day: forget the words of written answers older than the limit (scores stay). */
app.startBackground = () => {
  const days = Number(process.env.ASSESSMENT_TEXT_RETENTION_DAYS) || 365;
  const purge = async () => {
    const { data, error } = await supabase.rpc('assessment_purge_text', { p_days: days });
    log(error ? 'error' : 'info', { event: 'text_purge', removed: data ?? null, dbCode: error?.code });
  };
  // The Content Engine owns the skill map. The file is the copy used until it answers.
  setTimeout(refreshContent, 5_000).unref();
  setInterval(refreshContent, 10 * 60_000).unref();
  setTimeout(purge, 60_000).unref();
  setInterval(purge, DAY).unref();
};

const PORT = process.env.PORT || 3025;
if (require.main === module) {
  app.listen(PORT, () => console.log(`Aivorah Assessment service on http://localhost:${PORT}`));
  app.startBackground();
}

module.exports = app;
