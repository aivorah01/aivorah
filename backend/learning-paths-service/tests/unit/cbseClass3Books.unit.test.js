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
