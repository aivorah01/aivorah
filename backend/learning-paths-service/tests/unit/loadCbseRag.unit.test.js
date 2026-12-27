// What scripts/load-cbse-rag.cjs finds missing in the RAG and the points it makes.
const { chunkTexts, chunkPoints, practicePoints, compare, lacksText, blockText, readyLessons, MAX_CHARS } = require('../../scripts/load-cbse-rag.cjs');
const { chaptersFor } = require('../../services/syllabus-map');
const { fromPoints, pointId } = require('../../services/chapterPractice/shape');
const { getBuiltIn } = require('../../services/chapterPractice/builtIn');
const rows = ['6', '7', '8', '9', '10', '11', '12'].flatMap((g) => require(`../../data/unit-content/cbse-class${g}-sections.json`));

const chapter = (grade, subject, pdf) => chaptersFor(grade, subject).find((c) => c.pdfFile === pdf);
const lessonsOf = (pdf) => rows.filter((r) => r.pdf_file === pdf).map((r) => ({ title: r.section_title, lang: r.lang, blocks: r.learn.blocks }));

test('every kind of lesson block becomes text, except pictures and diagrams', () => {
  const seen = new Set();
  for (const r of rows) for (const b of r.learn.blocks) {
    seen.add(b.type);
    const text = blockText(b);
    if (/^(image|visual)/.test(b.type)) expect(text).toBe('');
    else expect(text).toMatch(/\S/);
    expect(text).not.toMatch(/undefined|\[object/);
  }
  expect(seen.size).toBeGreaterThan(12);
});

test('chunks stay short enough to be searched, lose no text and start with the lesson title', () => {
  for (const r of rows) {
    const texts = chunkTexts(r.section_title, r.learn.blocks);
    expect(texts.every((t) => t.startsWith(`${r.section_title}\n\n`) && t.length <= MAX_CHARS + r.section_title.length + 2)).toBe(true);
    const plain = (s) => s.replace(/\s+/g, '');
    const all = plain(texts.map((t) => t.slice(r.section_title.length)).join(''));
    expect(all).toBe(plain(r.learn.blocks.map(blockText).join('')));
  }
});

test('ids are valid, different, and in reading order within a chapter', () => {
  const all = [];
  for (const pdf of new Set(rows.map((r) => r.pdf_file))) {
    const r = rows.find((x) => x.pdf_file === pdf);
    const points = chunkPoints(chapter(r.grade, r.subject, pdf), lessonsOf(pdf));
    const ids = points.map((p) => p.id);
    expect(ids).toEqual([...ids].sort());
    all.push(...ids);
  }
  expect(new Set(all).size).toBe(all.length);
  expect(all.every((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/.test(id))).toBe(true);
});

test('a chunk is stored the way the app reads it: curriculum NCERT, whole-number grade, the present subject and the PDF', () => {
  const [p] = chunkPoints(chapter(7, 'Sanskrit', 'gsde101.pdf'), lessonsOf('gsde101.pdf'));
  expect(p.payload).toMatchObject({ curriculum: 'NCERT', grade: 7, subject: 'Sanskrit', chapter: 1, source: 'ncert_books/grade7/sanskrit/gsde101.pdf' });
  expect(p.payload.no_book).toBeUndefined();
  const [n] = chunkPoints(chapter(7, 'Computer Science', 'g7cs101.pdf'), lessonsOf('g7cs101.pdf'));
  expect(n.payload).toMatchObject({ no_book: true, source: 'aivorah/grade7/g7cs101.pdf' });
});

test('practice points give back the same practice', () => {
  const ch = chapter(7, 'Hindi', 'ghml101.pdf');
  const points = practicePoints(ch);
  const back = fromPoints(points.map((p) => p.payload));
  const c = getBuiltIn('ghml101.pdf');
  expect(back.sections.map((s) => s.questions)).toEqual(c.sections.map((s) => s.questions));
  expect(back.faqs).toEqual(c.faqs);
  expect(back.rubric).toEqual(c.rubric);
  expect(new Set(points.map((p) => pointId(p.id))).size).toBe(points.length);
  expect(practicePoints(chapter(7, 'Science', 'gecu101.pdf'))).toBeNull();
});

test('a chapter is missing when its text is only under another subject; a file no chapter uses is listed as extra', () => {
  const have = { chunks: new Map([['Physical Education and Well Being|gekb101.pdf', { text: 5, image: 0 }], ['Hindi|ghvs101.pdf', { text: 3, image: 0 }], ['Science|gecu101.pdf', { text: 9, image: 1 }]]), practice: new Map([['gecu101.pdf', 12]]) };
  const { rows: r, extra } = compare(7, have);
  expect(r.find((x) => x.pdf === 'gekb101.pdf')).toMatchObject({ text: 0, otherSubjects: ['Physical Education and Well Being (5)'] });
  expect(r.find((x) => x.pdf === 'gecu101.pdf')).toMatchObject({ text: 9, practice: 12 });
  expect(extra.map((e) => e.key)).toEqual(['Physical Education and Well Being|gekb101.pdf', 'Hindi|ghvs101.pdf']);
});

test('a maths lesson kept as worked examples is read in full', () => {
  const [row] = require('../../data/unit-content/cbse-class12-maths-sections.json');
  const text = readyLessons(row.pdf_file)[0].blocks.map(blockText).join('\n');
  const { intro, keyIdea, examples } = row.tutor;
  const parts = [intro, keyIdea, ...examples.flatMap((e) => [e.problem, ...e.steps.map((x) => x.show), e.answer])].filter(Boolean);
  expect(parts.length).toBeGreaterThan(5);
  for (const p of parts) expect(text).toContain(p);
});

test('lessons are added to a chapter with almost no text or with ready lessons, unless they are already stored', () => {
  expect(lacksText({ pdf: 'kebo101.pdf', text: 0, own: 0 })).toBe(true);
  expect(lacksText({ pdf: 'kebo101.pdf', text: 2, own: 0 })).toBe(true);
  expect(lacksText({ pdf: 'kebo101.pdf', text: 30, own: 0 })).toBe(false);
  expect(lacksText({ pdf: 'kcls101.pdf', text: 30, own: 0 })).toBe(true);
  expect(lacksText({ pdf: 'kcls101.pdf', text: 2, own: 1 })).toBe(false);
});
