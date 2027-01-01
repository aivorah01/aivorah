// Writes the detailed explanations shown under the pictures of every CBSE book section (learn.details in
// unit_content_sections, tutor.details in math_tutor_sections; see services/curriculum/sectionDetails.js).
// One AI call per unit. Gemini reads the unit PDF itself; with --groq the PDF's text is sent instead, which is for
// trying it out on English-script books only (old Hindi/Urdu fonts have no usable text), one section per unit.
// Output: out/section-details/<pdf>.json (resumable). Nothing is saved to the database without --write, and only the
// `details` field of a section is changed.
// Usage: node scripts/build-section-details.cjs --env-file <file> [--pdf hepr101.pdf,..] [--grades 8] [--limit 1] [--groq] [--write]
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
require('dotenv').config(arg('--env-file') ? { path: path.resolve(arg('--env-file')) } : {});
const { parseJsonLoose } = require('./lib/jsonRepair.cjs');
const { pageOfPicture } = require('../services/curriculum/sectionDetails');
const supabase = require('../services/supabase');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'out', 'section-details');
const CACHE = process.env.NCERT_CHAPTER_CACHE || path.join(os.tmpdir(), 'ncert-chapters');
const BOOKS = 'https://aivorah-auth-service-g27s.onrender.com/data/ncert_books/';
const WRITE = process.argv.includes('--write');
const GROQ = process.argv.includes('--groq');
const PDFS = arg('--pdf')?.split(',');
const GRADES = arg('--grades')?.split(',').map(Number);
const LIMIT = Number(arg('--limit') || 0);
const GEMINI_MODEL = 'gemini-3-flash-preview';
const GROQ_MODEL = 'openai/gpt-oss-120b';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const d of [OUT, CACHE]) fs.mkdirSync(d, { recursive: true });

const TABLES = [
  { table: 'unit_content_sections', field: 'learn', columns: 'pdf_file, grade, subject, section_no, section_title, page_from, page_to, learn' },
  { table: 'math_tutor_sections', field: 'tutor', columns: 'pdf_file, grade, section_no, section_title, page_from, tutor' },
];

// Every built section, grouped by unit PDF.
async function units() {
  const byPdf = new Map();
  for (const t of TABLES) {
    for (let from = 0; ; from += 500) {
      let q = supabase.from(t.table).select(t.columns).order('pdf_file').order('section_no').range(from, from + 499);
      if (PDFS) q = q.in('pdf_file', PDFS);
      if (GRADES) q = q.in('grade', GRADES);
      const { data, error } = await q;
      if (error) throw new Error(`${t.table}: ${error.message}`);
      for (const r of data) {
        const u = byPdf.get(r.pdf_file) || { pdf: r.pdf_file, grade: r.grade, subject: r.subject || 'Mathematics', ...t, sections: [] };
        const content = r[t.field] || {};
        const pictures = [...(content.blocks || []).filter((b) => b.type === 'image'), ...(content.bookImages || [])];
        if (GROQ && u.sections.length) continue;
        u.sections.push({ no: r.section_no, title: r.section_title, from: r.page_from, to: r.page_to, content,
          picturePages: [...new Set(pictures.map(pageOfPicture).filter(Boolean))].sort((a, b) => a - b) });
        byPdf.set(r.pdf_file, u);
      }
      if (data.length < 500) break;
    }
  }
  return [...byPdf.values()];
}

const bookPaths = () => {
  const out = new Map();
  const dir = path.join(ROOT, 'data', 'curricula');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('-chapters.json'))) {
    for (const c of JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).chapters || []) if (c.pdfFile) out.set(c.pdfFile, c.bookPath);
  }
  return out;
};

async function pdfFor(pdf, bookPath) {
  const p = path.join(CACHE, pdf);
  if (fs.existsSync(p) && fs.statSync(p).size > 1000) return p;
  for (let i = 0; bookPath && i < 3; i += 1) {
    try {
      const r = await fetch(BOOKS + bookPath, { signal: AbortSignal.timeout(180000) });
      const b = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
      if (b && b.subarray(0, 4).toString() === '%PDF') { fs.writeFileSync(p, b); return p; }
    } catch { /* retry */ }
    await sleep(3000 * (i + 1));
  }
  return null;
}

const language = (s) => (/hindi|sanskrit/i.test(s) ? 'Hindi (Devanagari script)' : /urdu/i.test(s) ? 'Urdu (Urdu script)' : 'simple English');

const prompt = (u) => `You are Aivorah, an expert NCERT teacher. You are given one unit of the NCERT Grade ${u.grade} ${u.subject} textbook, page by page.
For each section listed below, write the detailed explanations a student reads under the pictures of that lesson.

Sections (page numbers count from the first page given):
${u.sections.map((s) => `- no ${s.no}: "${s.title}", pages ${s.from}${s.to ? `-${s.to}` : ' onward'}${s.picturePages.length ? `; pictures on pages ${s.picturePages.join(', ')}` : ''}`).join('\n')}

Rules:
- Write one explanation for every picture page listed. If a section has fewer than 2 picture pages, write 2 to 3 explanations that cover its main ideas in order.
- Each explanation teaches the part of the topic on that page: what it is, why or how it happens, and what it means, in 2 short paragraphs of 110 to 170 words together (60 to 90 words for Grades 1 to 3). Separate the paragraphs with a blank line.
- If the book describes the picture, connect it to the idea. Never describe a picture you were not shown or told about.
- Use only what the book says. No outside facts, names, dates or numbers. You may add one everyday comparison to make an idea clear.
- Teach the student directly, as a teacher talking about the idea. Never mention pages, the book, the text, the unit or "students" (not "Page 2 explains..." or "The text introduces...").
- Explain in your own words. Do not copy the book's sentences.
- Write in ${language(u.subject)} that a Grade ${u.grade} student understands. Say "unit", never "chapter". Plain text only, no markdown.
- For Maths, explain the idea and the reasoning behind each step, and check every calculation.
- "title" is 2 to 6 words naming the idea.
Output ONLY JSON: {"sections":[{"no":1,"details":[{"page":1,"title":"...","text":"..."}]}]}`;

async function post(url, headers, body) {
  for (let i = 0; ; i += 1) {
    const r = await fetch(url, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(420000) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) return j;
    const msg = `${r.status} ${(j.error?.message || '').slice(0, 220)}`;
    // Out of credit or a bad key: stop the whole run, every other unit would fail the same way.
    if ([401, 402, 403].includes(r.status) || /depleted|billing/i.test(msg)) throw Object.assign(new Error(msg), { fatal: true });
    if ((r.status !== 429 && r.status < 500) || i >= 5) throw new Error(msg);
    await sleep(20000 * (i + 1));
  }
}

async function ask(u, pdfPath) {
  if (GROQ) {
    const pages = spawnSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8', maxBuffer: 1 << 27 }).stdout.split('\f');
    const { from, to } = u.sections[0];
    const book = pages.map((t, i) => [i + 1, t.replace(/\s+/g, ' ').trim()]).filter(([n]) => n >= from && n <= (to || from + 3))
      .map(([n, t]) => `=== PAGE ${n} ===\n${t}`).join('\n').slice(0, 14000);
    if (book.length < 500) throw new Error('this book has no readable text; it needs Gemini');
    const j = await post('https://api.groq.com/openai/v1/chat/completions', { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      { model: GROQ_MODEL, temperature: 0.3, reasoning_effort: 'low', response_format: { type: 'json_object' }, messages: [{ role: 'user', content: `${prompt(u)}\n\nTHE BOOK:\n${book}` }] });
    return { text: j.choices[0].message.content, tokensIn: j.usage.prompt_tokens, tokensOut: j.usage.completion_tokens, model: GROQ_MODEL };
  }
  const j = await post(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, { 'x-goog-api-key': process.env.GEMINI_API_KEY },
    { contents: [{ parts: [{ inline_data: { mime_type: 'application/pdf', data: fs.readFileSync(pdfPath).toString('base64') } }, { text: prompt(u) }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.3, maxOutputTokens: 60000 } });
  const use = j.usageMetadata || {};
  return { text: (j.candidates?.[0]?.content?.parts || []).map((p) => p.text).join(''), tokensIn: use.promptTokenCount, tokensOut: (use.candidatesTokenCount || 0) + (use.thoughtsTokenCount || 0), model: GEMINI_MODEL };
}

// Keeps only usable explanations: real length, a title, and for long copied runs of book text, none.
function check(u, parsed, bookText) {
  const norm = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const hay = norm(bookText);
  const copied = (text) => {
    const w = norm(text).split(' ');
    for (let i = 0; i + 18 <= w.length; i += 6) if (hay.includes(w.slice(i, i + 18).join(' '))) return true;
    return false;
  };
  const notes = [];
  const out = [];
  for (const s of u.sections) {
    const got = (parsed.sections || []).find((x) => Number(x.no) === s.no)?.details || [];
    const details = got.filter((d) => {
      const ok = typeof d?.text === 'string' && d.text.split(/\s+/).length >= 40 && typeof d.title === 'string' && d.title.trim();
      if (!ok) notes.push(`section ${s.no}: too short or untitled`);
      else if (/\b(on )?page \d|\bthe (text|page|textbook) (also )?\w+s\b/i.test(d.text)) { notes.push(`section ${s.no}: talks about the page`); return false; }
      else if (copied(d.text)) { notes.push(`section ${s.no}: copies the book`); return false; }
      return ok;
    }).map((d) => ({ page: Number(d.page) || s.from, title: d.title.trim(), text: d.text.trim() }));
    if (details.length) out.push({ no: s.no, title: s.title, details }); else notes.push(`section ${s.no}: nothing usable`);
  }
  return { sections: out, notes };
}

async function save(u, sections) {
  for (const s of sections) {
    const row = u.sections.find((x) => x.no === s.no);
    const { error } = await supabase.from(u.table).update({ [u.field]: { ...row.content, details: s.details } }).eq('pdf_file', u.pdf).eq('section_no', s.no);
    if (error) throw new Error(`save failed: ${error.message}`);
  }
}

(async () => {
  const paths = bookPaths();
  const list = await units();
  console.log(`units: ${list.length}, sections: ${list.reduce((n, u) => n + u.sections.length, 0)}, write: ${WRITE}`);
  let asked = 0;
  const total = { in: 0, out: 0, units: 0 };
  for (const u of list) {
    const file = path.join(OUT, `${u.pdf}.json`);
    const label = `G${u.grade} ${u.subject} ${u.pdf}`;
    try {
      let rec = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
      if (!rec?.sections.length) {
        if (LIMIT && asked >= LIMIT) break;
        asked += 1;
        const pdfPath = await pdfFor(u.pdf, paths.get(u.pdf));
        if (!pdfPath) { console.log(`${label}: book not found`); continue; }
        const r = await ask(u, pdfPath);
        const text = spawnSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8', maxBuffer: 1 << 27 }).stdout || '';
        const result = check(u, parseJsonLoose(r.text), text);
        if (!result.sections.length) throw new Error(`nothing usable (${result.notes.slice(0, 2).join('; ')})`); // not kept, so the next run asks again
        rec = { pdf: u.pdf, model: r.model, tokensIn: r.tokensIn, tokensOut: r.tokensOut, ...result, saved: false };
        fs.writeFileSync(file, JSON.stringify(rec, null, 1));
        total.in += r.tokensIn || 0; total.out += r.tokensOut || 0; total.units += 1;
        console.log(`${label}: ${rec.sections.length}/${u.sections.length} sections, ${rec.sections.reduce((n, s) => n + s.details.length, 0)} explanations, tokens ${r.tokensIn}+${r.tokensOut}${rec.notes.length ? ` | ${rec.notes.slice(0, 3).join('; ')}` : ''}`);
      }
      if (WRITE && !rec.saved) { await save(u, rec.sections); rec.saved = true; fs.writeFileSync(file, JSON.stringify(rec, null, 1)); }
    } catch (e) {
      console.log(`${label}: FAILED ${e.message}`);
      if (e.fatal) break;
    }
  }
  console.log(`DONE: ${total.units} units written this run, tokens in ${total.in}, out ${total.out}`);
})();
