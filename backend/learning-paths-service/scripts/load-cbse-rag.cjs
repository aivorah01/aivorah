#!/usr/bin/env node
/**
 * Checks which CBSE chapters are missing in the RAG (Qdrant) and adds them. Two collections are looked at:
 *   aivorah_curriculum_chunks_v1    lesson text, read by the AI Coach, assignments and the Learning Path
 *   aivorah_chapter_practice_v1     practice questions, FAQs and rubrics (services/chapterPractice)
 *
 * The text of a chapter is missing when none of the app's lessons are stored for its PDF under its present subject and
 * it has at most THIN pieces of text, or its lessons are kept in data/unit-content. The text is taken from the ready
 * lessons of the app: data/unit-content/*.json, or the live Learning Path for lessons that are only in the database.
 * Practice is missing when none is stored for the PDF; it is taken from data/chapter-practice/*.json.
 *
 *   node scripts/load-cbse-rag.cjs --grades 6,7                    # check only
 *   node scripts/load-cbse-rag.cjs --grades 6,7 --apply            # add what is missing
 *   node scripts/load-cbse-rag.cjs --grades 6,7 --out report.json  # also save the full list
 *
 * Needs QDRANT_URL and QDRANT_API_KEY. It only adds: nothing stored is changed or deleted. Every point has a fixed id,
 * so a re-run writes the same points again. --apply lists the ids it wrote in out/, so they can be taken out later.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { subjectsFor, chaptersFor } = require('../services/syllabus-map');
const practiceShape = require('../services/chapterPractice/shape');
const { getBuiltIn } = require('../services/chapterPractice/builtIn');

const CHUNKS = 'aivorah_curriculum_chunks_v1';
const PRACTICE = practiceShape.COLLECTION;
const LIVE = 'https://aivorah-backend-345426001727.asia-south1.run.app/learning-paths';
const DATA = path.join(__dirname, '..', 'data');
const MAX_CHARS = 900; // all-MiniLM-L6-v2 reads about 256 tokens, so a longer chunk would be searched by its start only

const THIN = 2; // a chapter with so few pieces of text is only a heading or an introduction

const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };

// ── Lesson block -> plain text ──────────────────────────────────────────
const join = (list, fn) => (Array.isArray(list) ? list : []).map(fn).filter(Boolean).join('\n');
function blockText(b) {
  const head = b.title || b.caption || '';
  const body = {
    vocabulary: () => join(b.items, (x) => `${x.term}: ${x.meaning}`),
    key_terms: () => join(b.items, (x) => (typeof x === 'string' ? x : `${x.term}: ${x.meaning || x.definition || ''}`)),
    table: () => join([b.headers, ...(b.rows || [])], (r) => (r || []).join(' | ')),
    cause_and_effect: () => join(b.items, (x) => `${x.cause}. So: ${x.effect}`),
    comparison: () => join(b.items, (x) => `${x.name}: ${x.description}`),
    timeline: () => join(b.events, (x) => `${x.date}: ${x.description}`),
    process: () => join(b.steps, (x, i) => `${i + 1}. ${typeof x === 'string' ? x : x.text || x.description || ''}`),
    key_points: () => join(b.items, (x) => `- ${x}`),
    poem_line: () => `${b.sourceText}\n${b.explanation || ''}`,
    worked_example: () => [b.problem, join(b.steps, (s) => [s.explanation, s.calculation].filter(Boolean).join(' ')), b.finalAnswer && `Answer: ${b.finalAnswer}`].filter(Boolean).join('\n'),
  }[b.type];
  // Pictures and diagrams have no text of their own.
  if (['image', 'visual', 'visual_representation'].includes(b.type)) return '';
  const text = body ? body() : [b.text, b.explanation, join(b.items, (x) => (typeof x === 'string' ? x : ''))].filter(Boolean).join('\n');
  return [head, text].filter((x) => String(x || '').trim()).join('\n').trim();
}

/** One lesson -> its chunk texts: whole blocks packed up to MAX_CHARS; a block that is longer is cut at sentence ends. */
function chunkTexts(title, blocks) {
  const pieces = (blocks || []).map(blockText).filter(Boolean)
    .flatMap((t) => (t.length <= MAX_CHARS ? [t] : t.match(new RegExp(`[\\s\\S]{1,${MAX_CHARS}}(?:[.?!।\\n]|$)|[\\s\\S]{1,${MAX_CHARS}}`, 'g')).map((x) => x.trim())))
    .filter(Boolean);
  const out = [];
  for (const p of pieces) {
    const last = out[out.length - 1];
    if (last && last.length + p.length + 2 <= MAX_CHARS) out[out.length - 1] = `${last}\n\n${p}`;
    else out.push(p);
  }
  return out.map((t) => `${title}\n\n${t}`);
}

// Ids of one chapter sort in reading order, because the Learning Path lists topics in the order Qdrant returns them.
function chunkId(pdf, subject, lessonNo, chunkNo) {
  const h = crypto.createHash('sha1').update(`cbse-rag|${pdf}|${subject}`).digest('hex');
  const hex = (n) => n.toString(16).padStart(2, '0');
  return `${h.slice(0, 8)}-${hex(lessonNo)}${hex(chunkNo)}-5${h.slice(9, 12)}-a${h.slice(12, 15)}-${h.slice(15, 27)}`;
}

/** [{ id, payload }] for the lessons ([{ title, page, lang, blocks }]) of one chapter of the syllabus map. */
function chunkPoints(ch, lessons) {
  return lessons.flatMap((l, li) => chunkTexts(l.title, l.blocks).map((text, ci) => ({
    id: chunkId(ch.pdfFile, ch.subject, li + 1, ci),
    payload: {
      curriculum: 'NCERT', grade: ch.grade, subject: ch.subject, topic: l.title,
      chapter: ch.chapter, chapter_title: ch.title, content_type: 'explanation', chunk_index: ci,
      text, content: text,
      source: ch.bookPath ? `ncert_books/${ch.bookPath}` : `aivorah/grade${ch.grade}/${ch.pdfFile}`,
      source_reference: `CBSE Class ${ch.grade} ${ch.subject} | ${ch.pdfFile} | ${ch.title}`,
      ...(l.lang ? { lang: l.lang } : {}), ...(ch.noBook ? { no_book: true } : {}),
      origin: 'aivorah-lessons',
    },
  })));
}

/** The practice points of a chapter kept with the code; null when it is not. */
function practicePoints(ch) {
  const p = getBuiltIn(ch.pdfFile);
  if (!p) return null;
  const count = p.sections.reduce((n, s) => n + s.questions.length, 0);
  const u = { curriculum: 'CBSE', grade: ch.grade, subject: ch.subject, chapterNo: ch.chapter, chapterTitle: ch.title, book: ch.book || '' };
  return practiceShape.toPoints(u, String(ch.pdfFile).toLowerCase(), {
    questionBank: { sections: p.sections, questionCount: count }, illustrations: p.illustrations || [], faqs: p.faqs || [], rubric: p.rubric,
  });
}

// ── What is stored ──────────────────────────────────────────────────────
async function scroll(client, collection, filter, fields) {
  const points = [];
  let offset;
  do {
    const r = await client.scroll(collection, { limit: 1000, offset, with_payload: fields, with_vector: false, filter });
    points.push(...r.points);
    offset = r.next_page_offset;
  } while (offset);
  return points;
}
const pdfOf = (p) => (String(p.source || p.source_reference || '').match(/([a-z0-9]+\.pdf)/i) || [])[1]?.toLowerCase() || '(no file name)';

async function stored(client, grade) {
  const chunks = new Map(); // "<subject>|<pdf>" -> { text, image, own }
  for (const { payload: p } of await scroll(client, CHUNKS, { must: [{ key: 'grade', match: { value: grade } }] }, ['subject', 'source', 'source_reference', 'content_type', 'origin'])) {
    const key = `${p.subject}|${pdfOf(p)}`;
    const e = chunks.get(key) || { text: 0, image: 0, own: 0 };
    e[p.content_type === 'image' ? 'image' : 'text'] += 1;
    if (p.origin === 'aivorah-lessons') e.own += 1;
    chunks.set(key, e);
  }
  const practice = new Map(); // chapter_key -> points
  for (const { payload: p } of await scroll(client, PRACTICE, { must: [{ key: 'curriculum', match: { value: 'CBSE' } }, { key: 'grade', match: { value: grade } }] }, ['chapter_key'])) {
    practice.set(p.chapter_key, (practice.get(p.chapter_key) || 0) + 1);
  }
  return { chunks, practice };
}

/** One row per chapter of the syllabus, and the stored files that no chapter uses. */
function compare(grade, have) {
  const rows = [];
  const used = new Set();
  for (const { subject } of subjectsFor(grade)) {
    for (const ch of chaptersFor(grade, subject)) {
      const pdf = String(ch.pdfFile).toLowerCase();
      const key = `${subject}|${pdf}`;
      used.add(key);
      rows.push({
        ch, subject, pdf, text: have.chunks.get(key)?.text || 0, practice: have.practice.get(pdf) || 0,
        own: have.chunks.get(key)?.own || 0,
        otherSubjects: [...have.chunks].filter(([k, v]) => k.endsWith(`|${pdf}`) && k !== key && v.text).map(([k, v]) => `${k.split('|')[0]} (${v.text})`),
      });
    }
  }
  const extra = [...have.chunks].filter(([k]) => !used.has(k)).map(([k, v]) => ({ key: k, ...v }));
  return { rows, extra };
}

/** True when the app's lessons of this chapter still have to be added. */
const lacksText = (r) => !r.own && (r.text <= THIN || Boolean(readyLessons(r.pdf)));

/** A maths lesson is kept as worked examples (math_tutor_sections): the same text as lesson blocks. */
function tutorBlocks(t) {
  return [
    { type: 'paragraph', text: t.intro },
    { type: 'paragraph', title: 'Key idea', text: t.keyIdea },
    ...(t.examples || []).map((e) => ({
      type: 'worked_example', title: e.title, problem: e.problem, finalAnswer: e.answer,
      steps: (e.steps || []).map((x) => ({ explanation: x.say, calculation: x.show })),
    })),
  ];
}

// ── Lessons of the app ──────────────────────────────────────────────────
let _ready;
function readyLessons(pdf) {
  if (!_ready) {
    _ready = new Map();
    const dir = path.join(DATA, 'unit-content');
    for (const f of fs.readdirSync(dir).filter((x) => /^cbse-.*-sections\.json$/.test(x))) {
      for (const r of JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))) {
        if (!_ready.has(r.pdf_file)) _ready.set(r.pdf_file, []);
        _ready.get(r.pdf_file).push({ title: r.section_title, lang: r.lang, blocks: r.learn ? r.learn.blocks : tutorBlocks(r.tutor) });
      }
    }
  }
  return _ready.get(pdf);
}
const units = new Map();
async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`${r.status} from ${url}`);
  return r.json();
}
async function liveLessons(ch) {
  const q = `curriculum=CBSE&grade=${encodeURIComponent(`Grade ${ch.grade}`)}&subject=${encodeURIComponent(ch.subject)}`;
  if (!units.has(q)) units.set(q, getJson(`${LIVE}/teacher/syllabus/current?${q}`).then((d) => d.units));
  const unit = (await units.get(q)).find((u) => String(u.pdfFile || u.practiceFile || '').toLowerCase() === String(ch.pdfFile).toLowerCase());
  const out = [];
  for (const t of unit?.topics || []) {
    const d = await getJson(`${LIVE}/teacher/syllabus/topic-by-name/resources?${q}&topic=${encodeURIComponent(t.name)}&pdf=${ch.pdfFile}`);
    const p = (d.resources || []).find((r) => r.resourceType === 'AI_EXPLANATION')?.payload;
    if (p?.blocks?.length) out.push({ title: t.name, lang: p.lang, blocks: p.blocks });
  }
  return out;
}

async function embedAll(texts) {
  const { pipeline } = await import('@xenova/transformers');
  const embed = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2'); // the model both collections are searched with
  const out = [];
  for (const t of texts) out.push(Array.from((await embed(String(t).slice(0, 2000) || ' ', { pooling: 'mean', normalize: true })).data));
  return out;
}
async function write(client, collection, points, texts) {
  const params = (await client.getCollection(collection)).config.params.vectors;
  const name = params.size ? null : Object.keys(params)[0]; // a collection may name its vector
  const size = name ? params[name].size : params.size;
  if (size !== 384) throw new Error(`${collection} expects ${size}-d vectors, not 384`);
  const vectors = (await embedAll(texts)).map((v) => (name ? { [name]: v } : v));
  for (let i = 0; i < points.length; i += 64) {
    await client.upsert(collection, { wait: true, points: points.slice(i, i + 64).map((p, j) => ({ ...p, vector: vectors[i + j] })) });
  }
}

async function main() {
  const grades = (arg('--grades') || '').split(',').map(Number).filter(Boolean);
  if (!grades.length) throw new Error('--grades is required, for example --grades 6,7');
  const { QDRANT_URL, QDRANT_API_KEY } = process.env;
  if (!QDRANT_URL || !QDRANT_API_KEY) throw new Error('QDRANT_URL and QDRANT_API_KEY are required');
  const { QdrantClient } = require('@qdrant/js-client-rest');
  const client = new QdrantClient({ url: QDRANT_URL, apiKey: QDRANT_API_KEY, checkCompatibility: false });

  const report = {};
  const missing = [];
  for (const grade of grades) {
    const { rows, extra } = compare(grade, await stored(client, grade));
    report[grade] = { chapters: rows.map(({ ch, ...r }) => ({ chapter: ch.chapter, title: ch.title, ...r })), extra };
    missing.push(...rows.filter((r) => lacksText(r) || !r.practice));
    console.log(`\nClass ${grade}`);
    for (const subject of [...new Set(rows.map((r) => r.subject))]) {
      const mine = rows.filter((r) => r.subject === subject);
      const list = (l) => (l.length ? ` [${l.map((r) => r.pdf.replace('.pdf', '')).join(' ')}]` : '');
      const noText = mine.filter(lacksText);
      const noPractice = mine.filter((r) => !r.practice);
      console.log(`  ${subject}: ${mine.length} chapters, ${mine.reduce((n, r) => n + r.text, 0)} text chunks; lessons to add ${noText.length}${list(noText)}; without practice ${noPractice.length}${list(noPractice)}`);
    }
    const bySubject = {};
    for (const e of extra) { const [s, pdf] = e.key.split('|'); const b = pdf.replace(/\d{2}\.pdf$/, ''); const k = `${s} ${b}`; bySubject[k] = (bySubject[k] || 0) + e.text; }
    console.log(`  Stored but not in the syllabus (text chunks): ${Object.entries(bySubject).map(([k, n]) => `${k} ${n}`).join('; ') || 'none'}`);
  }
  if (arg('--out')) fs.writeFileSync(arg('--out'), JSON.stringify(report, null, 1));

  const chunks = [];
  const practice = [];
  const noSource = [];
  for (const row of missing) {
    const { ch, pdf, practice: n } = row;
    if (lacksText(row)) {
      const pts = chunkPoints(ch, readyLessons(pdf) || await liveLessons(ch));
      if (pts.length) chunks.push(...pts); else noSource.push(`${pdf} lesson text`);
    }
    if (!n) { const pts = practicePoints(ch); if (pts) practice.push(...pts); else noSource.push(`${pdf} practice`); }
  }
  const ids = new Set(chunks.map((p) => p.id));
  if (ids.size !== chunks.length) throw new Error('two chunks share an id');
  console.log(`\nTo add: ${chunks.length} text chunks and ${practice.length} practice points.`);
  if (noSource.length) console.log(`Nothing to add from: ${noSource.join(', ')}`);
  if (!process.argv.includes('--apply')) { console.log('Check only. Nothing written. Add --apply to load.'); return; }

  const practiceReady = practice.map((p) => ({ id: practiceShape.pointId(p.id), payload: p.payload }));
  const outDir = path.join(__dirname, '..', 'out');
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, `rag-added-${Date.now()}.json`);
  fs.writeFileSync(file, JSON.stringify({ [CHUNKS]: chunks.map((p) => p.id), [PRACTICE]: practiceReady.map((p) => p.id) }));
  const before = [(await client.count(CHUNKS, { exact: true })).count, (await client.count(PRACTICE, { exact: true })).count];
  if (chunks.length) await write(client, CHUNKS, chunks, chunks.map((p) => p.payload.text));
  if (practice.length) await write(client, PRACTICE, practiceReady, practice.map((p) => p.text));
  const after = [(await client.count(CHUNKS, { exact: true })).count, (await client.count(PRACTICE, { exact: true })).count];
  console.log(`${CHUNKS}: ${before[0]} -> ${after[0]} points\n${PRACTICE}: ${before[1]} -> ${after[1]} points\nIds written: ${file}`);
}

if (require.main === module) main().catch((e) => { console.error(e.message || e); process.exit(1); });

module.exports = { blockText, chunkTexts, chunkPoints, practicePoints, compare, lacksText, tutorBlocks, readyLessons, MAX_CHARS };
