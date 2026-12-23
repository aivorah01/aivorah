// Exact arithmetic for marking answers. Every number is a fraction of two
// BigInts, so 0.1 + 0.2 style rounding can never mark a child wrong.
const MAX_LEN = 60;

const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };

function rational(n, d = 1n) {
  if (d === 0n) return null;
  if (d < 0n) { n = -n; d = -d; }
  const g = gcd(n, d) || 1n;
  return { n: n / g, d: d / g };
}
const equal = (a, b) => a.n === b.n && a.d === b.d;
const multiply = (a, b) => rational(a.n * b.n, a.d * b.d);

/** Trims, turns full-width / Devanagari digits and typographic signs into plain ones. */
function tidy(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  return String(raw).normalize('NFKC')
    .replace(/[\u0966-\u096F]/g, (c) => String(c.charCodeAt(0) - 0x0966))
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/\u2044/g, '/')
    .replace(/\s+/g, ' ')
    .trim();
}

// 1,000,000 or Indian 10,00,000. A misplaced comma ("1,2") is not a number.
const GROUPED = /^\d{1,3}(,\d{3})+$|^\d{1,2}(,\d{2})*,\d{3}$/;

function parseDigits(s) {
  if (/^\d+$/.test(s)) return BigInt(s);
  if (GROUPED.test(s)) return BigInt(s.replace(/,/g, ''));
  return null;
}

/** { value, form: 'integer' | 'decimal' | 'fraction' | 'mixed', raw parts } or null when it is not a number. */
function parseNumber(raw) {
  let s = tidy(raw);
  if (!s || s.length > MAX_LEN) return null;
  let sign = 1n;
  const signed = /^([+-]) ?(.*)$/.exec(s);
  if (signed) { if (signed[1] === '-') sign = -1n; s = signed[2]; }

  const whole = parseDigits(s);
  if (whole !== null) return { value: rational(sign * whole), form: 'integer' };

  let m = /^([\d,]*)\.(\d+)$/.exec(s);
  if (m) {
    const int = m[1] === '' ? 0n : parseDigits(m[1]);
    if (int === null) return null;
    const scale = 10n ** BigInt(m[2].length);
    return { value: rational(sign * (int * scale + BigInt(m[2])), scale), form: 'decimal' };
  }
  m = /^(?:(\d+) )?(\d+) ?\/ ?(\d+)$/.exec(s);
  if (m) {
    const [w, n, d] = [BigInt(m[1] || 0), BigInt(m[2]), BigInt(m[3])];
    if (d === 0n) return null;
    if (m[1] && n >= d) return null; // "1 5/4" is not a proper mixed number
    return { value: rational(sign * (w * d + n), d), form: m[1] ? 'mixed' : 'fraction', lowest: gcd(n, d) === 1n };
  }
  return null;
}

module.exports = { parseNumber, rational, equal, multiply, tidy };
