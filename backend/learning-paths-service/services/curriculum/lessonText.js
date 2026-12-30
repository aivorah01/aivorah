// Plain text of the built lesson a student sees for a book section, found by the section's title.
// Ask Aivorah and the practice coach teach from this, so they use the same lesson as the page.
const itemText = (i) => (typeof i === 'string' ? i
  : [i.term, i.definition, i.meaning, i.name, i.description, i.text].filter((x) => typeof x === 'string').join(': '));

function blockText(b) {
  if (!b || typeof b !== 'object') return '';
  const steps = (b.steps || []).map((s) => (typeof s === 'string' ? s : [s.explanation, s.calculation].filter(Boolean).join(' ')));
  return [b.title, b.text, b.sourceText, b.explanation, b.problem, ...(b.items || []).filter(Boolean).map(itemText), ...steps, b.finalAnswer]
    .filter((x) => typeof x === 'string' && x.trim()).join(' ');
}

const cleanTitle = (t) => String(t || '').replace(/\s+/g, ' ').trim();

// -> { text, images, title } or null
async function lessonByTitle(grade, subject, titles, { pdfFile, find } = {}) {
  const lookup = find || require('./bookSections').sectionByTitle; // loaded when used: it opens the database
  for (const title of [...new Set((Array.isArray(titles) ? titles : [titles]).map(cleanTitle).filter(Boolean))]) {
    const s = await lookup(grade, subject, title, pdfFile);
    if (!s) continue;
    const blocks = Array.isArray(s.learn?.blocks) ? s.learn.blocks : [];
    const text = [...(s.learn?.whatYoullLearn || []), ...blocks.map(blockText)].filter((x) => typeof x === 'string' && x.trim()).join('\n').trim();
    if (!text) continue;
    const images = blocks.filter((b) => b.type === 'image' && /^https:\/\//.test(b.url || '')).map((b) => ({ url: b.url, caption: b.caption || '' }));
    return { text, images, title: s.section };
  }
  return null;
}

module.exports = { lessonByTitle, blockText };
