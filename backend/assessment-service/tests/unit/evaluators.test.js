const { evaluate } = require('../../domain/evaluators');
const { objective_scoring: fixtures } = require('../fixtures.json');

const verdict = (item, answer) => evaluate(item, answer).verdict;
const int = (value, extra) => ({ type: 'integer', answer: { value, ...extra } });

// The manager's fixtures, turned into question settings.
const ITEMS = {
  'OBJ-001': int('45'),
  'OBJ-002': { type: 'fraction', answer: { value: '1/2' } },
  'OBJ-003': { type: 'mcq', options: [{ id: 'a', text: '1/2' }, { id: 'b', text: '1/4' }, { id: 'c', text: '3/4' }], answer: { optionId: 'b' } },
  'OBJ-004': { type: 'division', answer: { quotient: 3, remainder: 2 } },
  'OBJ-005': { type: 'unit', answer: { value: '200', unit: 'cm', allowMissingUnit: true } },
};
const EXPECTED = { correct: 'correct', incorrect: 'incorrect', invalid_option: 'invalid', partial_if_remainder_required: 'partial', correct_if_unit_omission_allowed: 'correct', correct_if_decimal_equivalence_enabled: 'correct' };

describe('supplied objective fixtures', () => {
  for (const f of fixtures) {
    for (const [answer, expected] of Object.entries(f.responses)) {
      if (f.id === 'OBJ-001' && answer === '044') continue;
      test(`${f.id}: "${answer}" is ${expected}`, () => expect(verdict(ITEMS[f.id], answer)).toBe(EXPECTED[expected]));
    }
  }
  // The supplied file lists "044" as right for 28 + 17. 044 is 44, so it is
  // wrong; "045" is the answer that number normalisation makes right.
  test('OBJ-001: "044" is 44, not 45', () => {
    expect(verdict(ITEMS['OBJ-001'], '044')).toBe('incorrect');
    expect(verdict(ITEMS['OBJ-001'], '045')).toBe('correct');
  });
});

describe('numbers', () => {
  test.each([['1,00,000', '100000'], ['100,000', '100000'], [' 45 ', '45'], ['+45', '45'], ['−3', '-3'], ['४५', '45'], ['４５', '45'], ['0', '-0'], ['99999999999999999999', '99999999999999999999']])('%s is %s', (a, b) => expect(verdict(int(b), a)).toBe('correct'));
  test.each(['', '   ', 'forty five', '4 5', '4,5', '1,2,3', '45abc', '1e3', '0x2D', '--4', '4-', 'NaN', 'Infinity', null, undefined, {}, [], true, '9'.repeat(61), 'x'.repeat(500)])('%p is not an answer', (a) => {
    expect(evaluate(int('45'), a)).toMatchObject({ verdict: 'invalid', score: null });
  });
  test('a whole-number answer in another form is only partly right', () => {
    expect(verdict(int('3'), '6/2')).toBe('partial');
    expect(verdict(int('3', { allowEquivalentForms: true }), '6/2')).toBe('correct');
  });
  test('decimals are exact, with an optional tolerance', () => {
    const d = (value, tolerance) => ({ type: 'decimal', answer: { value, tolerance } });
    expect(verdict(d('0.3'), '0.30')).toBe('correct');
    expect(verdict(d('0.3'), '.3')).toBe('correct');
    expect(verdict(d('0.3'), '0.30000000000000004')).toBe('incorrect');
    expect(verdict(d('3.14', '0.01'), '3.15')).toBe('correct');
    expect(verdict(d('3.14', '0.01'), '3.151')).toBe('incorrect');
    expect(verdict(d('0.5'), '1/2')).toBe('partial');
  });
});

describe('fractions', () => {
  const f = (value, extra) => ({ type: 'fraction', answer: { value, ...extra } });
  test('equal fractions, mixed numbers and decimals', () => {
    expect(verdict(f('3/2'), '1 1/2')).toBe('correct');
    expect(verdict(f('3/2'), '6 / 4')).toBe('correct');
    expect(verdict(f('3/4'), '¾')).toBe('correct');
    expect(verdict(f('1/3'), '0.33')).toBe('incorrect');
    expect(verdict(f('1/2', { allowDecimal: false }), '0.5')).toBe('partial');
    expect(verdict(f('1/2', { simplest: true }), '2/4')).toBe('partial');
    expect(verdict(f('1/2', { simplest: true }), '1/2')).toBe('correct');
  });
  test.each(['1/0', '1/', '/2', '1//2', '1/2/3', '1 5/4'])('%s is not a fraction', (a) => expect(verdict(f('1/2'), a)).toBe('invalid'));
});

describe('division and units', () => {
  test.each([['3 r 2', 'correct'], ['3R2', 'correct'], ['3 rem 2', 'correct'], ['3 remainder 1', 'incorrect'], ['3', 'partial'], ['2 remainder 6', 'incorrect'], ['three', 'invalid'], ['3 remainder', 'invalid']])('14 shared by 4: %s is %s', (a, v) => expect(verdict(ITEMS['OBJ-004'], a)).toBe(v));
  test('no remainder to mention', () => expect(verdict({ type: 'division', answer: { quotient: 3, remainder: 0 } }, '3')).toBe('correct'));
  const strict = { type: 'unit', answer: { value: '200', unit: 'cm' } };
  test.each([['200 centimetres', 'correct'], ['200cm.', 'correct'], ['200', 'partial'], ['2 m', 'incorrect'], ['2000 mm', 'incorrect'], ['200 kg', 'incorrect'], ['200 bananas', 'invalid'], ['cm', 'invalid']])('2 m in cm: %s is %s', (a, v) => expect(verdict(strict, a)).toBe(v));
  test('money', () => expect(verdict({ type: 'unit', answer: { value: '50', unit: 'rupee' } }, '₹50')).toBe('correct'));
});

test('multiple choice takes the option id or its text, and nothing else', () => {
  const q = { type: 'mcq', options: [{ id: 'a', text: 'Yes' }, { id: 'b', text: 'No' }], answer: { optionId: 'a' } };
  expect(verdict(q, 'a')).toBe('correct');
  expect(verdict(q, ' yes ')).toBe('correct');
  expect(verdict(q, 'c')).toBe('invalid');
  expect(verdict(q, '__proto__')).toBe('invalid');
});

test('an unknown question type stops loudly', () => expect(() => evaluate({ type: 'constructor' }, '1')).toThrow(/No objective evaluator/));
