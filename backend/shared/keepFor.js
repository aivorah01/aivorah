/**
 * Remembers an answer for a short time, so many open apps asking the same thing
 * cost one database call. Callers that ask while the answer is on its way share it.
 * Errors and empty answers (null, undefined) are not remembered.
 */
function keepFor(ms, { max = 5000 } = {}) {
  const kept = new Map(); // key -> { at, value: Promise }
  async function get(key, load) {
    const hit = kept.get(key);
    if (hit && Date.now() - hit.at < ms) return hit.value;
    if (kept.size >= max) kept.delete(kept.keys().next().value);
    const entry = { at: Date.now(), value: Promise.resolve().then(load) };
    kept.delete(key);
    kept.set(key, entry);
    const forget = () => { if (kept.get(key) === entry) kept.delete(key); };
    try {
      const value = await entry.value;
      if (value === null || value === undefined) forget();
      return value;
    } catch (err) { forget(); throw err; }
  }
  return { get, clear: () => kept.clear() };
}

module.exports = { keepFor };
