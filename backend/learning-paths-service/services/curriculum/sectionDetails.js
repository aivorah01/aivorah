// Detailed explanations for a CBSE book section, written ahead of time from the textbook page
// (scripts/build-section-details.cjs) and shown in the Learn tab under the picture they belong to.
// Stored with the section as learn.details / tutor.details: [{ page, title, text }].
const { idFromUrl } = require('./bookPictures');

const str = (v) => typeof v === 'string' && v.trim().length > 0;
const VISUAL = new Set(['image', 'visual', 'visual_representation']);
const pageOfPicture = (b) => Number((/-p(\d+)(?:-\d+)?$/.exec(idFromUrl(b.url) || '') || [])[1]) || null;
const cleanDetails = (details) => (Array.isArray(details) ? details : []).filter((d) => d && str(d.text));

// Each picture gets the explanation written for its page, or the next unused one. The rest follow the
// explanation paragraphs, and any still left go before the closing key points.
function placeDetails(blocks, details) {
  const list = Array.isArray(blocks) ? blocks : [];
  const queue = cleanDetails(details);
  if (!queue.length) return list;
  const asBlock = (d) => ({ type: 'explanation', ...(str(d.title) ? { title: d.title } : {}), text: d.text });

  const under = new Map(); // picture block -> detail
  const pictures = list.filter((b) => b.type === 'image');
  for (const b of pictures) {
    const i = queue.findIndex((d) => d.page === pageOfPicture(b));
    if (i > -1) under.set(b, queue.splice(i, 1)[0]);
  }
  for (const b of pictures) if (!under.has(b) && queue.length) under.set(b, queue.shift());

  const out = [];
  const last = list.length - 1;
  list.forEach((b, i) => {
    if (i === last && b.type === 'key_points') out.push(...queue.splice(0).map(asBlock));
    out.push(b);
    if (under.has(b)) out.push(asBlock(under.get(b)));
    else if (b.type === 'explanation' && !VISUAL.has(list[i + 1]?.type) && queue.length) out.push(asBlock(queue.shift()));
  });
  out.push(...queue.map(asBlock));
  return out;
}

module.exports = { placeDetails, cleanDetails, pageOfPicture };
