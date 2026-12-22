// The book's own pictures: finds them in an NCERT PDF, turns them into ordinary PNGs and uploads them.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

// A print-colour (CMYK) picture in a PDF holds plain ink amounts, unless its /Decode array says they are reversed.
// ImageMagick reads a JPEG with an Adobe marker the other way round, so a plain one comes out as a black negative
// unless it is turned back.
function storedAsInk(dict, colorSpace) {
  return /cmyk/i.test(colorSpace) && !/\/Decode\s*\[\s*1(\.0*)?\s+0/.test(dict);
}

// ImageMagick takes a JPEG 2000 picture's four inks for red, green, blue and a spare channel, which loses the black
// (hair came out white), so its channels are put back together as cyan, magenta, yellow and black.
function convertArgs(pic, raw, png) {
  const inks = pic.cmyk && pic.ext === 'jp2';
  const turn = inks ? !pic.negate : pic.negate;
  return [raw, ...(inks ? ['-separate', '+channel'] : []), ...(turn ? ['-negate'] : []),
    ...(inks ? ['-set', 'colorspace', 'CMYK', '-combine', '-set', 'colorspace', 'CMYK'] : []),
    '-colorspace', 'sRGB', '-resize', '1400x1400>', png];
}

// Each page's pictures read straight from the PDF, for a computer without poppler's pdfimages: JPEG and JPEG 2000
// pictures (newer NCERT books use JPEG 2000 in print colours), with the bytes kept so ImageMagick can convert them.
function pdfImageRows(pdfPath) {
  const { objects } = require('./pageOcr.cjs');
  const objs = objects(fs.readFileSync(pdfPath));
  const refs = (t) => [...String(t).matchAll(/(\d+)\s+0\s+R/g)].map((x) => Number(x[1]));
  const root = [...objs.values()].find((o) => /\/Type\s*\/Catalog/.test(o.dict));
  const pages = [];
  const walk = (n, seen = new Set()) => {
    const o = objs.get(n);
    if (!o || seen.has(n)) return;
    seen.add(n);
    if (/\/Type\s*\/Pages/.test(o.dict)) for (const k of refs((o.dict.match(/\/Kids\s*\[([^\]]*)\]/) || [])[1])) walk(k, seen);
    else if (/\/Type\s*\/Page\b/.test(o.dict)) pages.push(o);
  };
  if (root) walk(Number((root.dict.match(/\/Pages\s+(\d+)\s+0\s+R/) || [])[1]));
  const rows = [];
  pages.forEach((p, i) => {
    const seen = new Set();
    const scan = (text, depth = 0) => {
      for (const r of refs(text)) {
        if (seen.has(r)) continue;
        seen.add(r);
        const o = objs.get(r);
        if (!o) continue;
        if (/\/Subtype\s*\/Image/.test(o.dict)) {
          const filter = (o.dict.match(/\/Filter\s*\[?\s*\/(\w+)/) || [])[1];
          if (filter !== 'DCTDecode' && filter !== 'JPXDecode') continue;
          const cs = (o.dict.match(/\/ColorSpace\s*\/?(\w+)/) || [])[1] || '';
          rows.push({ page: i + 1, w: Number((o.dict.match(/\/Width\s+(\d+)/) || [])[1]), h: Number((o.dict.match(/\/Height\s+(\d+)/) || [])[1]), color: /gray/i.test(cs) ? 'gray' : 'rgb', data: o.data, ext: filter === 'JPXDecode' ? 'jp2' : 'jpg', cmyk: /cmyk/i.test(cs), negate: storedAsInk(o.dict, cs) });
        } else if (depth < 3 && !o.data && !/\/Type\s*\/Page/.test(o.dict)) scan(o.dict, depth + 1);
      }
    };
    scan((p.dict.match(/\/Resources\s*(<<[\s\S]*>>|\d+\s+0\s+R)/) || [])[1] || '');
  });
  return rows;
}
const HAS_PDFIMAGES = !spawnSync('pdfimages', ['-v']).error;

// The book's own pictures: a figure the model named is used only if that page really has a sizeable colour image.
function pagePictures(pdfPath) {
  if (!HAS_PDFIMAGES) {
    const rows = pdfImageRows(pdfPath);
    const sizes = {};
    for (const r of rows) sizes[`${r.w}x${r.h}`] = (sizes[`${r.w}x${r.h}`] || 0) + 1;
    const pageCount = new Set(rows.map((r) => r.page)).size || 1;
    const best = {};
    for (const r of rows) {
      if (sizes[`${r.w}x${r.h}`] > Math.max(2, pageCount * 0.4)) continue;
      if (r.color === 'gray' || r.w < 400 || r.h < 250) continue;
      if (!best[r.page] || r.w * r.h > best[r.page].area) best[r.page] = { area: r.w * r.h, data: r.data, ext: r.ext, cmyk: r.cmyk, negate: r.negate };
    }
    return best;
  }
  const list = spawnSync('pdfimages', ['-list', pdfPath], { encoding: 'utf8', maxBuffer: 1 << 26 }).stdout || '';
  const rows = [];
  const firstIdx = {};
  for (const ln of list.split('\n').slice(2)) {
    const c = ln.trim().split(/\s+/);
    if (c.length < 10) continue;
    const page = Number(c[0]);
    const idx = Number(c[1]);
    firstIdx[page] ??= idx;
    if (c[2] === 'image') rows.push({ page, local: idx - firstIdx[page], w: Number(c[3]), h: Number(c[4]), color: c[5] });
  }
  // A size repeated on many pages is a whole-page scan, not a picture.
  const sizes = {};
  for (const r of rows) sizes[`${r.w}x${r.h}`] = (sizes[`${r.w}x${r.h}`] || 0) + 1;
  const pageCount = new Set(rows.map((r) => r.page)).size || 1;
  const best = {};
  for (const r of rows) {
    if (sizes[`${r.w}x${r.h}`] > Math.max(2, pageCount * 0.4)) continue;
    if (!/rgb|cmyk|icc/.test(r.color) || r.w < 400 || r.h < 250) continue;
    if (!best[r.page] || r.w * r.h > best[r.page].area) best[r.page] = { idx: r.local, area: r.w * r.h };
  }
  return best;
}

async function uploadPicture(u, pdfPath, page, idx) {
  const cloudinary = require('cloudinary').v2;
  cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'unitpic-'));
  let png = path.join(tmp, `p-${String(idx && idx.data ? 0 : idx).padStart(3, '0')}.png`);
  if (idx && idx.data) {
    // A picture read from the PDF itself: ImageMagick turns it (print colours included) into an ordinary PNG.
    const raw = path.join(tmp, `p.${idx.ext}`);
    fs.writeFileSync(raw, idx.data);
    spawnSync('magick', convertArgs(idx, raw, png));
  } else spawnSync('pdfimages', ['-png', '-f', String(page), '-l', String(page), pdfPath, path.join(tmp, 'p')]);
  if (!fs.existsSync(png)) return null;
  const up = await cloudinary.uploader.upload(png, { public_id: `aivorah/book-images/${u.pdf.replace('.pdf', '')}-p${page}`, overwrite: true, invalidate: true, timeout: 180000 });
  return up.secure_url.replace('/upload/', '/upload/f_auto,q_auto,w_1000/');
}

module.exports = { storedAsInk, convertArgs, pdfImageRows, pagePictures, uploadPicture };
