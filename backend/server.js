// The one Aivorah backend server. It runs all 24 services in a single process,
// each under its own path: /auth/..., /messages/..., /learning-paths/...
//
// The path prefix is removed before a service sees the request, so every
// service keeps the exact routes it has when run on its own
// (POST /auth/user/sync reaches auth-service as POST /user/sync).
// Settings: backend/.env (see README.md).
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const http = require('http');

// Before the services load: they take fetch when they make their Supabase client.
globalThis.fetch = require('./shared/bigReads').bigReads(globalThis.fetch, process.env.SUPABASE_URL);
// A second Groq key takes over when the first has reached its limit.
globalThis.fetch = require('./shared/groqKeys').withGroqKeys(globalThis.fetch);

const PORT = process.env.PORT || 4000;

// Services call each other through this same server.
const SELF = `http://127.0.0.1:${PORT}`;
const { createAccess, withInternalKey } = require('./shared/access');
globalThis.fetch = withInternalKey(globalThis.fetch, SELF);
process.env.AUTH_SERVICE_URL = `${SELF}/auth`;
process.env.AI_COACH_SERVICE_URL = `${SELF}/ai-coach`;
process.env.LEARNING_PATHS_SERVICE_URL = `${SELF}/learning-paths`;
process.env.LEARNING_PATHS_SERVER_URL = `${SELF}/learning-paths`;
process.env.MESSAGES_SERVICE_URL = `${SELF}/messages`;
process.env.WORLD_AND_YOU_SERVICE_URL = `${SELF}/world-and-you`;
// The learning engines reach each other through the gateway, so an engine can be
// replaced in the registry alone. The secret is new at every start and never leaves this process.
process.env.ENGINES_SELF_URL = SELF;
process.env.CONTENT_ENGINE_URL = `${SELF}/engines/v1/route/content`;
process.env.ASSESSMENT_ENGINE_URL = `${SELF}/engines/v1/route/assessment`;
process.env.ENGINE_EVENTS_URL = `${SELF}/engines/v1/events`;
process.env.ENGINE_SERVICE_TOKEN = require('crypto').randomUUID();

// current-affairs-service is not here: its API lives in world-and-you.
const SERVICES = [
  'ai-coach', 'assessment', 'assignments', 'attendance', 'auth', 'bedtime-stories',
  'challenges', 'content', 'daily-habits', 'engines', 'help-center', 'leaderboard', 'learning-paths',
  'messages', 'parental-controls', 'platform-admin', 'profile', 'schedule',
  'school-admin', 'students', 'teacher-dashboard', 'teaching', 'timetable-resources', 'world-and-you',
];
const apps = new Map(SERVICES.map((name) => [name, require(`./${name}-service`)]));

// Who may call what is decided here, before a service sees the request.
const checkAccess = createAccess({
  supabase: require('./students-service/services/supabase'),
  verifyIdToken: (token) => require('./profile-service/services/firebaseToken').verifyIdToken(token),
  adminEmails: require('./platform-admin-service/middleware/auth').getAllowedAdminEmails,
});

/** '/auth/user/sync?x=1' → { name: 'auth', url: '/user/sync?x=1' }; null when no service matches. */
function matchService(url) {
  const m = /^\/([a-z-]+)(?=[/?]|$)(.*)$/.exec(url);
  if (!m || !apps.has(m[1])) return null;
  return { name: m[1], url: m[2].startsWith('/') ? m[2] : `/${m[2]}` };
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  const match = matchService(req.url);
  if (match) {
    const refused = await checkAccess(req, res, match.name, match.url);
    if (refused) return sendJson(res, refused.status, { error: refused.error });
    req.url = match.url;
    req.servicePrefix = `/${match.name}`; // for services that build links to themselves
    return apps.get(match.name)(req, res);
  }
  if (/^\/(health)?(\?|$)/.test(req.url)) {
    return sendJson(res, 200, { status: 'ok', service: 'aivorah-backend', services: SERVICES });
  }
  return sendJson(res, 404, { error: 'Unknown service path' });
});

// Live messages: wss://<host>/messages/messages/realtime. The prefix comes off
// before the messages service's own WebSocket handler checks the path.
server.on('upgrade', (req) => {
  const match = matchService(req.url);
  if (match && match.name === 'messages') req.url = match.url;
});

if (require.main === module) {
  // One service's forgotten promise must not take the other 23 down.
  process.on('unhandledRejection', (err) => console.error('[backend] unhandled rejection:', err));

  require('./messages-service/services/realtime').attach(server);
  server.listen(PORT, () => {
    console.log(`Aivorah backend: ${SERVICES.length} services on port ${PORT}`);
    if (process.env.BACKGROUND_JOBS === 'off') return;
    // Upload queues, scheduled announcements, daily content.
    for (const app of apps.values()) if (app.startBackground) app.startBackground();
  });
}

module.exports = { server, matchService, SERVICES };
