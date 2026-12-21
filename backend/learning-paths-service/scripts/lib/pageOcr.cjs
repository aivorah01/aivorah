// Reads an image-only NCERT PDF (e.g. Class 1 Maths, where every page is one scanned picture) into text,
// page by page, with a Groq model that can see images. The text is cached in out/ocr/<pdf>.txt with a form feed
// after every page, the same shape pdftotext gives, so the builders can use it in place of a missing text layer.
// Only PDFs whose pages are single JPEG images can be read this way; anything else returns null.
const fs = require('fs');
const path = require('path');

const OCR_MODEL = 'qwen/qwen3.8-27b';
const OCR_DIR = path.join(__dirname, '..', '..', 'out', 'ocr');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Every object of the PDF, by number: its dictionary text and, for a stream, its raw bytes.
// How long Groq asks us to wait after a 429 ("Please try again in 3m13.1s"), plus 2 s; a minute if it does not say.
// Its daily token limit refills gradually, so waiting exactly this long (not hours) keeps a long build moving.
function groqWait(message) {
  const m = String(message || '').match(/try again in (?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/i);
  const ms = m ? ((Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0)) * 1000 : 0;
  return (ms || 60e3) + 2000;
}

function objects(buf) {
  const s = buf.toString('latin1');
  const out = new Map();
  const re = /(\d+)\s+0\s+obj\b/g;
  let m;
  while ((m = re.exec(s))) {
    const start = m.index + m[0].length;
    const end = s.indexOf('endobj', start);
    if (end < 0) break;
    const body = s.slice(start, end);
    const at = body.indexOf('stream');
    const dict = at > -1 ? body.slice(0, at) : body;
    let data = null;
    if (at > -1) {
      let from = start + at + 6;
      if (s[from] === '\r') from += 1;
      if (s[from] === '\n') from += 1;
      const len = Number((dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/) || [])[1]);
      const stop = Number.isFinite(len) && len > 0 ? from + len : s.lastIndexOf('endstream', end);
      data = buf.subarray(from, stop);
    }
    out.set(Number(m[1]), { dict, data });
    re.lastIndex = end;
  }
  return out;
}

const refs = (text) => [...String(text).matchAll(/(\d+)\s+0\s+R/g)].map((x) => Number(x[1]));

// The JPEG of each page, in reading order (the page tree's order), or null when a page is not one JPEG.
function pageImages(buf) {
  const objs = objects(buf);
  const root = [...objs.values()].find((o) => /\/Type\s*\/Catalog/.test(o.dict));
  const pagesRef = root && Number((root.dict.match(/\/Pages\s+(\d+)\s+0\s+R/) || [])[1]);
  const pages = [];
  const walk = (n, seen = new Set()) => {
    const o = objs.get(n);
    if (!o || seen.has(n)) return;
    seen.add(n);
    if (/\/Type\s*\/Pages/.test(o.dict)) {
      for (const k of refs((o.dict.match(/\/Kids\s*\[([^\]]*)\]/) || [])[1])) walk(k, seen);
    } else if (/\/Type\s*\/Page\b/.test(o.dict)) pages.push(o);
  };
  if (pagesRef) walk(pagesRef);
  if (!pages.length) return null;
  const imageIn = (text, depth = 0) => {
    for (const r of refs(text)) {
      const o = objs.get(r);
      if (!o) continue;
      if (/\/Subtype\s*\/Image/.test(o.dict)) return /DCTDecode/.test(o.dict) ? o.data : null;
      if (depth < 3 && !o.data && !/\/Type\s*\/Page/.test(o.dict)) { const hit = imageIn(o.dict, depth + 1); if (hit) return hit; }
    }
    return null;
  };
  const imgs = pages.map((p) => imageIn((p.dict.match(/\/Resources\s*(<<[\s\S]*>>|\d+\s+0\s+R)/) || [])[1] || ''));
  return imgs.every(Boolean) ? imgs : null;
}

const PROMPT = 'This is one page of an NCERT primary-school textbook. Write out ALL the printed text on the page, in reading order, '
  + 'exactly as printed (keep numbers, signs and question numbers). Where a picture matters for a question or activity, '
  + 'describe it briefly in square brackets, e.g. [5 red apples and 3 green apples]. Output only the page text.';

// A large scan can exceed the model's per-request limit: shrink it (ImageMagick, when installed) before sending.
// size 0 = as is (unless over 300 KB); a page Groq calls "too large" is sent again at 900 and then 700 pixels.
const SIZES = [1100, 900, 700];
function smaller(jpeg, level = 0) {
  if (!level && jpeg.length < 300e3) return jpeg;
  const px = SIZES[Math.min(level, SIZES.length - 1)];
  const r = require('child_process').spawnSync('magick', ['jpeg:-', '-resize', `${px}x${px}>`, '-quality', '70', 'jpeg:-'], { input: jpeg, maxBuffer: 1 << 26 });
  return r.status === 0 && r.stdout && r.stdout.length > 1000 && r.stdout.length < jpeg.length ? r.stdout : jpeg;
}

async function readPage(original, keys, restedUntil) {
  let level = 0;
  let jpeg = smaller(original);
  let lastErr = '';
  for (let round = 0; round < 6; round += 1) {
    for (let k = 0; k < keys.length; k += 1) {
      if ((restedUntil[k] || 0) > Date.now()) continue;
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${keys[k]}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: OCR_MODEL, temperature: 0, max_tokens: level ? 2000 : 4000,
          messages: [{ role: 'user', content: [{ type: 'text', text: PROMPT }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${jpeg.toString('base64')}` } }] }],
        }),
        signal: AbortSignal.timeout(180000),
      }).catch((e) => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }));
      const j = await r.json().catch(() => ({}));
      // Reasoning models may wrap their thinking in <think>…</think>; only the page text is kept.
      if (r.ok) return String(j.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/\f/g, ' ').trim();
      lastErr = `${r.status} ${(j.error?.message || '').slice(0, 120)}`;
      // "Request too large": this page will not fit at this size on any key, so shrink it and ask again.
      if (/too large/i.test(lastErr) && level < SIZES.length) { level += 1; jpeg = smaller(original, level); k -= 1; continue; }
      if (r.status === 429) restedUntil[k] = Date.now() + groqWait(lastErr);
      else if (r.status >= 500 || r.status === 0) await sleep(5000);
      else if (r.status === 400 || r.status === 413) throw new Error(`page OCR refused: ${lastErr}`);
    }
    await sleep(20000);
  }
  throw new Error(`page OCR unavailable (${lastErr})`);
}

// Text of an image-only PDF, one form feed after each page; cached. null when the pages are not plain JPEGs.
async function ocrPdf(pdfPath, keys, log = () => {}) {
  fs.mkdirSync(OCR_DIR, { recursive: true });
  const cache = path.join(OCR_DIR, `${path.basename(pdfPath)}.txt`);
  if (fs.existsSync(cache)) return fs.readFileSync(cache, 'utf8');
  const imgs = pageImages(fs.readFileSync(pdfPath));
  if (!imgs) return null;
  const restedUntil = {};
  const pages = [];
  for (const [i, img] of imgs.entries()) {
    pages.push(await readPage(img, keys, restedUntil));
    log(`  read page ${i + 1}/${imgs.length}`);
  }
  const text = pages.map((p) => `${p}\f`).join('');
  fs.writeFileSync(cache, text);
  return text;
}

module.exports = { pageImages, ocrPdf, OCR_MODEL, objects };
