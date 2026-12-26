// Chapter practice kept with the code (data/chapter-practice/*.json) for textbooks whose practice is not in the RAG.
// Each file maps a chapter PDF to { curriculum, grade, subject, chapterNo, chapterTitle, sections, illustrations, faqs, rubric },
// (reworded: true when the book's exercises are given in simpler words; noBook: true when the questions are Aivorah's own because the unit has no textbook), with the sections already in the stored shape (see ../chapterExercises/shape.js). Read once, on first use.
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', '..', 'data', 'chapter-practice');
let chapters = null;

function load() {
  if (chapters) return chapters;
  chapters = new Map();
  for (const file of fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort()) {
    const byPdf = JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8'));
    for (const [pdf, chapter] of Object.entries(byPdf)) chapters.set(pdf.toLowerCase(), chapter);
  }
  return chapters;
}

const hasBuiltIn = (pdf) => load().has(String(pdf || '').toLowerCase());

/** One chapter's practice in the shape store.getPractice returns, or null. */
function getBuiltIn(pdf) {
  const key = String(pdf || '').toLowerCase();
  const c = load().get(key);
  if (!c) return null;
  const pages = c.sections.map((s) => s.page).filter(Boolean);
  return {
    chapter: {
      pdf_file: key, curriculum: c.curriculum, grade: c.grade, subject: c.subject,
      chapter_no: c.chapterNo, chapter_title: c.chapterTitle,
      page_from: pages.length ? Math.min(...pages) : null, page_to: pages.length ? Math.max(...pages) : null,
      ...(c.noBook ? { no_book: true } : {}),
      ...(c.reworded ? { reworded: true } : {}),
    },
    sections: c.sections, illustrations: c.illustrations, faqs: c.faqs, rubric: c.rubric,
  };
}

module.exports = { getBuiltIn, hasBuiltIn };
