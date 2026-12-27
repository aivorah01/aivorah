// Runs after `expo export` (see vercel.json). Expo writes one empty app page, dist/index.html, for every
// address, so search engines saw no text at aivorah.ai. This moves the app page to dist/app.html (served
// for all app addresses, kept out of search results) and puts the real homepage at "/".
const fs = require('fs');
const path = require('path');

const dist = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist'));
const file = (name) => path.join(dist, name);

const app = fs.readFileSync(file('index.html'), 'utf8');
if (!app.includes('id="root"') || !app.includes('</head>')) throw new Error('dist/index.html is not the Expo app page');
fs.writeFileSync(file('app.html'), app.replace('</head>', '<meta name="robots" content="noindex">\n</head>'));
fs.copyFileSync(file('landing.html'), file('index.html'));
console.log('Homepage is index.html, the app is app.html');
