import { hintText } from '../hintText';
import { plainText } from '../../../../../utils/plainText';

test('a hint says the page is counted from the start of the chapter', () => {
  expect(hintText('Look again at page 8 of your book.')).toBe('Look again at page 8 of this chapter.');
  expect(hintText('See page 8.')).toBe('See page 8 of this chapter.');
  expect(hintText('Think of the units digit.')).toBe('Think of the units digit.');
});

test('the teacher assistant shows no Markdown marks', () => {
  expect(plainText('## Class\n**Aarav**: good\n- one \\* two\n5 * 3 = 15')).toBe('Class\nAarav: good\n• one * two\n5 * 3 = 15');
});
