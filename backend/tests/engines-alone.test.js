// Each learning engine runs by itself, as its own process, without the others,
// the gateway or a database; and no engine touches another engine's data or code.
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');

const BACKEND = path.join(__dirname, '..');
const ENGINES = {
  assessment: { contract: 'assessment.v1', tables: /^assessment_/, asks: '/v1/concepts' },
  content: { contract: 'content.v1', tables: /^content_/, asks: '/v1/admin/lessons' },
  teaching: { contract: 'teaching.v1', tables: /^teaching_/, asks: '/v1/path' },
  engines: { contract: 'registry.v1', tables: /^engine_/, asks: '/v1/admin/engines' },
};
const OWNED = /^(assessment|content|teaching|engine)_/;
const running = [];
after(() => running.forEach((p) => p.kill()));

const freePort = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const until = async (check) => { for (let i = 0; i < 100; i += 1) { const v = await check().catch(() => null); if (v) return v; await new Promise((r) => { setTimeout(r, 100); }); } throw new Error('did not start'); };

for (const [name, want] of Object.entries(ENGINES)) {
  test(`${name} starts alone and says honestly that it has no database`, async () => {
    const port = await freePort();
    const { PATH, HOME, SystemRoot } = process.env;
    const p = spawn(process.execPath, ['index.js'], { cwd: path.join(BACKEND, `${name}-service`), stdio: 'pipe', env: { PATH, HOME, SystemRoot, PORT: String(port), BACKGROUND_JOBS: 'off', SUPABASE_URL: 'http://127.0.0.1:1', SUPABASE_SERVICE_KEY: 'top-secret-value' } });
    running.push(p);
    let output = '';
    for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { output += d; });
    const base = `http://127.0.0.1:${port}`;
    const get = async (url, headers) => { const r = await fetch(base + url, { headers }); return { status: r.status, body: await r.text() }; };

    const health = await until(() => get('/health'));
    assert.match(health.body, new RegExp(`aivorah-${name}-service`));
    const version = JSON.parse((await get('/version')).body);
    assert.equal(version.contract, want.contract);
    assert.match(version.version, /^\d+\.\d+\.\d+$/);
    assert.ok(JSON.parse((await get('/openapi.json')).body).paths);
    assert.equal((await get('/ready')).status, 503);
    const closed = [await get(want.asks), await get(want.asks, { authorization: 'Bearer made-up' })];
    for (const r of closed) assert.ok([401, 403, 503].includes(r.status), `${want.asks} answered ${r.status}`);
    assert.doesNotMatch(output + closed.map((r) => r.body).join(), /top-secret-value/);
  });
}

const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
  if (['node_modules', 'tests', 'scripts'].includes(f.name)) return [];
  const at = path.join(dir, f.name);
  return f.isDirectory() ? files(at) : at.endsWith('.js') ? [at] : [];
});

test('no engine reads another engine\'s tables or loads its code', () => {
  for (const [name, { tables }] of Object.entries(ENGINES)) {
    const root = path.join(BACKEND, `${name}-service`);
    let seen = 0;
    for (const file of files(root)) {
      const code = fs.readFileSync(file, 'utf8');
      for (const [, table] of code.matchAll(/\.(?:from|rpc)\(\s*['"`](\w+)/g)) {
        if (!OWNED.test(table)) continue; // people, schools and classes belong to the app
        assert.match(table, tables, path.relative(BACKEND, file));
        seen += 1;
      }
      for (const [, target] of code.matchAll(/require\(\s*['"`](\.[^'"`]+)/g)) assert.ok(path.resolve(path.dirname(file), target).startsWith(root), `${path.relative(BACKEND, file)} loads ${target}`);
    }
    assert.ok(seen > 0, `${name}: no table found, so this test looked in the wrong place`);
  }
});
