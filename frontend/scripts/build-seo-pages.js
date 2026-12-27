// Writes the public CBSE class pages (public/cbse), sitemap.xml and robots.txt from the book and chapter
// lists the app itself uses. Run `node scripts/build-seo-pages.js` after those lists change, and commit the result.
const fs = require('fs');
const path = require('path');

const SITE = 'https://aivorah.ai';
const PUBLIC = path.join(__dirname, '..', 'public');
const DATA = path.join(__dirname, '..', '..', 'backend', 'learning-paths-service', 'data');
// Classes 1 and 2 are left out: several of their English and Hindi chapter names are not clean in the lists yet.
const CLASSES = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
// Hindi edition of a book that is already listed in English.
const SKIP_BOOKS = new Set(['lehh1']);
// Names in the lists that are not real chapter names.
const NOT_A_TITLE = /^(Chapter \d+|Basic|Basic Advanced|Assessment|लेखकों के बारे में)$/;
const MAIN_SUBJECTS = ['Mathematics', 'Science', 'Physics', 'Chemistry', 'Biology', 'Social Science', 'The World Around Us', 'English', 'Hindi', 'Sanskrit',
  'Accountancy', 'Business Studies', 'Economics', 'History', 'Geography', 'Political Science'];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const lang = (s) => (/[\u0900-\u097F]/.test(s) ? ' lang="hi"' : '');
const rank = (s) => (MAIN_SUBJECTS.indexOf(s) + 1 || 99);

function loadClasses() {
  const catalog = JSON.parse(fs.readFileSync(path.join(DATA, 'book-catalog.json'), 'utf8'));
  const dir = path.join(DATA, 'curricula');
  const books = fs.readdirSync(dir)
    .filter((f) => /^cbse-g\d+-.*-chapters\.json$/.test(f))
    .map((f) => {
      const book = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      const [, grade, code] = f.match(/^cbse-g(\d+)-.*?([^-]+)-chapters\.json$/);
      // Class 6 Maths (Ganita Prakash, fegp1) has no catalog entry: its own list gives the book name.
      return { ...book, code, entry: catalog[code] || (/\d$/.test(code) && book.book ? { grade: Number(grade), title: book.book } : null) };
    })
    .filter((b) => b.entry && !b.entry.hidden && !SKIP_BOOKS.has(b.code))
    .map((b) => ({
      code: b.code, grade: b.entry.grade, subject: b.subject, title: b.entry.title,
      order: b.entry.rank || 0,
      chapters: b.chapters.filter((c) => !NOT_A_TITLE.test(c.title)).map((c) => ({ n: c.chapter, title: c.title.replace(/ :/g, ':') })),
    }))
    .sort((a, b) => a.order - b.order || a.code.localeCompare(b.code));
  return CLASSES.map((grade) => {
    const subjects = new Map();
    for (const b of books.filter((x) => x.grade === grade)) subjects.set(b.subject, [...(subjects.get(b.subject) || []), b]);
    return { grade, subjects: [...subjects].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0])) };
  });
}

function page({ url, title, description, crumbs, body }) {
  const ld = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: crumbs.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + href })),
  };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Aivorah">
<meta property="og:locale" content="en_IN">
<meta property="og:url" content="${SITE}${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<script>
(function(){var t=null;try{t=localStorage.getItem('aivorah-home-theme')}catch(e){}
if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
document.documentElement.setAttribute('data-theme',t)})();
</script>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,300..700&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700&display=swap">
<link rel="stylesheet" href="/brand/wordmark.css">
<link rel="stylesheet" href="/cbse/style.css">
</head>
<body>
<header><div class="wrap">
<a href="/" class="logo"><img class="logo-img" src="/brand/aivorah-tree-logo-512.webp" width="512" height="512" alt=""><span class="brand-wordmark">Aivorah</span></a>
<a class="btn" href="/signup">Join Early Access</a>
</div></header>
<main class="wrap">
<nav class="crumbs" aria-label="Breadcrumb">${crumbs.map(([name, href], i) => (i < crumbs.length - 1 ? `<a href="${href}">${esc(name)}</a>` : esc(name))).join(' › ')}</nav>
${body}
</main>
<footer><div class="wrap">© 2026 Aivorah · <a href="/">Home</a> · <a href="/cbse">CBSE classes</a> · <a href="/book-demo">Book a demo for your school</a></div></footer>
</body>
</html>
`;
}

function classPage({ grade, subjects }) {
  const names = subjects.map(([s]) => s);
  const top = names.slice(0, 4).join(', ');
  const total = subjects.reduce((n, [, books]) => n + books.reduce((m, b) => m + b.chapters.length, 0), 0);
  const others = CLASSES.filter((g) => g !== grade);
  return page({
    url: `/cbse/class-${grade}`,
    title: `CBSE Class ${grade} Subjects and Chapters | Aivorah`,
    description: `Chapter names for CBSE Class ${grade} ${top} and more, book by book. Learn them with Aivorah's AI tutor, one step at a time.`,
    crumbs: [['Home', '/'], ['CBSE classes', '/cbse'], [`Class ${grade}`, `/cbse/class-${grade}`]],
    body: `<h1>CBSE Class ${grade}: subjects and chapters</h1>
<p class="lead">All ${names.length} Class ${grade} subjects in Aivorah, with ${total} chapters listed book by book. Pick a subject to see its chapters. In Aivorah, a student learns them with a patient AI tutor that explains again in a simpler way until the idea is clear.</p>
<ul class="links">${names.map((s) => `<li><a href="#${slug(s)}">${esc(s)}</a></li>`).join('')}</ul>
${subjects.map(([subject, books]) => `<section id="${slug(subject)}">
<h2>Class ${grade} ${esc(subject)}</h2>
${books.map((b) => `${b.title && (books.length > 1 || b.title !== subject) ? `<h3${lang(b.title)}>${esc(b.title)}</h3>\n` : ''}<ol>${b.chapters.map((c) => `<li value="${c.n}"${lang(c.title)}>${esc(c.title)}</li>`).join('')}</ol>`).join('\n')}
</section>`).join('\n')}
<section>
<h2>Learn Class ${grade} with Aivorah</h2>
<p class="lead">Aivorah teaches at the student's own pace, shows teachers where the class needs help, and sends parents a weekly progress report.</p>
<p><a class="btn" href="/signup">Join Early Access</a></p>
<p class="note">These are the chapters of the textbooks used in Aivorah. CBSE can change what is tested in a school year, so check the current syllabus on <a href="https://cbseacademic.nic.in/">cbseacademic.nic.in</a>.</p>
</section>
<section>
<h2>Other classes</h2>
<ul class="links">${others.map((g) => `<li><a href="/cbse/class-${g}">Class ${g}</a></li>`).join('')}</ul>
</section>`,
  });
}

function hubPage(classes) {
  return page({
    url: '/cbse',
    title: 'CBSE Classes 3 to 12: Subjects and Chapters | Aivorah',
    description: 'Subjects and chapter names for CBSE Classes 3 to 12, class by class, with an AI tutor from Aivorah that helps students learn each one.',
    crumbs: [['Home', '/'], ['CBSE classes', '/cbse']],
    body: `<h1>CBSE Classes 3 to 12: subjects and chapters</h1>
<p class="lead">Choose a class to see its subjects and the chapters in each book. Every list comes from the learning paths students follow inside Aivorah.</p>
<div class="classes">
${classes.map(({ grade, subjects }) => `<section>
<h2><a href="/cbse/class-${grade}">CBSE Class ${grade}</a></h2>
<p>${subjects.map(([s]) => esc(s)).join(', ')}</p>
</section>`).join('\n')}
</div>`,
  });
}

const classes = loadClasses();
fs.mkdirSync(path.join(PUBLIC, 'cbse'), { recursive: true });
fs.writeFileSync(path.join(PUBLIC, 'cbse', 'index.html'), hubPage(classes));
for (const c of classes) fs.writeFileSync(path.join(PUBLIC, 'cbse', `class-${c.grade}.html`), classPage(c));

const urls = ['/', '/book-demo', '/cbse', ...CLASSES.map((g) => `/cbse/class-${g}`)];
fs.writeFileSync(path.join(PUBLIC, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE}${u}</loc></url>`).join('\n')}
</urlset>
`);
// App pages are kept out of search by the noindex tag in app.html, which only works if crawlers may open them.
fs.writeFileSync(path.join(PUBLIC, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`${classes.length} class pages, ${urls.length} sitemap addresses`);
