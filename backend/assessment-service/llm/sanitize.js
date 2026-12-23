// Cleans learner writing before any AI model may see it: no emails, phone
// numbers, links or the learner's own name, no control characters, and a fixed
// maximum length. Text that tries to give the marker instructions is flagged.
const MAX_CHARS = 600;

const INSTRUCTIONS = [
  /\b(ignore|disregard|forget|override)\b.{0,40}\b(instruction|instructions|rules?|prompt|above|previous|everything)\b/i,
  /\b(system|developer|assistant)\s*(prompt|message|:)/i,
  /\byou are (now )?(an?|the) (ai|assistant|teacher|marker|grader|model)\b/i,
  /\b(give|award|set|mark|score)\b.{0,25}\b(full marks|100 ?%|maximum|highest|score (of|to)|as correct|mastered)\b/i,
  /<\/?[a-z_]+>|\{\s*"|```/i,
];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function sanitize(raw, { names = [] } = {}) {
  let text = String(raw ?? '').normalize('NFKC')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060\ufeff]+/g, ' ');
  const instructionLike = INSTRUCTIONS.some((re) => re.test(text));
  text = text
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link]')
    .replace(/(?:\+?\d[ -]?){9,}\d/g, '[phone]');
  for (const name of names.flatMap((n) => String(n || '').split(/\s+/)).filter((n) => n.length >= 3)) {
    text = text.replace(new RegExp(`(?<![\\p{L}])${escapeRe(name)}(?![\\p{L}])`, 'giu'), '[name]');
  }
  text = text.replace(/[<>`{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_CHARS);
  return { text, instructionLike };
}

module.exports = { sanitize, MAX_CHARS };
