#!/usr/bin/env node
/**
 * CBSE Class 1 Arts and Physical Education and Well Being, built the way every
 * other subject is served, from data/cbse-class1-arts-pe-content.json:
 *   - a textbook PDF per unit (View in Book)        -> Cloudinary ncert_books/<bookPath>
 *   - Learn / Listen / Quiz for every topic          -> Supabase unit_content_sections
 *   - the unit's chapter test (Practice button)      -> Supabase chapter_exercises
 *   - lesson chunks the Learning Path lists topics by -> Qdrant aivorah_curriculum_chunks_v1
 *   - the two chapter files the syllabus map reads   -> data/curricula/cbse-g1-*-chapters.json
 *
 *   node scripts/build-cbse-class1-arts-pe.cjs                # build locally only (PDFs to --out)
 *   node scripts/build-cbse-class1-arts-pe.cjs --upload       # build, then upload all of it
 *
 * --upload needs CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET, SUPABASE_URL/SERVICE_KEY and
 * QDRANT_URL/API_KEY. Re-runnable: it overwrites only these Class 1 Arts/PE items.
 */
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const content = require(path.join(ROOT, 'data', 'cbse-class1-arts-pe-content.json'));
const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const OUT = arg('--out') || path.join(os.tmpdir(), 'cbse-class1-arts-pe');
const UPLOAD = process.argv.includes('--upload');
const COLLECTION = 'aivorah_curriculum_chunks_v1';
const EMBED_MODEL = 'Xenova/all-MiniLM-L6-v2';
const MAX_CHUNKS_PER_TOPIC = 12;
const NO_BOOK_NOTE = 'NCERT prescribes no Class 1 textbook for this subject. These are school learning units.';

// ── helpers ──────────────────────────────────────────────────────────────────
const hash = (s) => crypto.createHash('sha1').update(s).digest();
// Options in a fixed but mixed order, so the right answer is not always first.
function shuffled(options, correct, seed) {
  const order = options.map((o, i) => ({ o, i, k: hash(`${seed}|${o}`).readUInt32BE(0) })).sort((a, b) => a.k - b.k);
  return { options: order.map((x) => x.o), correctIndex: order.findIndex((x) => x.i === correct) };
}
const pdfName = (book, n) => `${book.code}${String(n).padStart(2, '0')}.pdf`;
const pointId = (subject, topic, i) => {
  const h = hash(`cbse-g1|${subject}|${topic}|${i}`).toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const label = (s, words = 12) => String(s).replace(/[?.]$/, '').split(/\s+/).slice(0, words).join(' ');

// ── textbook PDF ─────────────────────────────────────────────────────────────
async function makePdf(book, unit, unitNo) {
  const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle(`${book.bookTitle} - Unit ${unitNo}: ${unit.title}`);
  doc.setAuthor('Aivorah');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595, H = 842, M = 56, ACCENT = rgb(0.78, 0.33, 0.11), INK = rgb(0.13, 0.13, 0.13), SOFT = rgb(0.4, 0.4, 0.4);
  let page, y;
  const pages = [];
  const newPage = () => { page = doc.addPage([W, H]); pages.push(page); y = H - M; };
  const wrap = (text, f, size, width) => {
    const out = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const w of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${w}` : w;
        if (f.widthOfTextAtSize(next, size) > width && line) { out.push(line); line = w; } else line = next;
      }
      out.push(line);
    }
    return out;
  };
  const write = (text, { f = font, size = 15, color = INK, gap = 6, indent = 0 } = {}) => {
    for (const line of wrap(text, f, size, W - 2 * M - indent)) {
      if (y - size < M + 20) newPage();
      page.drawText(line, { x: M + indent, y: y - size, size, font: f, color });
      y -= size + 5;
    }
    y -= gap;
  };
  const heading = (text, size = 20) => { if (y < M + 120) newPage(); write(text, { f: bold, size, color: ACCENT, gap: 8 }); };

  // Cover and unit opening.
  newPage();
  write(book.bookTitle, { f: bold, size: 16, color: SOFT, gap: 30 });
  write(`Unit ${unitNo}`, { f: bold, size: 22, color: ACCENT, gap: 4 });
  write(unit.title, { f: bold, size: 30, gap: 24 });
  write(unit.intro, { size: 17, gap: 18 });
  write('In this unit', { f: bold, size: 16, gap: 4 });
  unit.topics.forEach((t, i) => write(`${i + 1}. ${t.title}`, { size: 16, indent: 12, gap: 2 }));
  y -= 20;
  write(`${NO_BOOK_NOTE} ${book.source}`, { size: 10, color: SOFT });

  const topicPages = [];
  for (const t of unit.topics) {
    newPage();
    const from = pages.length;
    heading(t.title, 24);
    write(t.intro, { size: 16, gap: 14 });
    for (const [h, text] of t.points) {
      write(h, { f: bold, size: 15, gap: 2 });
      write(text, { size: 15, gap: 12 });
    }
    heading('Words to know', 17);
    for (const [w, m] of t.words) write(`${w} - ${m}`, { size: 14, indent: 12, gap: 2 });
    y -= 10;
    heading("Let's do it", 17);
    write(t.activity, { size: 15, gap: 12 });
    heading('Remember', 17);
    for (const k of t.keyPoints) write(`* ${k}`, { size: 14, indent: 12, gap: 2 });
    topicPages.push({ from, to: pages.length });
  }

  newPage();
  const exercisePage = pages.length;
  heading('Questions', 24);
  unit.exercises.forEach((q, i) => {
    write(`${i + 1}. ${q.type === 'true_false' ? `True or false? ${q.text}` : q.text}`, { size: 15, gap: 4 });
    if (q.options) q.optionsShown.forEach((o, j) => write(`(${'abcd'[j]}) ${o}`, { size: 14, indent: 18, gap: 1 }));
    y -= 10;
  });

  pages.forEach((p, i) => p.drawText(`${unit.title}  |  ${i + 1}`, { x: M, y: 28, size: 9, font, color: SOFT }));
  return { bytes: await doc.save(), topicPages, exercisePage, pageCount: pages.length };
}

// ── lesson (Learn / Listen / Quiz), chapter test and chunks ──────────────────
function lessonFor(book, unit, unitNo, t, pages) {
  const page = pages.from;
  const learn = {
    whatYoullLearn: t.keyPoints.slice(0, 4),
    blocks: [
      { type: 'overview', text: t.intro },
      ...t.points.map(([h, text]) => ({ type: 'explanation', title: h, text: /[?]$/.test(h) ? `${h} ${text}` : text })),
      { type: 'key_terms', items: t.words.map(([term, definition]) => ({ term, definition })) },
      { type: 'activity', text: t.activity },
      { type: 'key_points', items: t.keyPoints },
    ],
  };
  const pairs = [];
  for (let i = 0; i < t.points.length; i += 2) pairs.push(t.points.slice(i, i + 2));
  const say = (text) => ({ speaker: 'Narrator', text, page });
  const listen = [
    {
      heading: `Let's learn: ${t.title}`,
      lines: [say(`This is Unit ${unitNo}, ${unit.title}, from ${book.bookTitle}.`), say(`Today we learn about ${t.title}.`), say(t.intro)],
      visual: { kind: 'web', title: t.title, center: t.title, nodes: t.points.map(([h]) => ({ label: label(h) })) },
    },
    ...pairs.map((pair) => ({
      heading: label(pair[0][0]),
      lines: pair.flatMap(([h, text]) => [say(/[?]$/.test(h) ? h : `${h}.`), say(text)]),
      visual: { kind: 'table', title: 'Words to know', headers: ['Word', 'Meaning'], rows: t.words.map(([w, m]) => [w, m]) },
    })),
    {
      heading: "Let's do it",
      lines: [say(t.activity), say(`Remember: ${t.keyPoints.join(' ')}`)],
      visual: { kind: 'flow', title: 'Remember', steps: t.keyPoints.map((k) => label(k)) },
    },
  ];
  const quiz = t.quiz.map((q, i) => {
    const s = shuffled(q.options, q.a, `${t.title}|quiz|${i}`);
    return { question: q.q, options: s.options, correctIndex: s.correctIndex, explanation: q.why, page };
  });
  return { learn, listen, quiz };
}

function chunksFor(book, unit, t, pdf, pages) {
  const texts = [
    `${t.title}\n\n${unit.title}: ${t.intro}`,
    ...t.points.map(([h, text]) => `${t.title}: ${h}\n\n${text}`),
    `${t.title}: words to know\n\n${t.words.map(([w, m]) => `${w}: ${m}`).join('\n')}`,
    `${t.title}: let's do it\n\n${t.activity}\n\nRemember:\n${t.keyPoints.join('\n')}`,
  ].slice(0, MAX_CHUNKS_PER_TOPIC);
  return texts.map((text, i) => ({
    curriculum: 'NCERT', grade: 1, subject: book.subject, topic: t.title,
    chapter: unit.no, chapter_title: unit.title, content_type: 'text', chunk_index: i, text, content: text,
    source: `ncert_books/grade1/${book.folder}/${pdf}`,
    source_reference: `CBSE Class 1 ${book.subject} | ${pdf} | Page ${pages.from}`,
    origin: 'aivorah-class1-units',
  }));
}

async function build() {
  fs.mkdirSync(OUT, { recursive: true });
  const out = { pdfs: [], sections: [], exercises: [], chunks: [] };
  for (const book of content.books) {
    const chapterDoc = { curriculum: 'CBSE', grade: 'Grade 1', subject: book.subject, code: book.code, imageSubject: book.folder === 'fine_arts' ? 'Fine_Arts' : 'Physical_Education', book: book.bookTitle, note: NO_BOOK_NOTE, source: book.source, chapters: [] };
    for (const [ui, unit] of book.units.entries()) {
      const unitNo = ui + 1;
      unit.no = unitNo;
      const pdf = pdfName(book, unitNo);
      const bookPath = `grade1/${book.folder}/${pdf}`;
      for (const [qi, q] of unit.exercises.entries()) {
        if (q.options) {
          const s = shuffled(q.options, q.options.indexOf(q.answer.replace(/\.$/, '')) < 0 ? 0 : q.options.indexOf(q.answer.replace(/\.$/, '')), `${unit.title}|ex|${qi}`);
          q.optionsShown = s.options;
        }
      }
      const made = await makePdf(book, unit, unitNo);
      const file = path.join(OUT, pdf);
      fs.writeFileSync(file, made.bytes);
      out.pdfs.push({ file, bookPath, pages: made.pageCount });

      unit.topics.forEach((t, ti) => {
        const pages = made.topicPages[ti];
        const { learn, listen, quiz } = lessonFor(book, unit, unitNo, t, pages);
        out.sections.push({
          curriculum: 'CBSE', grade: 1, subject: book.subject, book_code: book.code, pdf_file: pdf, unit_no: unitNo, unit_title: unit.title,
          section_no: ti + 1, section_title: t.title, page_from: pages.from, page_to: pages.to, lang: 'en', learn, listen, quiz, model: 'manual',
        });
        out.chunks.push(...chunksFor(book, unit, t, pdf, pages));
      });

      const questions = unit.exercises.map((q, i) => ({
        number: String(i + 1),
        text: q.type === 'true_false' ? `True or false? ${q.text}` : q.text,
        type: q.type,
        ...(q.optionsShown ? { options: q.optionsShown.map((o, j) => ({ label: `(${'abcd'[j]})`, text: o })) } : {}),
        ...(q.answer ? { answer: q.answer } : {}),
        page: made.exercisePage,
      }));
      out.exercises.push({
        pdf_file: pdf, curriculum: 'CBSE', grade: 1, subject: book.subject, book_code: book.code, chapter_no: unitNo, chapter_title: unit.title,
        sections: [{ heading: 'Questions', page: made.exercisePage, questions }], question_count: questions.length,
        page_from: made.exercisePage, page_to: made.exercisePage, verification: { source: 'manual', reviewed: true }, status: 'published', source: 'manual', model: null,
      });
      chapterDoc.chapters.push({
        chapter: unitNo, pdfFile: pdf, title: unit.title, kind: 'Learning unit', bookPath, pdfFiles: [pdf],
        subtopics: unit.topics.length > 1 ? unit.topics.map((t) => ({ title: t.title })) : [],
      });
    }
    const cf = path.join(ROOT, 'data', 'curricula', `cbse-g1-${book.folder}-${book.code}-chapters.json`);
    fs.writeFileSync(cf, `${JSON.stringify(chapterDoc, null, 1)}\n`);
  }
  return out;
}

// ── upload ───────────────────────────────────────────────────────────────────
async function upload(out) {
  const need = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET', 'SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'QDRANT_URL', 'QDRANT_API_KEY'];
  const missing = need.filter((k) => !process.env[k]);
  if (missing.length) throw new Error(`missing settings: ${missing.join(', ')}`);

  const cloudinary = require('cloudinary').v2;
  cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET });
  for (const p of out.pdfs) {
    await cloudinary.uploader.upload(p.file, { resource_type: 'raw', public_id: `ncert_books/${p.bookPath}`, overwrite: true, invalidate: true, unique_filename: false, use_filename: false });
  }
  console.log(`Cloudinary: ${out.pdfs.length} PDFs uploaded`);

  const supabase = require('../services/supabase');
  const now = new Date().toISOString();
  let r = await supabase.from('unit_content_sections').upsert(out.sections.map((s) => ({ ...s, updated_at: now })), { onConflict: 'pdf_file,section_no' });
  if (r.error) throw new Error(`unit_content_sections: ${r.error.message}`);
  r = await supabase.from('chapter_exercises').upsert(out.exercises.map((e) => ({ ...e, updated_at: now })), { onConflict: 'pdf_file' });
  if (r.error) throw new Error(`chapter_exercises: ${r.error.message}`);
  console.log(`Supabase: ${out.sections.length} lesson sections, ${out.exercises.length} chapter tests`);

  const { QdrantClient } = require('@qdrant/js-client-rest');
  const client = new QdrantClient({ url: process.env.QDRANT_URL, apiKey: process.env.QDRANT_API_KEY, checkCompatibility: false });
  const info = await client.getCollection(COLLECTION);
  const vectors = info.config.params.vectors;
  const named = vectors.size ? null : Object.keys(vectors)[0];
  if ((named ? vectors[named].size : vectors.size) !== 384) throw new Error(`${COLLECTION} does not use 384-d vectors`);
  const { pipeline } = await import('@xenova/transformers');
  const embed = await pipeline('feature-extraction', EMBED_MODEL);
  const points = [];
  for (const c of out.chunks) {
    const v = Array.from((await embed(c.text.trim(), { pooling: 'mean', normalize: true })).data);
    points.push({ id: pointId(c.subject, c.topic, c.chunk_index), vector: named ? { [named]: v } : v, payload: c });
  }
  await client.upsert(COLLECTION, { wait: true, points });
  // Remove this script's older, longer chunk runs for the same topics (fixed ids, nothing else is touched).
  const keep = new Set(points.map((p) => p.id));
  const stale = [];
  for (const c of out.chunks.filter((x) => x.chunk_index === 0)) {
    for (let i = 0; i < MAX_CHUNKS_PER_TOPIC; i += 1) { const id = pointId(c.subject, c.topic, i); if (!keep.has(id)) stale.push(id); }
  }
  if (stale.length) await client.delete(COLLECTION, { wait: true, points: stale });
  console.log(`Qdrant: ${points.length} chunks upserted, ${stale.length} old ids cleared`);
}

(async () => {
  const out = await build();
  fs.writeFileSync(path.join(OUT, 'built.json'), JSON.stringify(out, null, 1));
  console.log(`Built ${out.pdfs.length} PDFs (${out.pdfs.reduce((n, p) => n + p.pages, 0)} pages), ${out.sections.length} lessons, ${out.exercises.length} chapter tests, ${out.chunks.length} chunks -> ${OUT}`);
  if (UPLOAD) await upload(out);
  else console.log('Built locally only. Add --upload to publish.');
})().catch((e) => { console.error(e.message); process.exit(1); });
