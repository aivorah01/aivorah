// Lists longer than Supabase gives in one answer (backend/shared/bigReads.js),
// against a small stand-in that has the same two limits.
const { test } = require('node:test');
const assert = require('node:assert');
const { bigReads } = require('../shared/bigReads');
const { keepFor } = require('../shared/keepFor');

const ROOT = 'https://db.test/rest/v1/';
const people = Array.from({ length: 2500 }, (_, i) => ({ id: `u${String(i).padStart(5, '0')}`, xp: (i * 7919) % 5000 }));
function supabase() {
  const calls = [];
  const fetchIt = async (input, init = {}) => {
    const url = new URL(input);
    calls.push({ method: init.method || 'GET', length: input.length, url });
    if (input.length > 8000) return new Response('{"message":"URI too long"}', { status: 414 });
    const q = url.searchParams;
    let rows = people;
    const ids = /^in\.\((.*)\)$/.exec(q.get('id') || '');
    if (ids) { const want = new Set(ids[1].split(',').map((s) => s.replace(/"/g, ''))); rows = rows.filter((r) => want.has(r.id)); }
    if ((q.get('order') || '').startsWith('xp.desc')) rows = [...rows].sort((a, b) => b.xp - a.xp || a.id.localeCompare(b.id));
    const total = rows.length;
    const from = Number(q.get('offset') || 0);
    rows = rows.slice(from, from + Math.min(1000, Number(q.get('limit') || 1000)));
    const headers = { 'content-type': 'application/json', 'content-range': `${rows.length ? `${from}-${from + rows.length - 1}` : '*'}/${total}` };
    if (init.method === 'HEAD') return new Response(null, { status: 200, headers });
    if (init.method === 'PATCH') return new Response(null, { status: 204, headers });
    return new Response(JSON.stringify(rows), { status: 200, headers });
  };
  return { calls, get: bigReads(fetchIt, 'https://db.test/') };
}
const inList = (n) => `id=${encodeURIComponent(`in.(${people.slice(0, n).map((p) => p.id).join(',')})`)}`;

test('a list of 2,500 people is complete, each once', async () => {
  const { get, calls } = supabase();
  const rows = await (await get(`${ROOT}users?select=id`)).json();
  assert.equal(new Set(rows.map((r) => r.id)).size, 2500);
  assert.equal(rows.length, 2500);
  assert.equal(calls.length, 3);
  assert.equal(calls[1].url.searchParams.get('order'), 'id'); // the same order for every page
});

test('a limit the service asked for is kept, and a single person is one call', async () => {
  const { get, calls } = supabase();
  assert.equal((await (await get(`${ROOT}users?select=id&limit=5`)).json()).length, 5);
  assert.equal((await (await get(`${ROOT}users?select=id&${inList(1)}`)).json()).length, 1);
  assert.equal(calls.length, 2);
});

test('2,000 ids in one filter are asked for in parts, and the answer is whole', async () => {
  const { get, calls } = supabase();
  const res = await get(`${ROOT}users?select=id&${inList(2000)}`);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).length, 2000);
  assert.equal(res.headers.get('content-range'), '0-1999/2000');
  assert.ok(calls.length > 1 && calls.every((c) => c.length <= 7600));
});

test('the best 50 of 2,000 are the same as if asked at once', async () => {
  const { get } = supabase();
  const rows = await (await get(`${ROOT}users?select=id,xp&order=xp.desc&limit=50&${inList(2000)}`)).json();
  const want = people.slice(0, 2000).sort((a, b) => b.xp - a.xp).slice(0, 50).map((r) => r.xp);
  assert.deepEqual(rows.map((r) => r.xp), want);
});

test('counting and changing with a long list also work', async () => {
  const { get, calls } = supabase();
  assert.match((await get(`${ROOT}users?${inList(1500)}`, { method: 'HEAD' })).headers.get('content-range'), /\/1500$/);
  const before = calls.length;
  assert.equal((await get(`${ROOT}users?${inList(1500)}`, { method: 'PATCH', body: '{}' })).status, 204);
  assert.ok(calls.length - before > 1);
});

test('an error stays an error, and other addresses are not touched', async () => {
  const broken = bigReads(async () => new Response('{"message":"no"}', { status: 500 }), 'https://db.test');
  assert.equal((await broken(`${ROOT}users?${inList(2000)}`)).status, 500);
  let seen;
  const other = bigReads(async (u) => { seen = u; return new Response('ok'); }, 'https://db.test');
  const long = `https://elsewhere.test/x?${'a'.repeat(9000)}`;
  await other(long);
  assert.equal(seen, long);
});

test('a remembered answer is loaded once; nothing found and errors are not remembered', async () => {
  const kept = keepFor(1000);
  let loads = 0;
  const load = async () => { loads += 1; return 'x'; };
  assert.deepEqual(await Promise.all([kept.get('a', load), kept.get('a', load)]), ['x', 'x']);
  assert.equal(loads, 1);
  await kept.get('b', async () => { loads += 1; return null; });
  await kept.get('b', load);
  assert.equal(loads, 3);
  await assert.rejects(kept.get('c', async () => { throw new Error('no'); }));
  assert.equal(await kept.get('c', load), 'x');
});
