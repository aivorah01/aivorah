// Marks objective answers with code only. No AI model is ever called here.
//
// evaluate(item, answer) -> { verdict, score, reason }
//   correct   score 1
//   partial   score 0.5 (right idea, something missing: unit, remainder, simplest form)
//   incorrect score 0
//   invalid   score null: not an answer to this question (typo, unknown option).
//             It is never stored as evidence; the learner is asked to try again.
const { parseNumber, equal, multiply, tidy } = require('./numbers');

const result = (verdict, reason) => ({ verdict, reason, score: { correct: 1, partial: 0.5, incorrect: 0, invalid: null }[verdict] });

const key = (v) => {
  const p = parseNumber(v);
  if (!p) throw new Error(`Bad answer key: ${v}`);
  return p.value;
};

function integer(k, answer) {
  const got = parseNumber(answer);
  if (!got) return result('invalid', 'not_a_number');
  if (got.form !== 'integer') {
    return equal(got.value, key(k.value)) && k.allowEquivalentForms ? result('correct', 'match') : result(equal(got.value, key(k.value)) ? 'partial' : 'incorrect', 'not_a_whole_number');
  }
  return equal(got.value, key(k.value)) ? result('correct', 'match') : result('incorrect', 'different_value');
}

function decimal(k, answer) {
  const got = parseNumber(answer);
  if (!got) return result('invalid', 'not_a_number');
  if (!['integer', 'decimal'].includes(got.form)) return equal(got.value, key(k.value)) ? result('partial', 'not_a_decimal') : result('incorrect', 'different_value');
  if (k.tolerance) {
    const want = key(k.value); const tol = key(k.tolerance);
    let diff = got.value.n * want.d - want.n * got.value.d;
    if (diff < 0n) diff = -diff;
    return diff * tol.d <= tol.n * got.value.d * want.d ? result('correct', 'match') : result('incorrect', 'different_value');
  }
  return equal(got.value, key(k.value)) ? result('correct', 'match') : result('incorrect', 'different_value');
}

function fraction(k, answer) {
  const got = parseNumber(answer);
  if (!got) return result('invalid', 'not_a_fraction');
  if (!equal(got.value, key(k.value))) return result('incorrect', 'different_value');
  if (got.form === 'decimal' && k.allowDecimal === false) return result('partial', 'fraction_needed');
  if (k.simplest && got.lowest === false) return result('partial', 'not_simplest_form');
  return result('correct', 'match');
}

const sameText = (a, b) => tidy(a).toLowerCase() === tidy(b).toLowerCase();

/** Accepts the option id the app sends, or the option text. */
function mcq(k, answer, item) {
  const picked = (item.options || []).find((o) => o.id === answer) || (item.options || []).find((o) => sameText(o.text, answer));
  if (!picked) return result('invalid', 'invalid_option');
  return picked.id === k.optionId ? result('correct', 'match') : result('incorrect', 'other_option');
}

function division(k, answer) {
  const m = /^(\d+)(?: ?(?:remainder|rem|r)\.? ?(\d+))?$/i.exec(tidy(answer));
  if (!m) return result('invalid', 'not_quotient_and_remainder');
  if (BigInt(m[1]) !== BigInt(k.quotient)) return result('incorrect', 'wrong_quotient');
  if (m[2] === undefined) {
    if (Number(k.remainder) === 0) return result('correct', 'match');
    return k.remainderRequired === false ? result('correct', 'match') : result('partial', 'remainder_missing');
  }
  return BigInt(m[2]) === BigInt(k.remainder) ? result('correct', 'match') : result('incorrect', 'wrong_remainder');
}

// How many base units each unit is worth.
const UNITS = {
  length: { mm: '1', cm: '10', m: '1000', km: '1000000' },
  mass: { mg: '1', g: '1000', kg: '1000000' },
  capacity: { ml: '1', l: '1000' },
  time: { s: '1', min: '60', h: '3600' },
  money: { paise: '1', rupee: '100' },
};
const ALIASES = {
  millimetre: 'mm', millimeter: 'mm', centimetre: 'cm', centimeter: 'cm', metre: 'm', meter: 'm', kilometre: 'km', kilometer: 'km',
  milligram: 'mg', gram: 'g', gm: 'g', kilogram: 'kg', kilo: 'kg', millilitre: 'ml', milliliter: 'ml', litre: 'l', liter: 'l', ltr: 'l',
  second: 's', sec: 's', minute: 'min', hour: 'h', hr: 'h', rupee: 'rupee', rs: 'rupee', '₹': 'rupee', inr: 'rupee', paisa: 'paise', paise: 'paise',
};
function findUnit(text) {
  const t = text.toLowerCase().replace(/\.$/, '');
  const name = [t, t.replace(/s$/, '')].map((x) => ALIASES[x] || x)
    .find((x) => Object.values(UNITS).some((u) => Object.hasOwn(u, x)));
  if (!name) return null;
  const [kind, table] = Object.entries(UNITS).find(([, u]) => Object.hasOwn(u, name));
  return { name, kind, size: key(table[name]) };
}

function unit(k, answer) {
  const s = tidy(answer);
  const m = /^(₹|rs\.?|inr)? ?([+-]?[\d.,/ ]*\d) ?([a-z.]*)$/i.exec(s);
  const got = m && parseNumber(m[2]);
  if (!got) return result('invalid', 'not_a_measurement');
  const want = findUnit(k.unit);
  const unitText = m[3] || m[1] || '';
  if (!unitText) {
    if (!equal(got.value, key(k.value))) return result('incorrect', 'different_value');
    return k.allowMissingUnit ? result('correct', 'match') : result('partial', 'unit_missing');
  }
  const u = findUnit(unitText);
  if (!u) return result('invalid', 'unknown_unit');
  if (u.kind !== want.kind) return result('incorrect', 'wrong_kind_of_unit');
  const same = equal(multiply(got.value, u.size), multiply(key(k.value), want.size));
  if (u.name === want.name) return same ? result('correct', 'match') : result('incorrect', 'different_value');
  // "2 m" for "Convert 2 m to cm": the same length, but nothing was converted.
  return result('incorrect', same ? 'not_converted' : 'different_value');
}

const EVALUATORS = { integer, decimal, fraction, mcq, division, unit };
const OBJECTIVE_TYPES = Object.keys(EVALUATORS);
const MAX_ANSWER = 200;

function evaluate(item, answer) {
  const fn = Object.hasOwn(EVALUATORS, item.type) ? EVALUATORS[item.type] : null;
  if (!fn) throw new Error(`No objective evaluator for type ${item.type}`);
  if (typeof answer !== 'string' && typeof answer !== 'number') return result('invalid', 'empty');
  if (!tidy(answer)) return result('invalid', 'empty');
  if (String(answer).length > MAX_ANSWER) return result('invalid', 'too_long');
  return fn(item.answer, answer, item);
}

module.exports = { evaluate, OBJECTIVE_TYPES };
