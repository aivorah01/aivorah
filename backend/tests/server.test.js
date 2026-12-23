// Every service answers under its own path, and only there.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
Object.assign(process.env, { BACKGROUND_JOBS: 'off' });
for (const k of ['SUPABASE_URL', 'QDRANT_URL']) process.env[k] ||= 'http://localhost:1';
for (const k of ['SUPABASE_SERVICE_KEY', 'QDRANT_API_KEY', 'GROQ_API_KEY', 'ENCRYPTION_KEY']) process.env[k] ||= 'test';
const { server, matchService, SERVICES } = require('../server');

let base;
before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
after(() => { server.close(); setTimeout(() => process.exit(), 500); });

test('the prefix comes off and the query stays', () => {
  assert.deepEqual(matchService('/auth/user/sync?a=1'), { name: 'auth', url: '/user/sync?a=1' });
  assert.deepEqual(matchService('/auth'), { name: 'auth', url: '/' });
  assert.deepEqual(matchService('/auth?a=1'), { name: 'auth', url: '/?a=1' });
  assert.equal(matchService('/authx/user'), null);
  assert.equal(matchService('/constructor/x'), null);
});

test('all 24 services answer /health as themselves', async () => {
  assert.equal(SERVICES.length, 24);
  for (const name of SERVICES) {
    const r = await fetch(`${base}/${name}/health`);
    assert.equal(r.status, 200, name);
    assert.match(await r.text(), new RegExp(`aivorah-${name}`), name);
  }
});

test('the server has its own health check and rejects unknown paths', async () => {
  assert.equal((await fetch(`${base}/health`)).status, 200);
  assert.equal((await fetch(`${base}/nope/x`)).status, 404);
});
