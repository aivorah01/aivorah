// Groq chat for the book builders: JSON answers from the book's text, with key rotation and a rest after a 429.
// Keys: GROQ_API_KEY and GROQ_API_KEY_1..4 from the environment.
const GROQ_MODELS = ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const restedUntil = {};

const groqKeys = () => [...new Set(['GROQ_API_KEY', 'GROQ_API_KEY_1', 'GROQ_API_KEY_2', 'GROQ_API_KEY_3', 'GROQ_API_KEY_4']
  .map((k) => (process.env[k] || '').trim()).filter(Boolean))];

// The prompt with the book's text added page by page (pages end with a form feed), for a model that cannot read the PDF.
const withBookText = (text, bookText) => {
  const body = String(bookText).split('\f').map((t) => t.trim())
    .map((t, i) => (t ? `=== Page ${i + 1} ===\n${t}` : '')).filter(Boolean).join('\n\n');
  return `${text.replace('The attached PDF is', 'The book text below (taken from the PDF, page by page) is')}\n\nBOOK TEXT:\n${body}`;
};

// How long Groq asks us to wait after a 429 ("Please try again in 3m13.1s"), plus 2 s; a minute if it does not say.
// Its daily token limit refills gradually, so waiting exactly this long (not hours) keeps a long build moving.
function groqWait(message) {
  const m = String(message || '').match(/try again in (?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/i);
  const ms = m ? ((Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0)) * 1000 : 0;
  return (ms || 60e3) + 2000;
}

async function groqChat(text) {
  const keys = groqKeys();
  if (!keys.length) throw new Error('no GROQ_API_KEY');
  let lastErr = '';
  // Groq limits are per minute: keep trying for about 10 minutes before giving up.
  for (let round = 0; round < 15; round += 1) {
    let tried = false;
    for (const model of GROQ_MODELS) {
      for (let k = 0; k < keys.length; k += 1) {
        const slot = `${keys[k].slice(-6)}|${model}`;
        if ((restedUntil[slot] || 0) > Date.now()) continue;
        tried = true;
        const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${keys[k]}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, messages: [{ role: 'user', content: text }], response_format: { type: 'json_object' }, temperature: 0.2, max_tokens: 32000 }),
          signal: AbortSignal.timeout(420000),
        }).catch((e) => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }));
        const j = await r.json().catch(() => ({}));
        if (r.ok) return { model, key: k, text: j.choices?.[0]?.message?.content || '' };
        const msg = j.error?.message || '';
        lastErr = `key${k} ${model} ${r.status} ${msg.slice(0, 120)}`;
        if (r.status === 429) restedUntil[slot] = Date.now() + groqWait(msg);
        else if (r.status >= 500 || r.status === 0) await sleep(5000);
        // A model this key has no access to: stop trying it on this key.
        else if (r.status === 404) restedUntil[slot] = Date.now() + 24 * 3600e3;
      }
    }
    // Every key is resting (Groq said when each may try again): wait for the first one instead of using up a round.
    if (!tried) {
      const next = Math.min(...Object.values(restedUntil).filter((t) => t > Date.now()));
      if (Number.isFinite(next) && next - Date.now() < 40 * 60e3) { await sleep(next - Date.now() + 1000); round -= 1; continue; }
    }
    await sleep(20000);
  }
  throw new Error(`Groq unavailable (${lastErr})`);
}

module.exports = { GROQ_MODELS, groqKeys, withBookText, groqChat };
