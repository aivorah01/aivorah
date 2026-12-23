// Picks the questions for one check. Same learner, same history, same pick.
const crypto = require('crypto');

const DAY = 24 * 60 * 60 * 1000;
const rank = (seed, id) => crypto.createHash('sha256').update(`${seed}|${id}`).digest('hex');

const SLOTS = [
  ['accuracy', (i) => i.dimension === 'accuracy'],
  ['conceptual', (i) => i.dimension === 'conceptual'],
  ['application', (i) => i.dimension === 'application' && !i.unfamiliar],
  ['applicationUnfamiliar', (i) => i.dimension === 'application' && i.unfamiliar],
  ['reasoning', (i) => i.dimension === 'reasoning' && i.type !== 'explain'],
  ['explain', (i) => i.type === 'explain'],
];

/**
 * items: approved questions of the concept. lastSeen: Map itemId -> time last answered.
 * A question comes back only after repeatAfterDays, so remembered answers do not look like learning.
 */
function selectItems({ items, lastSeen, blueprint, seed, repeatAfterDays, now = Date.now() }) {
  const fresh = items
    .filter((i) => !lastSeen.has(i.itemId) || now - lastSeen.get(i.itemId) >= repeatAfterDays * DAY)
    .sort((a, b) => (lastSeen.get(a.itemId) || 0) - (lastSeen.get(b.itemId) || 0) || (rank(seed, a.itemId) < rank(seed, b.itemId) ? -1 : 1));
  const picked = [];
  let short = 0;
  for (const [slot, fits] of SLOTS) {
    const want = blueprint.slots[slot] || 0;
    const found = fresh.filter((i) => fits(i) && !picked.includes(i)).slice(0, want);
    picked.push(...found);
    if (slot !== 'explain') short += want - found.length;
  }
  // Top up a thin slot from what is left, so the check keeps its length.
  if (short) picked.push(...fresh.filter((i) => i.type !== 'explain' && !picked.includes(i)).slice(0, short));
  return picked.length >= blueprint.minItems ? picked : null;
}

module.exports = { selectItems };
