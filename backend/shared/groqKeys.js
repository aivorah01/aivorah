// Lets every service use more than one Groq key.
//
// Groq limits each account per minute and per day. server.js puts this in front
// of fetch before the services load: when GROQ_API_KEY has reached its limit (or
// Groq refuses it), the same request is sent again with GROQ_API_KEY_1, then _2 …
// The keys must come from different Groq accounts, because two keys of one
// account share the same limit. With one key set, nothing changes.
// A Groq client must be made with { fetch: groqFetch } to pass through here,
// because the older groq-sdk versions bring their own fetch.

const NAMES = ['GROQ_API_KEY', 'GROQ_API_KEY_1', 'GROQ_API_KEY_2', 'GROQ_API_KEY_3', 'GROQ_API_KEY_4', 'GROQ_API_KEY_5'];
const groqKeys = () => [...new Set(NAMES.map((n) => (process.env[n] || '').trim()).filter(Boolean))];

const TRY_NEXT = new Set([401, 403, 429]);
const isGroq = (input) => typeof input === 'string' ? input.startsWith('https://api.groq.com/')
  : input instanceof URL && input.host === 'api.groq.com';
// A stream can be read only once, so such a request cannot be sent again.
const canRepeat = (body) => body == null || typeof body === 'string' || body instanceof FormData
  || body instanceof URLSearchParams || body instanceof Blob || ArrayBuffer.isView(body);

function withGroqKeys(fetchFn) {
  return async function fetchWithGroqKeys(input, init = {}) {
    if (!isGroq(input)) return fetchFn(input, init);
    const headers = new Headers(init.headers);
    const used = (headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const others = groqKeys().filter((k) => k !== used);
    let res = await fetchFn(input, init);
    if (!canRepeat(init.body)) return res;
    for (const key of others) {
      if (!TRY_NEXT.has(res.status)) return res;
      headers.set('authorization', `Bearer ${key}`);
      const next = await fetchFn(input, { ...init, headers }).catch((e) => {
        if (init.signal?.aborted) throw e;
        return null;
      });
      // When no key works, the service sees the first key's answer with its waiting time.
      if (next && !TRY_NEXT.has(next.status)) { res.body?.cancel().catch(() => {}); return next; }
      next?.body?.cancel().catch(() => {});
    }
    return res;
  };
}

// Looked up at each call, so it is the wrapped fetch of server.js.
const groqFetch = (input, init) => globalThis.fetch(input, init);

module.exports = { withGroqKeys, groqFetch, groqKeys };
