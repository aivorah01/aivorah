// Lets every service read and write more people than one Supabase call allows.
//
// Supabase has two limits that nobody notices with a few hundred accounts:
//  - an answer stops after 1,000 rows, without any error, so "all students"
//    silently misses everyone after the first thousand;
//  - an address that is too long is refused, so .in('student_id', ids) fails
//    once there are a few hundred ids.
// server.js puts this in front of fetch before the services make their Supabase
// clients. A long list is asked for in parts and a full page is followed by the
// next one; the service gets one answer, as before. A call with its own .limit()
// or .range() keeps that size. All other calls pass through untouched.

const PAGE = 1000;
const MAX_ROWS = 50000;
const MAX_URL = 7500;
const AT_ONCE = 4;

// Pages only fit together when the order is the same each time, so the key of
// the table is added as the last thing to sort by.
const KEYS = {
  users: 'id', parent_children: 'id', student_stats: 'student_id', teacher_student: 'teacher_id,student_id,subject',
  user_preferences: 'user_email', assignments: 'id', assignment_submissions: 'id', challenge_assignments: 'id',
  topic_attempts: 'id', schedule_events: 'id', notifications: 'id', messages: 'id', message_reactions: 'id', student_daily_log: 'id',
  attendance_records: 'id',
};

const isList = (v) => /^in\.\(.*\)$/s.test(v);
const listItems = (v) => [...new Set(v.slice(4, -1).match(/"(?:[^"\\]|\\.)*"|[^,]+/g) || [])];

/** '0-999/1500' → { count: 1000, total: 1500 } */
function readRange(res) {
  const m = /^(?:(\d+)-(\d+)|\*)\/(\d+|\*)$/.exec(res.headers.get('content-range') || '');
  if (!m) return { count: 0, total: null };
  return { count: m[1] === undefined ? 0 : m[2] - m[1] + 1, total: m[3] === '*' ? null : Number(m[3]) };
}

function answer(first, rows, total) {
  const headers = new Headers(first.headers);
  for (const h of ['content-length', 'content-encoding', 'transfer-encoding']) headers.delete(h);
  headers.set('content-range', `${rows.length ? `0-${rows.length - 1}` : '*'}/${total ?? '*'}`);
  return new Response(JSON.stringify(rows), { status: 200, headers });
}

/** Sorts joined parts the way the database would: nulls last going up, first going down. */
function sorter(order) {
  const by = order.split(',').map((part) => {
    const [column, ...how] = part.split('.');
    const down = how.includes('desc');
    return { column, down, nullsFirst: how.includes('nullsfirst') || (down && !how.includes('nullslast')) };
  });
  return (a, b) => {
    for (const { column, down, nullsFirst } of by) {
      const x = a[column] ?? null; const y = b[column] ?? null;
      if (x === y) continue;
      if (x === null || y === null) return (x === null) === nullsFirst ? -1 : 1;
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'en');
      if (c) return down ? -c : c;
    }
    return 0;
  };
}

function bigReads(realFetch, supabaseUrl) {
  const root = `${String(supabaseUrl || '').replace(/\s+/g, '').replace(/\/$/, '')}/rest/v1/`;

  /** One read, followed to its last page. */
  async function readAll(url, init) {
    const first = await realFetch(url.toString(), init);
    if (!first.ok) return first;
    const range = readRange(first);
    if (range.count < PAGE) return first;
    const rows = await first.json();
    let got = range.count;
    while (got === PAGE && rows.length < MAX_ROWS) {
      const next = new URL(url); next.searchParams.set('offset', rows.length); next.searchParams.set('limit', PAGE);
      const res = await realFetch(next.toString(), init);
      if (!res.ok) return res;
      const page = await res.json();
      got = page.length;
      rows.push(...page);
    }
    if (rows.length >= MAX_ROWS) console.error(`[bigReads] ${url.pathname}: stopped at ${MAX_ROWS} rows`);
    return answer(first, rows, range.total);
  }

  /** Splits the longest .in() list of an address that is too long; null when there is none. */
  function parts(url) {
    const lists = [...url.searchParams].filter(([, v]) => isList(v)).sort((a, b) => b[1].length - a[1].length);
    if (!lists.length) return null;
    const [name, value] = lists[0];
    if (url.searchParams.getAll(name).length > 1) return null;
    const items = listItems(value);
    const at = (some) => { const u = new URL(url); u.searchParams.set(name, `in.(${some.join(',')})`); return u; };
    const room = MAX_URL - at([]).toString().length;
    if (room < 500) return null;
    const out = []; let some = []; let size = 0;
    for (const item of items) {
      const length = encodeURIComponent(item).length + 3; // the comma
      if (some.length && size + length > room) { out.push(at(some)); some = []; size = 0; }
      some.push(item); size += length;
    }
    if (some.length) out.push(at(some));
    return out;
  }

  async function inParts(urls, init, method) {
    const write = method !== 'GET' && method !== 'HEAD';
    const answers = new Array(urls.length);
    let next = 0; let failed = null;
    const worker = async () => {
      while (next < urls.length && !failed) {
        const i = next; next += 1;
        const res = await (method === 'GET' && !urls[i].searchParams.has('limit') ? readAll(urls[i], init) : realFetch(urls[i].toString(), init));
        if (!res.ok) { failed ||= res; return; }
        answers[i] = res;
      }
    };
    await Promise.all(Array.from({ length: write ? 1 : Math.min(AT_ONCE, urls.length) }, worker));
    if (failed) return failed;
    const totals = answers.map((r) => readRange(r).total);
    const total = totals.includes(null) ? null : totals.reduce((a, b) => a + b, 0);
    if (method === 'HEAD' || answers[0].status === 204) {
      const headers = new Headers(answers[0].headers); headers.set('content-range', `*/${total ?? '*'}`);
      return new Response(null, { status: answers[0].status, headers });
    }
    const bodies = await Promise.all(answers.map((r) => r.text()));
    if (bodies.every((b) => !b)) return new Response(null, { status: answers[0].status, headers: answers[0].headers });
    return answer(answers[0], bodies.flatMap((b) => JSON.parse(b)), total);
  }

  return async function fetchBig(input, init = {}) {
    if (typeof input !== 'string' || !input.startsWith(root) || input.startsWith(`${root}rpc/`)) return realFetch(input, init);
    const method = (init.method || 'GET').toUpperCase();
    if (!['GET', 'HEAD', 'PATCH', 'DELETE'].includes(method)) return realFetch(input, init);
    const headers = new Headers(init.headers);
    if (headers.has('range') || (headers.get('accept') || '').includes('vnd.pgrst.object')) return realFetch(input, init);

    const url = new URL(input);
    const limit = url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : null;
    const offset = Number(url.searchParams.get('offset') || 0);
    const key = KEYS[url.pathname.slice(url.pathname.lastIndexOf('/') + 1)];
    if (method === 'GET' && limit === null && key) {
      const order = url.searchParams.get('order');
      const missing = key.split(',').filter((k) => !(order || '').split(',').some((o) => o.split('.')[0] === k));
      if (missing.length) url.searchParams.set('order', [order, ...missing].filter(Boolean).join(','));
    }

    if (input.length > MAX_URL) {
      const asked = new URL(url);
      if (limit !== null) { asked.searchParams.delete('offset'); asked.searchParams.set('limit', offset + limit); }
      const urls = parts(asked);
      if (urls && urls.length > 1) {
        const res = await inParts(urls, init, method);
        const order = new URL(input).searchParams.get('order');
        if (!res.ok || method !== 'GET' || (!order && limit === null)) return res;
        const total = readRange(res).total;
        let rows = await res.json();
        if (order) rows.sort(sorter(order));
        if (limit !== null) rows = rows.slice(offset, offset + limit);
        return answer(res, rows, total);
      }
    }
    if (method === 'GET' && limit === null) return readAll(url, init);
    return realFetch(input, init);
  };
}

module.exports = { bigReads };
