const WebSocket = require('ws');
const firebaseAdmin = require('./firebaseAdmin');

// email (lowercased) -> Set<WebSocket>
const connectionsByEmail = new Map();

// Who is connected comes only from the Firebase sign-in. An email alone proves
// nothing: anyone who knew one could listen in.
async function signedInEmail(token) {
  if (!firebaseAdmin || typeof token !== 'string') return null;
  try {
    return (await firebaseAdmin.auth().verifyIdToken(token)).email?.toLowerCase() || null;
  } catch {
    return null;
  }
}

function attach(server) {
  const wss = new WebSocket.Server({ server, path: '/messages/realtime' });

  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });

    ws.on('message', async (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (msg?.type !== 'auth' || ws.email || ws.checking) return;
      ws.checking = true;
      const email = await signedInEmail(msg.token);
      ws.checking = false;
      if (!email) return ws.close(4401, 'Sign in required');
      if (ws.readyState !== WebSocket.OPEN) return; // left while we checked
      ws.email = email;
      if (!connectionsByEmail.has(email)) connectionsByEmail.set(email, new Set());
      connectionsByEmail.get(email).add(ws);
    });

    ws.on('close', () => {
      if (ws.email && connectionsByEmail.has(ws.email)) {
        connectionsByEmail.get(ws.email).delete(ws);
        if (connectionsByEmail.get(ws.email).size === 0) connectionsByEmail.delete(ws.email);
      }
    });
  });

  // Drop dead connections (e.g. client crashed without a close frame).
  const heartbeat = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (ws.isAlive === false) return ws.terminate();
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);
  heartbeat.unref();
  wss.on('close', () => clearInterval(heartbeat));

  return wss;
}

function pushToUser(email, payload) {
  if (!email) return;
  const sockets = connectionsByEmail.get(email.toLowerCase());
  if (!sockets || sockets.size === 0) return;
  const data = JSON.stringify(payload);
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) ws.send(data);
  }
}

module.exports = { attach, pushToUser };
