import { chatMath } from '../chatMath';
import { parseAIReply, blockWords } from '../aiReply';

test.each([
  ['So \\( x^2 + 3 = 12 \\).', 'So x² + 3 = 12.'],
  ['\\(\\frac{1}{2}\\) of 10', '1/2 of 10'],
  ['Water is \\(H_2O\\)', 'Water is H₂O'],
  ['$\\sqrt{49} = 7$', '√49 = 7'],
  ['Pens cost $5 and pencils cost $10.', 'Pens cost $5 and pencils cost $10.'],
  ['\\therefore \\angle A = 90^\\circ', '∴ ∠ A = 90°'],
  ['still writing \\( x', 'still writing  x'],
  ['no maths here', 'no maths here'],
])('%s', (input, out) => expect(chatMath(input)).toBe(out));

test('a block of steps becomes one line each', () => {
  expect(chatMath('\\[\\begin{aligned} 2x &= 8 \\\\ x &= 4 \\end{aligned}\\]').trim()).toBe('2x = 8\nx = 4');
});

test('no stray stars or dashes are left in a reply', () => {
  const blocks = parseAIReply('- * **Decimals** need care\n**Tip: ask again\n* Read *slowly*');
  expect(blocks.map((b) => [b.kind, 'text' in b ? blockWords(b.text).map((w) => w.word).join(' ') : ''])).toEqual([
    ['bullet', 'Decimals need care'], ['line', 'Tip: ask again'], ['bullet', 'Read slowly'],
  ]);
});
