// Misconception hypotheses. They are guesses with a confidence, never facts.
// Two sources: a wrong answer the item maps to a misconception, and what the
// learner wrote. Detectors check the numbers in the sentence, so "the 2 in 352
// is worth 2" (true) is not mistaken for "the 5 in 352 is worth 5".
const catalogue = require('../data/misconceptions.json');

const byId = new Map(catalogue.misconceptions.map((m) => [m.id, m]));

const hit = (id, confidence, m) => ({ misconception_id: id, confidence, evidence: [m[0].trim()] });
const FRACTION_NAME = '(?:hal(?:f|ves)|thirds?|fourths?|quarters?|fifths?|sixths?|eighths?|\\d+\\/\\d+)';

function* sums(text) {
  for (const m of text.matchAll(/(\d{1,4}) ?(?:\+|plus|and) ?(\d{1,4}) ?(?:=|is|makes|equals) ?(\d{1,8})\b/gi)) {
    yield { a: +m[1], b: +m[2], c: +m[3], text: m[3], m };
  }
}

const DETECTORS = {
  place_value(text) {
    const out = [];
    const number = /\b(\d{2,6})\b/.exec(text)?.[1];
    for (const m of text.matchAll(/\bthe (\d) (?:is|means|has a value of|equals)(?: just| only)?(?: worth)? (\d+)\b/gi)) {
      const pos = number ? number.lastIndexOf(m[1]) : -1;
      if (pos < 0) continue;
      const worth = Number(m[1]) * 10 ** (number.length - 1 - pos);
      if (Number(m[2]) !== worth && m[2] === m[1]) out.push(hit('mis.place_value.face_value', 0.7, m));
    }
    return out;
  },
  addition(text) {
    const out = [];
    for (const { a, b, c, text: written, m } of sums(text)) {
      if (a + b === c || a < 10 || b < 10) continue;
      const ones = (a % 10) + (b % 10);
      const tens = Math.floor(a / 10) + Math.floor(b / 10);
      if (ones >= 10 && written === `${tens}${ones}`) out.push(hit('mis.addition.digit_concatenation', 0.8, m));
      else if (written === `${a}${b}`) out.push(hit('mis.addition.digit_concatenation', 0.7, m));
      else if (ones >= 10 && c === tens * 10 + (ones % 10)) out.push(hit('mis.addition.no_regroup', 0.7, m));
    }
    return out;
  },
  multiplication(text) {
    const g = /(\d+) (?:\w+ )?(?:groups?|gruops?|bags?|plates?|rows?|boxes) (?:of|with) (\d+)/i.exec(text);
    if (!g) return [];
    const [x, y] = [+g[1], +g[2]];
    return [...sums(text)].filter((s) => s.c === x + y && x * y !== x + y && ((s.a === x && s.b === y) || (s.a === y && s.b === x)))
      .map((s) => hit('mis.multiplication.adds_groups', 0.75, s.m));
  },
  division(text) {
    const m = /(\d+) to (?:one|the first|1)\b.{0,40}?(\d+) to (?:each|the|every)? ?(?:of the )?(?:other|rest)/i.exec(text);
    return m && m[1] !== m[2] ? [hit('mis.division.unequal_sharing', 0.7, m)] : [];
  },
  fractions(text) {
    const claims = new RegExp(`\\b${FRACTION_NAME}\\b`, 'i').test(text);
    const denied = new RegExp(`\\b(?:not|isn'?t|aren'?t|cannot be|can'?t be)\\b.{0,12}${FRACTION_NAME}`, 'i').test(text);
    const uneven = /\b(?:different|diffrent|diferent|unequal) (?:sizes?|parts|pieces)\b|\bone (?:large|big|bigger)\b.{0,20}\b(?:one )?(?:small|little|smaller)\b|\bnot (?:the same size|equal)\b/i.exec(text);
    const out = [];
    if (claims && uneven && !denied) out.push(hit('mis.fractions.unequal_parts', 0.65, uneven));
    const big = /1\/(\d+) is (?:bigger|more|larger|greater) than 1\/(\d+)/i.exec(text);
    if (big && +big[1] > +big[2]) out.push(hit('mis.fractions.bigger_denominator', 0.75, big));
    return out;
  },
};

function detectInText(slug, text) {
  const unique = new Map();
  for (const h of (DETECTORS[slug] ? DETECTORS[slug](text) : [])) if (!unique.has(h.misconception_id)) unique.set(h.misconception_id, h);
  return [...unique.values()].sort((a, b) => b.confidence - a.confidence);
}

const MAX_CONFIDENCE = 0.9;

/**
 * Combines signals [{ id, confidence, itemId, at }] into a ranked list.
 * One signal is only 'possible'; the same idea on two different questions is 'likely'.
 */
function rankHypotheses(signals) {
  const groups = new Map();
  for (const s of signals) {
    if (!byId.has(s.id)) continue;
    if (!groups.has(s.id)) groups.set(s.id, new Map());
    const items = groups.get(s.id);
    items.set(s.itemId, Math.max(items.get(s.itemId) || 0, s.confidence));
  }
  return [...groups].map(([id, items]) => {
    const m = byId.get(id);
    const miss = [...items.values()].reduce((p, c) => p * (1 - c), 1);
    return {
      id, title: m.title, microSkill: m.microSkill, followUp: m.followUp, remediation: m.remediation, version: m.version,
      confidence: Math.round(Math.min(MAX_CONFIDENCE, 1 - miss) * 100) / 100,
      strength: items.size >= 2 ? 'likely' : 'possible',
      questions: items.size,
    };
  }).sort((a, b) => b.confidence - a.confidence || a.id.localeCompare(b.id));
}

module.exports = { detectInText, rankHypotheses, byId, catalogue };
