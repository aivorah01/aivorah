// Builds Learn + Listen (with a visual per scene) + a Practice quiz for every section of every non-Maths NCERT unit,
// Grades 1-12, including Hindi and Urdu. One Gemini call per unit reads the unit PDF itself (page images), so books
// set in old Hindi/Urdu fonts work too. Code checks what it can: lesson blocks against the service's block schema,
// visuals against the app's visual rules, and (for English-script books) that section titles and quiz answers
// appear in the book text. Output: out/unit-content/<pdf>.json (resumable) and, with --write, `unit_content_sections`.
// Usage: node scripts/build-unit-content.cjs --env-file ../aivorah-students-service/.env [--grades 8] [--subjects English] [--limit 1] [--write]
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const dotenv = require('dotenv');
const { parseJsonLoose } = require('./lib/jsonRepair.cjs');
const { pagePictures, uploadPicture } = require('./lib/bookPictures.cjs');

const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const ENV_FILE = arg('--env-file');
if (ENV_FILE) {
  const e = dotenv.parse(fs.readFileSync(path.resolve(ENV_FILE)));
  process.env.SUPABASE_URL = e.SUPABASE_URL;
  process.env.SUPABASE_SERVICE_KEY = e.SUPABASE_SERVICE_KEY || e.SUPABASE_SERVICE_ROLE_KEY;
}
require('dotenv').config();
const { validateEnrichment } = require('../services/curriculum/blockSchema');

const ROOT = path.join(__dirname, '..');
const CACHE = process.env.NCERT_CHAPTER_CACHE || os.tmpdir();
const OUT = path.join(ROOT, 'out', 'unit-content');
const WRITE = process.argv.includes('--write');
const GRADES = (arg('--grades') || '8,9,10,6,7,11,12,5,4,3,2,1').split(',').map(Number);
const SUBJECTS = arg('--subjects') ? arg('--subjects').toLowerCase().split(',') : null;
const LIMIT = Number(arg('--limit') || 0);
const SKIP_SAVED = process.argv.includes('--skip-saved');
// The Render auth service is retired; books are served by the Cloud Run backend's auth service.
const BOOKS = process.env.NCERT_BOOKS_URL || 'https://aivorah-backend-345426001727.asia-south1.run.app/auth/data/ncert_books/';
// GEMINI_MODELS=gemini-3-flash-preview keeps a run off the lighter model, whose lessons are short.
const MODELS = (process.env.GEMINI_MODELS || 'gemini-3-flash-preview,gemini-flash-lite-latest').split(',');
const PARTS = path.join(ROOT, 'out', 'unit-parts');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(PARTS, { recursive: true });

const keyFile = path.join(os.homedir(), '.config', 'aivorah', 'gemini_keys.txt');
const loadKeys = () => [...new Set([process.env.GEMINI_API_KEY, ...(fs.existsSync(keyFile) ? fs.readFileSync(keyFile, 'utf8').split(/\r?\n/) : [])]
  .map((k) => (k || '').trim()).filter(Boolean))];
let KEYS = loadKeys();
const restedUntil = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Core subjects first so the most-used lessons are ready soonest.
const PRIORITY = ['english', 'hindi', 'science', 'social science', 'the world around us', 'sanskrit', 'urdu', 'physics', 'chemistry', 'biology', 'history', 'geography', 'political science', 'economics'];
const rank = (s) => { const i = PRIORITY.indexOf(String(s).toLowerCase()); return i === -1 ? PRIORITY.length : i; };

// How long Groq asks us to wait after a 429 ("Please try again in 3m13.1s"), plus 2 s; a minute if it does not say.
// Its daily token limit refills gradually, so waiting exactly this long (not hours) keeps a long build moving.
function groqWait(message) {
  const m = String(message || '').match(/try again in (?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/i);
  const ms = m ? ((Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0)) * 1000 : 0;
  return (ms || 60e3) + 2000;
}

function units() {
  const cat = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'book-catalog.json'), 'utf8'));
  const books = cat.books || cat;
  const out = [];
  for (const f of fs.readdirSync(path.join(ROOT, 'data', 'curricula')).filter((x) => x.endsWith('-chapters.json'))) {
    const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'curricula', f), 'utf8'));
    const code = j.code || f.split('-').slice(-2)[0];
    if (!j.subject || /math/i.test(j.subject) || books[code]?.hidden) continue;
    if (SUBJECTS && !SUBJECTS.includes(j.subject.toLowerCase())) continue;
    const grade = Number(String(j.grade).replace(/\D/g, ''));
    for (const c of j.chapters || []) {
      out.push({ grade, subject: j.subject, code, book: books[code]?.title || code, unitNo: c.chapter, unitTitle: c.title || '', pdf: c.pdfFile, bookPath: c.bookPath, noBook: c.noBook === true });
    }
  }
  return out.filter((u) => GRADES.includes(u.grade))
    .sort((a, b) => GRADES.indexOf(a.grade) - GRADES.indexOf(b.grade) || rank(a.subject) - rank(b.subject) || a.subject.localeCompare(b.subject) || a.code.localeCompare(b.code) || a.unitNo - b.unitNo);
}

async function pdfFor(u) {
  const p = path.join(CACHE, u.pdf);
  if (fs.existsSync(p) && fs.statSync(p).size > 1000) return p;
  for (let i = 0; i < 3; i += 1) {
    try {
      const r = await fetch(BOOKS + u.bookPath, { signal: AbortSignal.timeout(180000) });
      if (r.ok) { fs.writeFileSync(p, Buffer.from(await r.arrayBuffer())); if (fs.statSync(p).size > 1000) return p; }
    } catch { /* retry */ }
    await sleep(3000 * (i + 1));
  }
  return null;
}

const language = (u) => (/hindi/i.test(u.subject) ? 'Hindi (Devanagari script)' : /urdu/i.test(u.subject) ? 'Urdu (Urdu script)' : /sanskrit/i.test(u.subject) ? 'Hindi (Devanagari script), quoting Sanskrit lines as printed' : 'English');
const level = (g) => (g <= 2 ? 'very short sentences and everyday words for a 6-7 year old' : g <= 5 ? 'short sentences and simple words'
  : g <= 8 ? 'clear, friendly and simple language' : 'precise subject terms, explained step by step, suitable for board exams');

// --rich: a fuller lesson (asked for Class 1, where the default came out too short), written to the child.
const RICH = process.argv.includes('--rich');
const richRules = () => (RICH ? `
DEPTH (important): write a FULL lesson, not notes. For EVERY section give at least 10 learn blocks: an overview, at least 4 explanation blocks of 3-5 full sentences each, at least one example block, a vocabulary block with 4 or more words from the book and their meanings, an activity block, a tip or common_mistake block, and key_points at the end. Every listen scene has 4-6 lines. Speak to the child as "you". The book's notes for teachers (e.g. "ask the children") become things the child does or thinks about - never instructions to a teacher.` : '');
const prompt = (u, pages) => `You are Aivorah, an expert NCERT teacher. The attached PDF is Unit ${u.unitNo} "${u.unitTitle}" (${pages} pages) of the NCERT Grade ${u.grade} ${u.subject} textbook "${u.book}".
Write everything in ${language(u)}, using ${level(u.grade)}. Use ONLY this book's content - no outside facts, names, dates or numbers. Say "unit", never "chapter".
This is a full lesson that sits beside the real book, NOT a summary: cover EVERY idea, fact, example, activity, question box and new word in each section, in order, explained so a Grade ${u.grade} student understands it. You may explain more simply or give an extra everyday example to make an idea clear, but never leave content out and never add facts the book does not have.

Return the unit's SECTIONS as printed (numbered headings, or the main headings / the individual stories and poems; at most 10 - merge only very small ones; if there are no headings, one section titled with the unit title). Skip pages meant only for teachers (e.g. "Teacher's Page", notes to the teacher). For each section:
- "title" exactly as printed, "from"/"to" PDF pages (first attached page = 1).
- "learn": {"whatYoullLearn": [3-4 short points], "blocks": [...]} - as many blocks as the section needs to cover all of it (about 2 blocks per printed page, at least 6), using ONLY these block types:
  {"type":"overview","text":"a hook question or 1-2 sentence opener"}
  {"type":"explanation","text":"..."}   (one idea per block, 2-5 sentences)
  {"type":"key_terms","items":[{"term":"...","definition":"..."}]}
  {"type":"vocabulary","items":[{"term":"a word from the text","meaning":"its meaning here"}]}
  {"type":"example","text":"a concrete example from the book"}
  {"type":"worked_example","problem":"a solved example from the book","steps":[{"action":"what to do","why":"why"}],"finalAnswer":"..."}
  {"type":"formula","name":"...","expression":"..."} | {"type":"chemical_equation","equation":"..."}
  {"type":"process","title":"...","steps":["...","..."]}
  {"type":"comparison","title":"...","items":[{"name":"...","description":"..."}]}
  {"type":"table","caption":"...","headers":["...","..."],"rows":[["...","..."]]}
  {"type":"timeline","title":"...","events":[{"date":"...","description":"..."}]}
  {"type":"cause_and_effect","title":"...","items":[{"cause":"...","effect":"..."}]}
  {"type":"case_study","title":"...","text":"a story, case or situation from the book, retold"}
  {"type":"poem_line","sourceText":"one stanza or lines copied exactly from the book","explanation":"what they mean"}
  {"type":"prose_excerpt","sourceText":"a key line copied exactly from the book","explanation":"what it means"}
  {"type":"activity","text":"an activity or 'think about it' box from the book, with how to do it"}
  {"type":"tip","text":"..."} | {"type":"common_mistake","text":"..."}
  {"type":"key_points","items":["...","..."]}   (end every section with key_points)
  Use visual blocks (table, process, comparison, timeline, cause_and_effect) wherever the content has steps, groups, dates, causes or data - at least one per section.
  A POEM: give EVERY stanza as its own poem_line block (exact lines, then meaning), then explain the poem's theme and poetic devices.
- "figures": the book's own pictures on this section's pages that help understanding: [{"page":N,"caption":"one sentence saying what the picture shows and why it matters"}] (empty if none).
- "listen": AT LEAST 3 scenes (4-6 for a long section) that teach the whole section like a friendly teacher, each {"heading":"...","lines":[{"speaker":"Narrator","text":"one or two spoken sentences","page":N}] (3-6 lines), "visual": one diagram that explains the scene, one of:
  {"kind":"flow","title":"...","steps":["...","..."]} | {"kind":"venn","title":"...","left":{"label":"...","items":["..."]},"right":{"label":"...","items":["..."]},"both":["..."]}
  | {"kind":"table","title":"...","headers":["...","..."],"rows":[["...","..."]]} | {"kind":"timeline","title":"...","events":[{"when":"...","what":"..."}]}
  | {"kind":"cause_effect","title":"...","pairs":[{"cause":"...","effect":"..."}]} | {"kind":"compare","title":"...","columns":[{"label":"...","points":["..."]}]}
  | {"kind":"web","title":"...","center":"...","nodes":[{"label":"...","note":"..."}]} (labels at most 12 words). The first scene says which book, unit and section this is. For a POEM, first read the poem aloud stanza by stanza (exact lines), then explain it.
- "quiz": 5 multiple-choice questions on this section: {"question":"...","options":["...","...","...","..."],"correctIndex":0-3,"explanation":"why, citing the book","page":N}. The correct option must be stated in the book. Test understanding of the section's ideas, facts and vocabulary - never trivia about the textbook, its grade, unit numbers or page numbers.
Output ONLY JSON: {"sections":[{"title":"...","from":1,"to":4,"learn":{...},"figures":[...],"listen":[...],"quiz":[...]}]}${richRules()}`;

// A learning unit with no textbook (CBSE Class 1 Arts and PE): its topics and short notes come from the study material
// chunks in data/*-chunks.json (the same ones loaded into Qdrant), and the model writes the Class 1 lesson itself.
let materialChunks;
function studyMaterial(u, only) {
  if (!materialChunks) {
    materialChunks = [];
    for (const f of fs.readdirSync(path.join(ROOT, 'data')).filter((x) => x.endsWith('-chunks.json'))) {
      const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
      materialChunks.push(...(Array.isArray(j) ? j : j.chunks || []));
    }
  }
  const mine = materialChunks.filter((c) => String(c.source || '').toLowerCase().endsWith(`/${String(u.pdf).toLowerCase()}`))
    .sort((a, b) => (a.chunk_index || 0) - (b.chunk_index || 0));
  const topics = only || [...new Set(mine.map((c) => String(c.topic || '').trim()).filter(Boolean))];
  return { topics, text: topics.map((t) => mine.filter((c) => c.topic === t).map((c) => c.text || c.content).join('\n')).join('\n\n') };
}

const noBookPrompt = (u, topics, notes) => {
  const schema = prompt(u, 1);
  const young = u.grade <= 2;
  return `You are Aivorah, a warm and expert Class ${u.grade} teacher. NCERT prescribes no textbook for Class ${u.grade} ${u.subject}; schools teach it as learning units. Write the lessons for Unit ${u.unitNo} "${u.unitTitle}" for a ${u.grade + 5}-${u.grade + 6} year old: ${young
    ? 'very short sentences, everyday words, speak to the child as "you", and turn every idea into something the child can see, do, say, sing or make (safe and simple, with everyday things, with a grown-up where needed). Follow the CBSE / NCF Foundational Stage aims'
    : `${level(u.grade)}, speak to the student as "you", explain every idea fully with everyday examples, and give activities that can also be done without a computer at home. Follow the CBSE / NCF aims`} for ${u.subject}. Say "unit", never "chapter". There is no book: never mention a book, a textbook or page numbers.
Return EXACTLY these sections, in this order, each "title" copied exactly: ${topics.map((t) => JSON.stringify(t)).join(', ')}. Use "from":1, "to":1 and "page":1 everywhere, and "figures":[].
${young ? `The school's short notes for this unit (a guide only: keep what suits a Class ${u.grade} child and skip anything too advanced):`
    : 'The notes for this unit. Teach EVERY fact in them, and do not add names, numbers or facts that are not in them:'}
${notes}

${schema.slice(schema.indexOf('For each section:'))}`;
};

// Gemini occasionally returns cut-off or malformed JSON for a long unit; ask again (up to 3 tries) before failing.
// --provider groq: Groq cannot read a PDF, so it gets the book's own text layer page by page instead. Only for
// books with a usable text layer (the build skips image-only units under this provider).
const PROVIDER = (arg('--provider') || 'gemini').toLowerCase();
const GROQ_MODELS = ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile'];
const groqKeys = () => [...new Set(['GROQ_API_KEY', 'GROQ_API_KEY_1', 'GROQ_API_KEY_2', 'GROQ_API_KEY_3', 'GROQ_API_KEY_4', 'GROQ_API_KEY_5']
  .map((k) => (process.env[k] || '').trim()).filter(Boolean))];
const withBookText = (text, bookText) => {
  const pages = bookText.split('\f').map((t) => t.trim());
  const body = pages.map((t, i) => (t ? `=== Page ${i + 1} ===\n${t}` : '')).filter(Boolean).join('\n\n');
  return `${text.replace('The attached PDF is', 'The book text below (taken from the PDF, page by page) is')}\n\nBOOK TEXT:\n${body}`;
};
async function groq(text) {
  let lastErr = '';
  // Groq may count the reply allowance toward its per-minute limit: after a 413 "Request too large", ask for a shorter reply.
  let maxOut = 32000;
  const keys = groqKeys();
  if (!keys.length) throw new Error('no GROQ_API_KEY');
  // Groq limits are per minute: keep trying for about 10 minutes before giving up.
  for (let round = 0; round < 40; round += 1) {
    let tried = false;
    for (const model of GROQ_MODELS) {
      for (let k = 0; k < keys.length; k += 1) {
        const slot = `${keys[k].slice(-6)}|${model}`;
        if ((restedUntil[slot] || 0) > Date.now()) continue;
        tried = true;
        const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${keys[k]}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, messages: [{ role: 'user', content: text }], response_format: { type: 'json_object' }, temperature: 0.3, max_tokens: maxOut, ...(maxOut < 32000 && /gpt-oss/.test(model) ? { reasoning_effort: 'low' } : {}) }),
          signal: AbortSignal.timeout(420000),
        }).catch((e) => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }));
        const j = await r.json().catch(() => ({}));
        if (r.ok) return { model, key: k, text: j.choices?.[0]?.message?.content || '' };
        const msg = j.error?.message || '';
        lastErr = `key${k} ${model} ${r.status} ${msg.slice(0, 120)}`;
        if (process.env.GROQ_DEBUG) console.error(`[groq] ${r.status} ${msg.replace(/org_\w+/, "org").slice(0, 400)} | prompt chars ${text.length}`);
        if (r.status === 429) restedUntil[slot] = Date.now() + Math.min(groqWait(msg), 3 * 60e3); // a daily limit refills bit by bit: look again soon
        // The reply allowance is what the 8,000 limit leaves after the request (about 3 characters a token, less for Hindi);
        // the model then reasons briefly, so its hidden reasoning does not use up the reply.
        else if (r.status === 413 && maxOut === 32000) { maxOut = Math.max(2500, 7800 - Math.ceil(text.length / (/[\u0900-\u097F]/.test(text) ? 1.2 : 3))); k -= 1; }
        // Still too large: shorten the reply by exactly what Groq says is over; with no room left for a lesson, give up on this request.
        else if (r.status === 413) {
          const over = msg.match(/Limit (\d+), Requested (\d+)/);
          maxOut -= (over ? Number(over[2]) - Number(over[1]) : 1000) + 60;
          if (maxOut < 2200) throw new Error('request too large for Groq');
          k -= 1;
        }
        else if (r.status >= 500 || r.status === 0) await sleep(5000);
        // A model this key has no access to: stop trying it on this key.
        else if (r.status === 404) restedUntil[slot] = Date.now() + 24 * 3600e3;
      }
    }
    // Every key is resting (Groq said when each may try again): wait for the first one instead of using up a round.
    if (!tried) {
      const next = Math.min(...Object.values(restedUntil).filter((t) => t > Date.now()));
      if (Number.isFinite(next) && next - Date.now() < 40 * 60e3) { await sleep(next - Date.now() + 1000); round -= 1; continue; }
    }
    await sleep(20000);
  }
  throw new Error(`Groq unavailable (${lastErr})`);
}

async function parseWithRetry(pdfB64, text, bookText = '') {
  let last;
  for (let i = 0; i < 3; i += 1) {
    const r = PROVIDER === 'groq' ? await groq(bookText ? withBookText(text, bookText) : text) : await gemini(pdfB64, text);
    try { return { ...r, parsed: parseJsonLoose(r.text) }; } catch (e) { last = e; }
  }
  throw last;
}

// Groq refuses a request over its per-minute token limit (8,000 on the free tier), so a long unit's text is sent
// in parts of whole pages, each answered on its own; page numbers are shifted back to the whole unit and a section
// that runs across two parts is joined. Hindi/Urdu script costs far more tokens per character, so its parts are smaller.
// The parts are small because the limit covers the reply too: a long part leaves little room for the lesson.
const complete = (sec) => (sec.learn?.blocks || []).length > 0 && (sec.listen || []).length > 0 && (sec.quiz || []).length > 0;
async function buildInParts(b64, u, pages, text) {
  const indic = /hindi|urdu|sanskrit/i.test(u.subject);
  const partChars = indic ? 3000 : 5000;
  // The running head of every page ("Poorvi—Grade 6", the unit's name, "Reprint 2026-27", the page number) is not content;
  // left in, the model takes it for a section title.
  const head = (l, i) => /^reprint 20\d\d/i.test(l) || /^\d{1,3}$/.test(l) || /^.{2,40}[—–-]\s*(grade|class|कक्षा)\s*\S{1,4}$/i.test(l) || (i > 0 && l.toLowerCase() === String(u.unitTitle).trim().toLowerCase());
  const pageTexts = text.split('\f').slice(0, pages).map((t, i) => t.split('\n').filter((l) => !head(l.trim(), i)).join('\n'));
  if (PROVIDER !== 'groq' || text.length <= partChars || pageTexts.length < 2) return parseWithRetry(b64, prompt(u, pages), text);
  const parts = [];
  let cur = { from: 1, texts: [] };
  pageTexts.forEach((t, i) => {
    if (cur.texts.length && cur.texts.join('').length + t.length > partChars) { parts.push(cur); cur = { from: i + 1, texts: [] }; }
    cur.texts.push(t);
  });
  parts.push(cur);
  const sections = [];
  let last;
  let lesson = '';
  for (const p of parts) {
    const n = p.texts.length;
    const ask = prompt(u, n).replace(`(${n} pages)`, `(pages ${p.from}-${p.from + n - 1} of ${pages}; below they are numbered 1-${n})`);
    // The exercises of a story make no sense without it, so a later part also gets the end of the pages before it.
    const before = pageTexts.slice(0, p.from - 1).join('\n').replace(/\s+/g, ' ').trim().slice(indic ? -1000 : -1500);
    const naming = `\n\nSECTION TITLES: copy a heading printed on these pages (the story's, poem's or topic's own title, or the exercise heading) - never the unit's name "${u.unitTitle}" for a later page, and never a title you made up.${indic ? ' अभ्यास के शीर्षक भी जैसे छपे हैं वैसे ही लिखें।' : ''} Give every section one more field, "lesson": the title of the story, poem or topic it belongs to.${lesson ? ` These pages go on from the lesson "${lesson}"; a section that still belongs to it has "lesson": ${JSON.stringify(lesson)}.` : ''} A number or letter alone ("II", "A") is not a title. Write AT MOST 3 sections for these pages: put small exercises together under the bigger heading they belong to. EVERY section must be complete: learn, listen AND quiz. Before you write an answer to an exercise, check it against the text.`;
    const context = naming + (before ? `\n\nEARLIER IN THIS UNIT (only to understand these pages; do NOT write sections about it):\n${before}` : '');
    // A part that comes back without Learn, Listen or Quiz in some section is asked for again (up to 3 tries); the best is kept.
    const score = (r) => { const all = r.parsed.sections || []; const ok = all.filter(complete).length; return ok * 100 - (all.length - ok) * 60 + all.reduce((n2, x) => n2 + (x.learn?.blocks || []).length, 0); };
    // Each finished part is kept in out/unit-parts, so a build stopped by a daily limit goes on from there.
    const saved = path.join(PARTS, `${u.pdf}.${p.from}-${p.from + n - 1}.json`);
    last = fs.existsSync(saved) ? JSON.parse(fs.readFileSync(saved, 'utf8')) : null;
    for (let i = 0; i < 3 && !(last && i === 0); i += 1) {
      const own = p.texts.map((t) => `${t}\f`).join('');
      // Too large for one request: first without the earlier pages, then with the longest pages shortened.
      const tight = (e) => { if (/too large/.test(e.message)) return null; throw e; };
      let r = await parseWithRetry(b64, ask + context, own).catch(tight);
      if (!r) r = await parseWithRetry(b64, ask + naming, own).catch(tight);
      if (!r) r = await parseWithRetry(b64, ask + naming, p.texts.map((t) => `${t.slice(0, Math.floor((indic ? 2000 : 3500) / n))}\f`).join(''));
      if (!last || score(r) > score(last)) last = r;
      if ((last.parsed.sections || []).length && last.parsed.sections.every(complete)) break;
    }
    fs.writeFileSync(saved, JSON.stringify({ model: last.model, key: last.key, parsed: last.parsed }));
    lesson = String(last.parsed.sections?.at(-1)?.lesson || lesson).trim();
    const shift = (v) => (Number.isFinite(Number(v)) ? Number(v) + p.from - 1 : v);
    for (const sec of last.parsed.sections || []) {
      sections.push({
        ...sec, from: shift(sec.from), to: shift(sec.to),
        figures: (sec.figures || []).map((x) => ({ ...x, page: shift(x.page) })),
        listen: (sec.listen || []).map((sc) => ({ ...sc, lines: (sc.lines || []).map((l) => ({ ...l, page: shift(l.page) })) })),
        quiz: (sec.quiz || []).map((q) => ({ ...q, page: shift(q.page) })),
      });
    }
  }
  const joined = [];
  for (const sec of sections) {
    const prev = joined[joined.length - 1];
    // A section still without Listen or Quiz after every try goes into the one before it, when both are about the same lesson.
    if (prev && !complete(sec) && complete(prev) && prev.lesson && prev.lesson === sec.lesson) sec.title = prev.title;
    // Compared as written: norm() keeps only a-z and digits, so every Hindi title would look the same.
    const same = (x, y) => String(x || '').replace(/\s+/g, ' ').trim().toLowerCase() === String(y || '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (prev && same(prev.title, sec.title)) {
      prev.to = sec.to;
      prev.learn = { whatYoullLearn: prev.learn?.whatYoullLearn || sec.learn?.whatYoullLearn, blocks: [...(prev.learn?.blocks || []), ...(sec.learn?.blocks || [])] };
      prev.listen = [...prev.listen, ...sec.listen]; prev.quiz = [...prev.quiz, ...sec.quiz]; prev.figures = [...prev.figures, ...sec.figures];
    } else joined.push(sec);
  }
  return { model: last.model, key: last.key, parsed: { sections: joined } };
}

async function gemini(pdfB64, text) {
  let lastErr = '';
  for (let round = 0; round < 6; round += 1) {
    KEYS = loadKeys();
    for (const model of MODELS) {
      for (let k = 0; k < KEYS.length; k += 1) {
        const slot = `${KEYS[k].slice(-6)}|${model}`;
        if ((restedUntil[slot] || 0) > Date.now()) continue;
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'x-goog-api-key': KEYS[k], 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [...(pdfB64 ? [{ inline_data: { mime_type: 'application/pdf', data: pdfB64 } }] : []), { text }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.3, maxOutputTokens: 60000 } }),
          signal: AbortSignal.timeout(420000),
        }).catch((e) => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }));
        const j = await r.json().catch(() => ({}));
        if (r.ok) return { model, key: k, text: j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '' };
        const msg = j.error?.message || '';
        lastErr = `key${k} ${model} ${r.status} ${msg.slice(0, 90)}`;
        if (r.status === 429) restedUntil[slot] = Date.now() + (/per.?day|daily|PerDay/i.test(msg) ? 6 * 3600e3 : 65e3);
        else if (r.status >= 500 || r.status === 0) await sleep(5000);
        else if (r.status === 400) throw new Error(lastErr);
      }
    }
    await sleep(20000);
  }
  throw new Error(`Gemini unavailable (${lastErr})`);
}

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const inBook = (s, hay, need = 0.6) => {
  const w = norm(s).split(' ').filter((x) => x.length > 2);
  return !w.length || w.filter((x) => hay.includes(` ${x} `)).length / w.length >= need;
};
const str = (v) => typeof v === 'string' && v.trim().length > 0;
const VISUAL_KINDS = new Set(['flow', 'venn', 'table', 'timeline', 'cause_effect', 'compare', 'web']);
const LEARN_VISUALS = new Set(['process', 'comparison', 'table', 'timeline', 'cause_and_effect', 'image']);

async function addBookPictures(u, pdfPath, sections) {
  const pics = pagePictures(pdfPath);
  let added = 0;
  for (const s of sections) {
    if (!s.learn) continue;
    const used = new Set();
    const images = [];
    for (const f of s.figures || []) {
      if (!pics[f.page] || used.has(f.page)) continue;
      used.add(f.page);
      const url = WRITE && process.env.CLOUDINARY_CLOUD_NAME ? await uploadPicture(u, pdfPath, f.page, pics[f.page].data ? pics[f.page] : pics[f.page].idx).catch(() => null) : null;
      if (WRITE && !url) continue;
      images.push({ type: 'image', url: url || `(book picture p${f.page})`, caption: f.caption, page: f.page });
    }
    if (images.length) { s.learn.blocks.splice(1, 0, ...images); s.hasVisual = true; added += images.length; }
  }
  return added;
}

function check(u, parsed, text, pages, englishText) {
  const hay = ` ${norm(text)} `;
  const notes = [];
  const sections = [];
  for (const s of (parsed.sections || []).slice(0, 40)) {
    if (!str(s.title)) continue;
    if (englishText && !inBook(String(s.title).replace(/^\d+(\.\d+)*\s*/, ''), hay, 0.7) && s.title !== u.unitTitle) { notes.push(`section "${s.title}" not in book`); continue; }
    const v = validateEnrichment({ whatYoullLearn: s.learn?.whatYoullLearn, blocks: s.learn?.blocks });
    const learn = v.valid ? { whatYoullLearn: s.learn.whatYoullLearn, blocks: v.blocks } : null;
    if (!learn) notes.push(`learn invalid in "${s.title}": ${(v.errors || []).slice(0, 2).join('; ')}`);
    const from = Math.max(1, Math.min(pages, Number(s.from) || 1));
    const to = Math.max(from, Math.min(pages, Number(s.to) || pages));
    const listen = (Array.isArray(s.listen) ? s.listen : []).map((sc) => {
      const lines = (sc.lines || []).filter((l) => str(l.text)).map((l) => ({ speaker: 'Narrator', text: l.text.trim(), page: Number.isInteger(l.page) && l.page >= 1 && l.page <= pages ? l.page : from }));
      const visual = sc.visual && VISUAL_KINDS.has(sc.visual.kind) ? sc.visual : undefined;
      return lines.length ? { card: null, heading: str(sc.heading) ? sc.heading : s.title, text: lines.map((l) => l.text).join(' '), lines, ...(visual ? { visual } : {}) } : null;
    }).filter(Boolean);
    const quiz = (Array.isArray(s.quiz) ? s.quiz : []).filter((q) => str(q.question) && Array.isArray(q.options) && q.options.length === 4 && q.options.every(str)
      && Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < 4
      && (!englishText || inBook(q.options[q.correctIndex], hay, 0.5)));
    if (!learn && !listen.length) continue;
    const hasVisual = (learn?.blocks || []).some((b) => LEARN_VISUALS.has(b.type)) || listen.some((sc) => sc.visual);
    if (!hasVisual) notes.push(`no visual in "${s.title}"`);
    const figures = (Array.isArray(s.figures) ? s.figures : []).filter((f) => Number.isInteger(f.page) && f.page >= from && f.page <= to && str(f.caption)).slice(0, 3);
    sections.push({ no: sections.length + 1, title: String(s.title).trim(), lesson: str(s.lesson) ? s.lesson.trim() : '', from, to, learn, listen, quiz, figures, hasVisual });
  }
  // A lesson is opened by its section title, so two sections of one unit may not share it ("Let us discuss" after each story).
  // It gets its story's name then: "Let us discuss: The Raven and the Fox".
  const key = (t) => String(t).replace(/\s+/g, ' ').trim().toLowerCase();
  const count = new Map();
  for (const x of sections) count.set(key(x.title), (count.get(key(x.title)) || 0) + 1);
  const taken = new Set();
  for (const x of sections) {
    const base = count.get(key(x.title)) > 1 && x.lesson && key(x.lesson) !== key(x.title) ? `${x.title}: ${x.lesson}` : x.title;
    let t = base;
    for (let n = 2; taken.has(key(t)); n += 1) t = `${base} (${n})`;
    taken.add(key(t));
    x.title = t;
    delete x.lesson;
  }
  return { sections, notes };
}

async function save(u, result, model, lang) {
  const supabase = require('../services/supabase');
  const rows = result.sections.map((s) => ({
    curriculum: 'CBSE', grade: u.grade, subject: u.subject, book_code: u.code, pdf_file: u.pdf, unit_no: u.unitNo, unit_title: u.unitTitle,
    section_no: s.no, section_title: s.title, page_from: s.from, page_to: s.to, lang, learn: s.learn, listen: s.listen, quiz: s.quiz, model,
    updated_at: new Date().toISOString(),
  }));
  // A rebuilt unit replaces the old one: drop sections it no longer has.
  const del = await supabase.from('unit_content_sections').delete().eq('pdf_file', u.pdf).gt('section_no', rows.length);
  if (del.error) throw new Error(`save failed: ${del.error.message}`);
  const { error } = await supabase.from('unit_content_sections').upsert(rows, { onConflict: 'pdf_file,section_no' });
  if (error) throw new Error(`save failed: ${error.message}`);
}

(async () => {
  let list = units();
  if (SKIP_SAVED) {
    const { data, error } = await require('../services/supabase').from('unit_content_sections').select('pdf_file').in('pdf_file', list.map((u) => u.pdf));
    if (error) throw new Error(`skip-saved lookup failed: ${error.message}`);
    const saved = new Set((data || []).map((r) => r.pdf_file));
    list = list.filter((u) => !saved.has(u.pdf));
  }
  console.log(`units: ${list.length}; keys: ${KEYS.length}; write: ${WRITE}`);
  let n = 0;
  for (const u of list) {
    if (LIMIT && n >= LIMIT) break;
    const done = path.join(OUT, `${u.pdf}.json`);
    if (fs.existsSync(done)) {
      const d = JSON.parse(fs.readFileSync(done, 'utf8'));
      if (WRITE && !d.saved) { try { await save(u, d, d.model, d.lang); d.saved = true; fs.writeFileSync(done, JSON.stringify(d)); } catch (e) { console.log(`${u.pdf}: ${e.message}`); } }
      continue;
    }
    n += 1;
    if (u.noBook) {
      const { topics, text: notes } = studyMaterial(u);
      if (!topics.length) { console.log(`G${u.grade} ${u.subject} ${u.pdf}: skipped (no study material)`); continue; }
      try {
        const t0 = Date.now();
        // Section titles are the topic names the Learning Path lists, so a tapped topic opens its own lesson.
        const want = new Map(topics.map((t) => [norm(t), t]));
        let model; let key; let result; let ok = false;
        // The model now and then leaves out Listen or Quiz for a topic; ask again (up to 3 tries) for a complete unit.
        for (let attempt = 0; attempt < 3 && !ok; attempt += 1) {
          // Older classes have longer notes: one topic at a time, so that each lesson has room to be complete.
          const parts = u.grade <= 2 ? [topics] : topics.filter((t) => !result?.sections.some((x) => x.title === t && x.learn && x.listen.length && x.quiz.length)).map((t) => [t]);
          const parsed = { sections: [...(result?.sections || []).filter((x) => u.grade > 2 && x.learn && x.listen.length && x.quiz.length)] };
          for (const part of parts) {
            const r = await parseWithRetry('', noBookPrompt(u, part, part === topics ? notes : studyMaterial(u, part).text));
            ({ model, key } = r);
            parsed.sections.push(...(r.parsed.sections || []));
          }
          parsed.sections = (parsed.sections || []).filter((x) => want.has(norm(x.title))).map((x) => ({ ...x, title: want.get(norm(x.title)) }));
          result = check(u, parsed, notes, 1, false);
          for (const sec of result.sections) sec.no = topics.indexOf(sec.title) + 1;
          result.sections.sort((a, b) => a.no - b.no);
          ok = result.sections.length === topics.length && result.sections.every((x) => x.learn && x.listen.length && x.quiz.length);
        }
        const missing = topics.filter((t) => !result.sections.some((x) => x.title === t));
        if (missing.length) result.notes.unshift(`missing: ${missing.join(', ')}`);
        const rec = { ...u, lang: 'en', model, sections: result.sections, notes: result.notes, saved: false };
        if (!ok) result.notes.unshift('NOT SAVED: a topic is missing Learn, Listen or Quiz');
        if (ok && WRITE) { try { await save(u, result, model, 'en'); rec.saved = true; } catch (e) { result.notes.push(e.message); } }
        if (ok) fs.writeFileSync(done, JSON.stringify(rec));
        console.log(`G${u.grade} ${u.subject} U${u.unitNo} ${u.unitTitle.slice(0, 30)} [${model} k${key} ${Math.round((Date.now() - t0) / 1000)}s]: ${result.sections.length} of ${topics.length} topics, ${result.sections.reduce((a, x) => a + (x.learn?.blocks.length || 0), 0)} learn blocks, ${result.sections.reduce((a, x) => a + x.listen.length, 0)} scenes, ${result.sections.reduce((a, x) => a + x.quiz.length, 0)} quiz${rec.saved ? ', saved' : ''}${result.notes.length ? ` | ${result.notes.slice(0, 2).join('; ')}` : ''}`);
      } catch (e) {
        console.log(`G${u.grade} ${u.subject} ${u.pdf}: FAILED ${String(e.message).slice(0, 160)}`);
      }
      continue;
    }
    const p = await pdfFor(u);
    if (!p) { console.log(`G${u.grade} ${u.subject} ${u.pdf}: PDF missing`); continue; }
    let text = spawnSync('pdftotext', ['-enc', 'UTF-8', p, '-'], { encoding: 'utf8', maxBuffer: 1 << 27 }).stdout || '';
    // NCERT's Hindi PDFs hide garbled text (vowel signs moved: "सलु तान" for "सुलतान"). When the pages were read from
    // their pictures into out/ocr/<pdf>.txt, that clean text is used.
    const clean = path.join(ROOT, 'out', 'ocr', `${u.pdf}.txt`);
    if (/hindi/i.test(u.subject) && fs.existsSync(clean)) text = fs.readFileSync(clean, 'utf8');
    // A scanned book (e.g. Class 3 Khel Yoga) has no text layer: Groq's image model reads it page by page first.
    if (PROVIDER === 'groq' && text.replace(/\s+/g, '').length < 300) {
      try {
        const read = await require('./lib/pageOcr.cjs').ocrPdf(p, groqKeys(), (m) => process.stdout.write(`\r${u.pdf}${m}   `));
        if (read) { text = read; process.stdout.write('\n'); }
      } catch (e) { console.log(`G${u.grade} ${u.subject} ${u.pdf}: page reading failed ${String(e.message).slice(0, 120)}`); }
    }
    // pdfinfo may be missing (e.g. Git for Windows ships only pdftotext); pdftotext ends every page with a form feed.
    const pages = Number(((spawnSync('pdfinfo', [p], { encoding: 'utf8' }).stdout || '').match(/Pages:\s+(\d+)/) || [])[1]) || Math.max(1, text.split('\f').length - 1);
    const words = text.toLowerCase().split(/\s+/);
    const englishText = !/hindi|urdu|sanskrit/i.test(u.subject) && (text.match(/\b(the|and|of|is|to|in)\b/gi) || []).length / Math.max(1, words.length) > 0.02;
    const lang = /hindi|sanskrit/i.test(u.subject) ? 'hi' : /urdu/i.test(u.subject) ? 'ur' : 'en';
    try {
      const b64 = fs.readFileSync(p).toString('base64');
      if (b64.length > 19e6) { console.log(`G${u.grade} ${u.subject} ${u.pdf}: skipped (PDF too large for one call)`); continue; }
      const t0 = Date.now();
      if (PROVIDER === 'groq' && text.replace(/\s+/g, '').length < 300) { console.log(`G${u.grade} ${u.subject} ${u.pdf}: skipped (no text layer for Groq)`); continue; }
      // A unit whose sections come back without Listen or Quiz is asked for again (up to 3 tries in all).
      let model; let key; let result;
      // Groq's parts are already asked for again one by one in buildInParts.
      for (let attempt = 0; attempt < (PROVIDER === 'groq' ? 1 : 3); attempt += 1) {
        const r = await buildInParts(b64, u, pages, text);
        ({ model, key } = r);
        result = check(u, r.parsed, text, pages, englishText);
        if (result.sections.length && result.sections.every((x) => x.listen.length && x.quiz.length)) break;
      }
      const pictures = await addBookPictures(u, p, result.sections);
      const rec = { ...u, lang, model, sections: result.sections, notes: result.notes, saved: false };
      const visualOk = result.sections.some((s) => s.hasVisual);
      if (!visualOk) result.notes.unshift('NOT SAVED: no visuals in any section');
      if (result.sections.length && visualOk && WRITE) { try { await save(u, result, model, lang); rec.saved = true; } catch (e) { result.notes.push(e.message); } }
      if (result.sections.length) fs.writeFileSync(done, JSON.stringify(rec));
      const q = result.sections.reduce((a, s) => a + s.quiz.length, 0);
      const sc = result.sections.reduce((a, s) => a + s.listen.length, 0);
      console.log(`G${u.grade} ${u.subject} U${u.unitNo} ${u.unitTitle.slice(0, 30)} [${model} k${key} ${Math.round((Date.now() - t0) / 1000)}s]: ${result.sections.length} sections, ${result.sections.reduce((a, s) => a + (s.learn?.blocks.length || 0), 0)} learn blocks, ${pictures} pictures, ${sc} scenes, ${q} quiz${rec.saved ? ', saved' : ''}${result.notes.length ? ` | ${result.notes.slice(0, 2).join('; ')}` : ''}`);
    } catch (e) {
      console.log(`G${u.grade} ${u.subject} ${u.pdf}: FAILED ${String(e.message).slice(0, 160)}`);
      if (/unavailable/.test(e.message)) await sleep(60000);
    }
  }
  console.log(`DONE: ${fs.readdirSync(OUT).length} of ${list.length} units have content`);
})();
