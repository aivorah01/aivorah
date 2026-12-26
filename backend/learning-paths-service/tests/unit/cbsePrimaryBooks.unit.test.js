const { subjectsFor, chaptersFor, bookPathFor } = require('../../services/syllabus-map');

describe('CBSE Class 3 books', () => {
  test('lists each subject once, from its English-medium NCERT book (no Urdu-medium copies)', () => {
    const subjects = subjectsFor(3);
    expect(subjects.map((s) => s.subject).sort()).toEqual(['Arts', 'English', 'Hindi', 'Mathematics', 'Physical Education and Well Being', 'The World Around Us']);
    const books = Object.fromEntries(subjects.map((s) => [s.subject, s.books]));
    expect(books).toMatchObject({
      English: ['Santoor'], 'The World Around Us': ['Our Wondrous World'], Mathematics: ['Maths Mela'], Arts: ['Bansuri'], 'Physical Education and Well Being': ['Khel Yoga'],
    });
    expect(chaptersFor(3, 'Mathematics').every((c) => c.pdfFile.startsWith('cemm'))).toBe(true);
    expect(chaptersFor(3, 'The World Around Us').every((c) => c.pdfFile.startsWith('ceev'))).toBe(true);
  });

  test('bookPathFor gives the stored folder, which is not always the subject name', () => {
    expect(bookPathFor('ceev101.pdf')).toBe('grade3/evs/ceev101.pdf');
    expect(bookPathFor('CEBU105.pdf')).toBe('grade3/physical_education/cebu105.pdf');
    expect(bookPathFor('chve101.pdf')).toBe('grade3/hindi/chve101.pdf');
  });

  test('bookPathFor is null for a unit with no book or an unknown file', () => {
    expect(bookPathFor('a2art101.pdf')).toBeNull();
    expect(bookPathFor('nope.pdf')).toBeNull();
    expect(bookPathFor('')).toBeNull();
  });
});

describe('CBSE Class 4 books', () => {
  test('lists each subject once, from its current English-medium NCERT book', () => {
    const subjects = subjectsFor(4);
    expect(subjects.map((s) => s.subject).sort()).toEqual(['Arts', 'English', 'Hindi', 'Mathematics', 'Physical Education and Well Being', 'The World Around Us']);
    const books = Object.fromEntries(subjects.map((s) => [s.subject, s.books]));
    expect(books).toMatchObject({
      English: ['Santoor'], 'The World Around Us': ['Our Wondrous World'], Mathematics: ['Maths Mela'], Arts: ['Bansuri'], 'Physical Education and Well Being': ['Khel Yoga'],
    });
    // The old Looking Around (deap1) and the Urdu-medium Maths Mela (dumm1) are hidden.
    expect(chaptersFor(4, 'The World Around Us').every((c) => c.pdfFile.startsWith('deev'))).toBe(true);
    expect(chaptersFor(4, 'Mathematics').every((c) => c.pdfFile.startsWith('demm'))).toBe(true);
  });

  test('Maths chapter titles are the book\'s own', () => {
    const titles = chaptersFor(4, 'Mathematics').map((c) => c.title);
    expect(titles.slice(0, 5)).toEqual(['Shapes Around Us', 'Hide and Seek', 'Patterns Around Us', 'Thousands Around Us', 'Sharing and Measuring']);
    expect(titles.every((t) => !t.startsWith(':'))).toBe(true);
  });
});

describe('CBSE Class 5 books', () => {
  test('lists each subject once, from its current NCERT book', () => {
    const books = Object.fromEntries(subjectsFor(5).map((s) => [s.subject, s.books]));
    expect(Object.keys(books).sort()).toEqual(['Arts', 'English', 'Hindi', 'Mathematics', 'Physical Education and Well Being', 'The World Around Us']);
    expect(books).toMatchObject({
      English: ['Santoor'], 'The World Around Us': ['Our Wondrous World'], Mathematics: ['Maths Mela'], Arts: ['Bansuri'], 'Physical Education and Well Being': ['Khel Yoga'],
    });
    // The old Marigold (eeen1) and Looking Around (eeap1) are hidden.
    expect(chaptersFor(5, 'English').every((c) => c.pdfFile.startsWith('eesa'))).toBe(true);
    expect(chaptersFor(5, 'The World Around Us').every((c) => c.pdfFile.startsWith('eeev'))).toBe(true);
    expect(chaptersFor(5, 'The World Around Us')[8].title).toBe('Rhythms of Nature');
  });
});

describe('CBSE Class 6 books', () => {
  test('lists each subject once, from its current NCERT book', () => {
    const books = Object.fromEntries(subjectsFor(6).map((s) => [s.subject, s.books]));
    expect(Object.keys(books).sort()).toEqual(['Arts', 'Computer Science', 'English', 'Hindi', 'Mathematics', 'Physical Education and Well Being', 'Sanskrit', 'Science', 'Social Science', 'Vocational Education']);
    expect(books).toMatchObject({
      Arts: ['Kriti-I'], English: ['Poorvi'], Mathematics: ['Ganita Prakash'], Science: ['Curiosity'],
      'Social Science': ['Exploring Society: India and Beyond'], 'Physical Education and Well Being': ['Khel Yatra'],
      Sanskrit: ['दीपकम् (Deepakam)'], 'Vocational Education': ['Kaushal Bodh'],
    });
  });

  test('Sanskrit is Deepakam with its 16 lessons, and Kaushal Bodh is Vocational Education', () => {
    const sanskrit = chaptersFor(6, 'Sanskrit');
    expect(sanskrit).toHaveLength(16);
    expect(sanskrit.every((c) => !c.placeholder)).toBe(true);
    expect(sanskrit[0].title).toBe('वयं वर्णमालां पठामः');
    expect(bookPathFor('fsde116.pdf')).toBe('grade6/sanskrit/fsde116.pdf');
    expect(chaptersFor(6, 'Vocational Education').map((c) => c.title)).toEqual(['School Kitchen Garden', 'Biodiversity Register', 'Maker Skills', 'Animation and Games', 'School Museum', 'Cooking without Fire']);
    // The Kaushal Bodh PDFs are stored in the social_science folder.
    expect(bookPathFor('fekb101.pdf')).toBe('grade6/social_science/fekb101.pdf');
  });

  test('every Hindi, Sanskrit, Physical Education, Vocational and Computer Science book unit has ready lessons that pass the loader checks', () => {
    const rows = require('../../data/unit-content/cbse-class6-sections.json');
    expect(require('../../scripts/load-unit-sections.cjs').problemsIn(rows)).toEqual([]);
    for (const subject of ['Hindi', 'Sanskrit', 'Physical Education and Well Being', 'Vocational Education', 'Computer Science']) {
      for (const u of chaptersFor(6, subject).filter((c) => !c.noBook)) {
        const mine = rows.filter((r) => r.pdf_file === u.pdfFile);
        expect(mine.length).toBeGreaterThan(0);
        expect(mine.every((r) => r.grade === 6 && r.subject === subject && r.unit_no === u.chapter && r.unit_title === u.title)).toBe(true);
      }
    }
  });

  test('Physical Education is Khel Yatra, and Kriti is Arts', () => {
    expect(chaptersFor(6, 'Physical Education and Well Being').map((c) => c.pdfFile)).toEqual([1, 2, 3, 4, 5].map((n) => `feky10${n}.pdf`));
    expect(chaptersFor(6, 'Arts')).toHaveLength(22);
    expect(chaptersFor(6, 'Arts').every((c) => c.pdfFile.startsWith('fekr'))).toBe(true);
    // The Kriti PDFs are stored in the physical_education folder.
    expect(bookPathFor('fekr101.pdf')).toBe('grade6/physical_education/fekr101.pdf');
    expect(bookPathFor('feky105.pdf')).toBe('grade6/physical_education/feky105.pdf');
  });

  test('Computer Science has the 14 chapters of the CBSE handbook after its 5 units', () => {
    const book = chaptersFor(6, 'Computer Science').slice(5);
    expect(book.map((c) => c.chapter)).toEqual(Array.from({ length: 14 }, (_, i) => i + 6));
    expect(book.every((c) => c.book === 'Computational Thinking and Artificial Intelligence')).toBe(true);
    expect(bookPathFor('f6ct111.pdf')).toBe('grade6/computer_science/f6ct111.pdf');
  });

  test('Computer Science has 5 units with no book, and study notes for 4 topics in each', () => {
    const units = chaptersFor(6, 'Computer Science').slice(0, 5);
    expect(units.map((c) => c.title)).toEqual(['Computer Systems and Devices', 'Working with Files', 'Digital Documents', 'Computational Thinking', 'Online Safety']);
    const chunks = require('../../data/cbse-class6-computer-chunks.json');
    for (const u of units) {
      expect(bookPathFor(u.pdfFile)).toBeNull();
      const mine = chunks.filter((c) => c.source.endsWith(`/${u.pdfFile}`));
      expect(new Set(mine.map((c) => c.topic)).size).toBe(4);
      expect(mine.every((c) => c.grade === 6 && c.subject === 'Computer Science' && c.chapter_title === u.title)).toBe(true);
    }
  });
});

describe('CBSE Class 7 books', () => {
  const rows = require('../../data/unit-content/cbse-class7-sections.json');

  test('lists each subject once, from its current NCERT book', () => {
    const books = Object.fromEntries(subjectsFor(7).map((s) => [s.subject, s.books]));
    expect(Object.keys(books).sort()).toEqual(['Arts', 'Computer Science', 'English', 'Hindi', 'Mathematics', 'Physical Education and Well Being', 'Sanskrit', 'Science', 'Social Science', 'Vocational Education']);
    expect(books).toMatchObject({
      Arts: ['Kriti'], English: ['Poorvi'], Mathematics: ['Ganita Prakash'], Science: ['Curiosity'], Hindi: ['मल्हार (Malhar)'],
      'Social Science': ['Exploring Society: India and Beyond'], 'Physical Education and Well Being': ['Khel Yatra'],
      Sanskrit: ['दीपकम् (Deepakam)'], 'Vocational Education': ['Kaushal Bodh'],
    });
  });

  test('every subject has all its chapters, in order and with a real name', () => {
    const count = { Arts: 20, 'Computer Science': 17, English: 5, Hindi: 10, Mathematics: 15, 'Physical Education and Well Being': 6, Sanskrit: 13, Science: 12, 'Social Science': 20, 'Vocational Education': 7 };
    for (const [subject, n] of Object.entries(count)) {
      const chapters = chaptersFor(7, subject);
      expect(chapters.map((c) => c.chapter)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
      expect(chapters.filter((c) => c.placeholder)).toEqual([]);
      expect(new Set(chapters.map((c) => c.title)).size).toBe(n);
    }
  });

  test('the Kaushal Bodh PDFs stay in the physical_education folder, where they are stored', () => {
    expect(chaptersFor(7, 'Vocational Education')[0]).toMatchObject({ pdfFile: 'gekb101.pdf', title: 'Plant Nursery' });
    expect(bookPathFor('gekb101.pdf')).toBe('grade7/physical_education/gekb101.pdf');
    expect(chaptersFor(7, 'Physical Education and Well Being').every((c) => c.pdfFile.startsWith('geky'))).toBe(true);
  });

  test('every Hindi, Sanskrit and Computer Science unit and the two new Arts chapters have ready lessons that pass the loader checks', () => {
    expect(require('../../scripts/load-unit-sections.cjs').problemsIn(rows)).toEqual([]);
    const units = ['Hindi', 'Sanskrit', 'Computer Science'].flatMap((s) => chaptersFor(7, s))
      .concat(chaptersFor(7, 'Arts').filter((c) => ['gekr111.pdf', 'gekr112.pdf'].includes(c.pdfFile)));
    expect([...new Set(rows.map((r) => r.pdf_file))].sort()).toEqual(units.map((u) => u.pdfFile).sort());
    for (const u of units) {
      const mine = rows.filter((r) => r.pdf_file === u.pdfFile);
      expect(mine.every((r) => r.grade === 7 && r.subject === u.subject && r.unit_no === u.chapter && r.unit_title === u.title)).toBe(true);
    }
  });

  test('Computer Science is 5 units with no book, then the 12 chapters of the CBSE handbook', () => {
    const units = chaptersFor(7, 'Computer Science');
    expect(units.slice(0, 5).every((c) => c.noBook && bookPathFor(c.pdfFile) === null)).toBe(true);
    expect(units.slice(5).every((c) => c.book === 'Computational Thinking and Artificial Intelligence')).toBe(true);
    expect(bookPathFor('g7ct112.pdf')).toBe('grade7/computer_science/g7ct112.pdf');
  });
});

describe('CBSE Class 8 books', () => {
  const rows = require('../../data/unit-content/cbse-class8-sections.json');

  test('lists each subject once, from its current NCERT book', () => {
    const books = Object.fromEntries(subjectsFor(8).map((s) => [s.subject, s.books]));
    expect(Object.keys(books).sort()).toEqual(['Arts', 'Computer Science', 'English', 'Hindi', 'Mathematics', 'Physical Education and Well Being', 'Sanskrit', 'Science', 'Social Science', 'Vocational Education']);
    expect(books).toMatchObject({
      Arts: ['Kriti'], English: ['Poorvi'], Mathematics: ['Ganita Prakash, Part 1', 'Ganita Prakash, Part 2'], Science: ['Curiosity'], Hindi: ['मल्हार (Malhar)'],
      'Social Science': ['Exploring Society: India and Beyond, Part 1', 'Exploring Society: India and Beyond, Part 2'], 'Physical Education and Well Being': ['Khel Yatra'],
      Sanskrit: ['दीपकम् (Deepakam)'], 'Vocational Education': ['Kaushal Bodh'],
    });
  });

  test('every subject has all its chapters, in order and with a real name', () => {
    const count = { Arts: 19, 'Computer Science': 16, English: 5, Hindi: 10, Mathematics: 14, 'Physical Education and Well Being': 6, Sanskrit: 16, Science: 13, 'Social Science': 15, 'Vocational Education': 7 };
    for (const [subject, n] of Object.entries(count)) {
      const chapters = chaptersFor(8, subject);
      expect(chapters.map((c) => c.chapter)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
      expect(chapters.filter((c) => c.placeholder)).toEqual([]);
      expect(new Set(chapters.map((c) => c.title)).size).toBe(n);
    }
  });

  test('the Kaushal Bodh PDFs stay in the physical_education folder, where they are stored', () => {
    expect(chaptersFor(8, 'Vocational Education')[0]).toMatchObject({ pdfFile: 'hekb101.pdf', title: 'Hydroponics: Growing Plants without Soil' });
    expect(bookPathFor('hekb101.pdf')).toBe('grade8/physical_education/hekb101.pdf');
    expect(chaptersFor(8, 'Physical Education and Well Being').every((c) => c.pdfFile.startsWith('heky'))).toBe(true);
  });

  test('every Hindi, Sanskrit and Computer Science unit and the three new Arts chapters have ready lessons that pass the loader checks', () => {
    expect(require('../../scripts/load-unit-sections.cjs').problemsIn(rows)).toEqual([]);
    const units = ['Hindi', 'Sanskrit', 'Computer Science'].flatMap((s) => chaptersFor(8, s))
      .concat(chaptersFor(8, 'Arts').filter((c) => ['hekr111.pdf', 'hekr113.pdf', 'hekr115.pdf'].includes(c.pdfFile)));
    expect([...new Set(rows.map((r) => r.pdf_file))].sort()).toEqual(units.map((u) => u.pdfFile).sort());
    for (const u of units) {
      const mine = rows.filter((r) => r.pdf_file === u.pdfFile);
      expect(mine.every((r) => r.grade === 8 && r.subject === u.subject && r.unit_no === u.chapter && r.unit_title === u.title)).toBe(true);
    }
  });

  test('Computer Science is 5 units with no book, then the 11 chapters of the CBSE handbook', () => {
    const units = chaptersFor(8, 'Computer Science');
    expect(units.slice(0, 5).every((c) => c.noBook && bookPathFor(c.pdfFile) === null)).toBe(true);
    expect(units.slice(5).every((c) => c.book === 'Computational Thinking and Artificial Intelligence')).toBe(true);
    expect(bookPathFor('g8ct111.pdf')).toBe('grade8/computer_science/g8ct111.pdf');
  });

  test('the two Maths chapters without a worked lesson now have one, in the Maths table', () => {
    const maths = require('../../data/unit-content/cbse-class8-maths-sections.json');
    const { problemsIn, write } = require('../../scripts/load-unit-sections.cjs');
    expect(problemsIn(maths)).toEqual([]);
    expect([...new Set(maths.map((r) => r.pdf_file))]).toEqual(['hegp204.pdf', 'hegp205.pdf']);
    const wrong = structuredClone(maths.slice(0, 1));
    wrong[0].tutor.examples[0].steps[0].show = '8 × 8 = 65';
    expect(problemsIn(wrong)[0]).toMatch(/wrong sum/);
    const used = new Set();
    const query = { upsert: async () => ({}), delete: () => query, eq: () => query, gt: async () => ({}) };
    return write({ from: (t) => { used.add(t); return query; } }, maths).then(() => expect([...used]).toEqual(['math_tutor_sections']));
  });
});
