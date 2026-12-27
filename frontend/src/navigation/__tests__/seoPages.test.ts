// Public pages for search engines: real HTML at each address, one title and one main address per page.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import vercel from '../../../vercel.json';

const ROOT = path.resolve(__dirname, '../../..');
const PUBLIC = path.join(ROOT, 'public');
const read = (f: string) => fs.readFileSync(path.join(PUBLIC, f), 'utf8');
const addresses = [...read('sitemap.xml').matchAll(/<loc>https:\/\/aivorah\.ai([^<]*)<\/loc>/g)].map((m) => m[1]);

// The file a public address is served from ("/" is landing.html, put there by scripts/finish-web-build.js).
function fileFor(address: string): string {
  if (address === '/') return 'landing.html';
  const rule = (vercel as any).rewrites.find((r: any) =>
    new RegExp(`^${r.source.replace(/:page\(([^)]*)\)/, '($1)')}$`).test(address));
  return rule.destination.replace(':page', address.split('/').pop()).slice(1);
}

test('the sitemap lists the homepage, Book a Demo and the CBSE pages', () => {
  expect(addresses).toHaveLength(13);
  expect(addresses).toEqual(expect.arrayContaining(['/', '/book-demo', '/cbse', '/cbse/class-3', '/cbse/class-12']));
  expect(read('robots.txt')).toContain('Sitemap: https://aivorah.ai/sitemap.xml');
});

test.each(addresses)('%s is a real page with its own search details', (address) => {
  const html = read(fileFor(address));
  expect(html).toContain(`<link rel="canonical" href="https://aivorah.ai${address}">`);
  expect(html.match(/<h1[ >]/g)).toHaveLength(1);
  expect(html.match(/<title>([^<]*)<\/title>/)![1].length).toBeLessThanOrEqual(65);
  expect(html.match(/<meta name="description" content="([^"]*)"/)![1].length).toBeLessThanOrEqual(180);
  expect(html).not.toMatch(/name="robots"/);
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) expect(() => JSON.parse(m[1])).not.toThrow();
});

test('every class page has Mathematics', () => {
  for (let g = 3; g <= 12; g++) expect(read(`cbse/class-${g}.html`)).toContain(`<h2>Class ${g} Mathematics</h2>`);
});

test('every page has a different title', () => {
  const titles = addresses.map((a) => read(fileFor(a)).match(/<title>([^<]*)<\/title>/)![1]);
  expect(new Set(titles).size).toBe(titles.length);
});

test('www redirects to the main address, homepage included', () => {
  const [rule] = (vercel as any).redirects;
  for (const a of ['/', '/cbse/class-10']) {
    expect(a.replace(new RegExp(`^${rule.source}$`), rule.destination)).toBe(`https://aivorah.ai${a}`);
  }
});

test('app addresses open the app page', () => {
  for (const a of ['/app', '/signin', '/dashboard', '/verify-success', '/cbse/other']) expect(fileFor(a)).toBe('app.html');
});

test('the build puts the homepage at "/" and keeps the app page out of search', () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-'));
  fs.writeFileSync(path.join(dist, 'index.html'), '<html><head></head><body><div id="root"></div></body></html>');
  fs.writeFileSync(path.join(dist, 'landing.html'), 'homepage');
  execFileSync('node', [path.join(ROOT, 'scripts/finish-web-build.js'), dist]);
  expect(fs.readFileSync(path.join(dist, 'index.html'), 'utf8')).toBe('homepage');
  expect(fs.readFileSync(path.join(dist, 'app.html'), 'utf8')).toContain('<meta name="robots" content="noindex">');
  fs.rmSync(dist, { recursive: true });
});

test('the website forms reach the backend, before the rule that opens the app', () => {
  const rewrites = (vercel as any).rewrites as { source: string; destination: string }[];
  const app = rewrites.findIndex((r) => r.destination === '/app.html');
  for (const form of ['demo-request', 'contact']) {
    const at = rewrites.findIndex((r) => r.source === `/api/${form}`);
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThan(app);
    expect(rewrites[at].destination).toMatch(new RegExp(`^https://.+/auth/website/${form}$`));
  }
});
