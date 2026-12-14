import { paperInlineUrl, paperNativeViewerUrl, PAPERS_REPO_RAW } from '../paperUrl';

const BASE = 'https://lp.example';

test('a papers-repo file is shown through the service as an inline PDF', () => {
  expect(paperInlineUrl(`${PAPERS_REPO_RAW}CBSE/Class-09/Science/2018-19_Science_Sample_QP.pdf`, BASE))
    .toBe(`${BASE}/papers/pdf?path=CBSE%2FClass-09%2FScience%2F2018-19_Science_Sample_QP.pdf`);
});

test('an already-encoded repo path is not double-encoded', () => {
  expect(paperInlineUrl(`${PAPERS_REPO_RAW}CBSE/Class-10/Social%20Science/Paper%201.pdf`, BASE))
    .toBe(`${BASE}/papers/pdf?path=CBSE%2FClass-10%2FSocial%20Science%2FPaper%201.pdf`);
});

test('any other PDF link is used as given', () => {
  expect(paperInlineUrl('https://res.cloudinary.com/x/paper.pdf', BASE)).toBe('https://res.cloudinary.com/x/paper.pdf');
});

test('phones use Google\'s viewer of the file', () => {
  expect(paperNativeViewerUrl('https://a.b/c d.pdf')).toBe('https://docs.google.com/gview?embedded=true&url=https%3A%2F%2Fa.b%2Fc%20d.pdf');
});
