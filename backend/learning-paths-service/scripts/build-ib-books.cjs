#!/usr/bin/env node
/**
 * Makes the Aivorah IB textbooks for Class 3 and Class 5: one PDF per chapter, with a picture for every topic, from the
 * same lessons the app shows (data/ib-pyp, data/chapter-practice). Run it after build-ib-pyp.cjs when a lesson changes.
 *   ../../frontend/public/books/ib-pyp/<chapter key>        the chapters
 *   ../../frontend/public/books/ib-pyp/pictures/<name>.png  the topic pictures, also shown in Learn and Listen
 *   data/ib-pyp/book-pages.json                             where each part of a lesson is printed (services/ibPyp.js)
 * Needs playwright, pdftotext, and two unpacked npm packages: @iconify-json/fluent-emoji-flat (MIT) and @fontsource/nunito (OFL).
 * Usage: PLAYWRIGHT=<path> ICONS=<package dir> FONT=<package dir> node scripts/build-ib-books.cjs [chapter key prefix]
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { D, C, text, arrow } = require('./ib-book-diagrams.cjs');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(ROOT, '..', '..', 'frontend', 'public', 'books', 'ib-pyp');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const icons = JSON.parse(fs.readFileSync(path.join(process.env.ICONS, 'icons.json'), 'utf8'));
const FONT = [400, 700, 800].map((w) => `@font-face{font-family:Nunito;font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(process.env.FONT, 'files', `nunito-latin-${w}-normal.woff2`)).toString('base64')})}`).join('');
const only = process.argv[2] || '';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const LOOK = {
  'Units of Inquiry': ['#0f766e', '#e3f5f3'],
  English: ['#c2410c', '#fff1e8'], Mathematics: ['#1d5fbf', '#eaf2fd'], Science: ['#20804a', '#e9f6ee'], 'Social Studies': ['#8a5a00', '#fdf4df'],
  Arts: ['#a3257a', '#fcebf6'], 'Physical Education': ['#b3261e', '#fdecea'], ICT: ['#5a3fb0', '#f0ecfb'],
};

let uid = 0;
function icon(name, x, y, size) {
  const id = icons.icons[name] ? name : icons.aliases?.[name]?.parent;
  if (!icons.icons[id]) throw new Error(`No picture named "${name}"`);
  uid += 1;
  const body = icons.icons[id].body.replace(/id="([^"]+)"/g, `id="$1-${uid}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-${uid})`).replace(/href="#([^"]+)"/g, `href="#$1-${uid}"`);
  const v = icons.icons[id].width || icons.width || 32;
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 ${v} ${v}">${body}</svg>`;
}

function picture(spec) {
  if (spec[0].startsWith('#')) {
    const [name, ...rest] = spec[0].slice(1).split(' ');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 300" font-family="Nunito">${D[name](rest.join(' '))}</svg>`;
  }
  const w = 900 / spec.length; const size = Math.min(150, w - 50);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 260" font-family="Nunito">${spec.map((p, i) => {
    const [names, label] = p.replace(/^>/, '').split(/:\s*(.*)/s); const cx = w * i + w / 2; const group = names.split('+'); const each = group.length > 1 ? size * 0.72 : size; const gap = each * 0.62;
    const words = label.split(' '); const lines = [];
    for (const word of words) { const l = lines[lines.length - 1]; if (l && (`${l} ${word}`).length * 13 <= w - 14) lines[lines.length - 1] = `${l} ${word}`; else lines.push(word); }
    return group.map((n, k) => icon(n, cx - each / 2 + (k - (group.length - 1) / 2) * gap, 20 + (size - each), each)).join('')
      + lines.map((l, k) => text(cx, 206 + k * 30, l, { s: 26 })).join('') + (p[0] === '>' && i < spec.length - 1 ? arrow(w * (i + 1) - 22, 95, w * (i + 1) + 22, 95, C.red) : '');
  }).join('')}</svg>`;
}

const pictures = new Map(fs.readFileSync(path.join(ROOT, 'content', 'ib-pyp', 'pictures.txt'), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
  const [head, caption, ...spec] = l.split(' | ');
  return [head, { caption, spec, name: `class-${head}`.toLowerCase().replace(/[^a-z0-9]+/g, '-') }];
}));

const ul = (a) => `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
const HEADS = { example: 'Example', activity: 'Try it yourself', common_mistake: 'Watch out!', tip: 'Tip', key_points: 'Remember', vocabulary: 'New words' };
function block(b) {
  let head = b.title || HEADS[b.type] || ''; let body;
  if (b.type === 'worked_example') { head = `Solved example: ${b.problem}`; body = `<ol>${b.steps.map((s) => `<li>${esc(s.explanation)}${s.calculation ? `<div class="calc">${esc(s.calculation)}</div>` : ''}</li>`).join('')}</ol><p class="ans">Answer: ${esc(b.finalAnswer)}</p>`; } else if (b.type === 'process') body = `<ol>${b.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`;
  else if (b.type === 'comparison' || b.type === 'vocabulary') body = `<table>${b.items.map((x) => `<tr><th>${esc(x.name || x.term)}</th><td>${esc(x.description || x.meaning)}</td></tr>`).join('')}</table>`;
  else body = b.items ? ul(b.items) : `<p>${esc(b.text)}</p>`;
  return `<section class="${b.type}">${head ? `<h3>${esc(head)}</h3>` : ''}${body}</section>`;
}

// What to look for on the pages: the first words of a block, letters and digits only.
const squash = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const firstWords = (b) => squash(b.type === 'worked_example' ? `Solved example: ${b.problem}` : b.title || (b.type === 'vocabulary' ? b.items[0].term + b.items[0].meaning : b.items ? b.items[0] : b.text)).slice(0, 28);

function html(grade, subject, ch, practice) {
  const [dark, pale] = LOOK[subject]; const code = `${grade} ${ch.key.slice(4, 8)}`;
  const topics = ch.topics.map((t, i) => {
    const p = pictures.get(`${code} ${t.topic}`);
    const [first, ...rest] = t.blocks;
    return `<article><h2><b>${ch.chapterNo}.${i + 1}</b> ${esc(t.topic)}</h2>${block(first)}<figure>${picture(p.spec)}<figcaption>${esc(p.caption)}</figcaption></figure>${rest.map(block).join('')}</article>`;
  }).join('');
  const questions = practice.sections.map((s) => `<div class="set"><h3>${esc(s.heading)}</h3><ol>${s.questions.map((q) => `<li>${esc(q.text)}<div class="write"></div></li>`).join('')}</ol></div>`).join('');
  const cover = pictures.get(`${code} ${ch.topics[0].topic}`);
  return `<!doctype html><meta charset="utf-8"><style>${FONT}
@page{size:190mm 250mm;margin:15mm 15mm 17mm}@page:first{margin:0}
*{box-sizing:border-box}body{margin:0;font:400 12.5pt/1.5 Nunito;color:#26223a}
.cover{height:250mm;background:${dark};color:#fff;padding:24mm 18mm;break-after:page;display:flex;flex-direction:column}
.cover small{font-size:14pt;font-weight:700}.cover h1{font-size:38pt;line-height:1.08;margin:8mm 0 4mm;font-weight:800}
.cover .pic{background:#fff;border-radius:6mm;padding:8mm;margin:6mm 0}.cover .pic svg{width:100%;display:block}
.cover ol{font-size:14pt;font-weight:700;padding-left:8mm;margin:4mm 0;line-height:1.6}.cover footer{margin-top:auto;font-size:11pt}
article{break-before:page}article:first-of-type{break-before:auto}h2{font-size:23pt;line-height:1.15;color:${dark};margin:0 0 4mm;font-weight:800}
h3{font-size:13.5pt;margin:0 0 1.5mm;color:${dark};font-weight:800}p{margin:0}
section{margin:0 0 4.5mm;break-inside:avoid}.overview p{font-size:14pt;font-weight:700}
figure{margin:0 0 5mm;background:${pale};border-radius:5mm;padding:5mm 6mm 3mm;break-inside:avoid;text-align:center}figure svg{width:100%;display:block}figcaption{font-weight:700;font-size:12pt}
.example,.activity,.common_mistake,.tip,.key_points,.worked_example{padding:4mm 5mm;border-radius:4mm;background:${pale}}
.activity{background:#fff7d6}.common_mistake{background:#fdecea}.key_points{background:${dark};color:#fff}.key_points h3{color:#fff}
ul,ol{margin:0;padding-left:6.5mm}li{margin:.6mm 0}.calc{font-weight:800;color:${dark}}.ans{font-weight:800;margin-top:1.5mm}
table{border-collapse:collapse;width:99%}th,td{text-align:left;vertical-align:top;border:1px solid #cfcadd;padding:1.8mm 3mm}th{width:32%;background:${pale}}
.practice{break-before:page}.set{margin-bottom:5mm}.set li{break-inside:avoid;margin-bottom:3mm}.write{border-bottom:1px dotted #8a86a0;height:9mm}
</style><div class="cover"><small>Aivorah IB ${esc(subject)} · Class ${grade}</small><h1>${ch.chapterNo}. ${esc(ch.title)}</h1><div class="pic">${picture(cover.spec)}</div><small>In this chapter</small><ol>${ch.topics.map((t) => `<li>${esc(t.topic)}</li>`).join('')}</ol><footer>Written by Aivorah for the IB PYP. Not an official IB book.</footer></div>
${topics}<div class="practice"><h2>Practice questions</h2>${questions}</div>`;
}

(async () => {
  fs.mkdirSync(path.join(OUT, 'pictures'), { recursive: true });
  const pagesFile = path.join(ROOT, 'data', 'ib-pyp', 'book-pages.json');
  const found = only && fs.existsSync(pagesFile) ? JSON.parse(fs.readFileSync(pagesFile, 'utf8')) : {};
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 400 } });
  if (!only) {
    // The room below the drawing is for the app's "Tap to zoom" label.
    for (const p of pictures.values()) {
      await page.setContent(`<style>${FONT}body{margin:0;background:#fff}div{width:900px;padding-bottom:50px}svg{display:block}</style><div>${picture(p.spec)}</div>`);
      await page.evaluate(() => document.fonts.ready);
      await page.locator('body > div').screenshot({ path: path.join(OUT, 'pictures', `${p.name}.png`) });
    }
  }
  for (const grade of [3, 5]) {
    const course = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'ib-pyp', `class${grade}.json`), 'utf8'));
    const practice = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'chapter-practice', `ib-pyp-class${grade}.json`), 'utf8'));
    for (const [subject, chapters] of Object.entries(course)) {
      for (const ch of chapters.filter((c) => c.key.startsWith(only))) {
        await page.setContent(html(grade, subject, ch, practice[ch.key]));
        await page.evaluate(() => document.fonts.ready);
        const file = path.join(OUT, ch.key);
        await page.pdf({ path: file, preferCSSPageSize: true, printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: `<div style="width:100%;font:9px sans-serif;color:#555;padding:0 15mm;display:flex;justify-content:space-between"><span>Aivorah IB ${subject}, Class ${grade}</span><span class="pageNumber"></span></div>` });
        const pages = execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' }).split('\f').map(squash);
        const at = (words, from) => { const i = pages.findIndex((p, n) => n >= from && p.includes(words)); if (i < 0) throw new Error(`${ch.key}: "${words}" is not on a page after ${from}`); return i; };
        let last = 1;
        const topics = {};
        ch.topics.forEach((t, i) => {
          const start = at(squash(`${ch.chapterNo}.${i + 1} ${t.topic}`), last);
          last = start;
          topics[t.topic] = { page: start + 1, blocks: t.blocks.map((b) => { last = at(firstWords(b), last); return last + 1; }), picture: pictures.get(`${grade} ${ch.key.slice(4, 8)} ${t.topic}`).name, caption: pictures.get(`${grade} ${ch.key.slice(4, 8)} ${t.topic}`).caption };
        });
        last = at('practicequestions', last);
        found[ch.key] = { topics, practice: practice[ch.key].sections.map((s) => { last = at(squash(s.questions[0].text).slice(0, 28), last); return last + 1; }) };
      }
    }
  }
  await browser.close();
  fs.writeFileSync(pagesFile, `${JSON.stringify(found, null, 1)}\n`);
  console.log(`${Object.keys(found).length} chapters`);
})().catch((e) => { console.error(e); process.exit(1); });
