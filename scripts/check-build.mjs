// Post-build QA over dist/: internal links & assets resolve, every page has a
// unique title/description, one <h1>, canonical + hreflang, valid JSON-LD,
// images carry alt text, redirect targets exist, and no fake prices leaked in.
// Usage: npm run build && npm run check:links
import fs from 'node:fs';
import path from 'node:path';

const dist = 'dist';
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk(dist);
const htmlFiles = files.filter((f) => f.endsWith('.html'));
const toUrl = (f) => '/' + path.relative(dist, f).replace(/\\/g, '/').replace(/(^|\/)index\.html$/, '').replace(/\.html$/, '');

// Public routes are intentionally virtual: Pages middleware renders them from
// the shared page template and D1-backed CMS. They do not each have a physical
// dist/*.html file, so validate them against the generated sitemap as well.
const sitemap = fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8');
const locs = [...sitemap.matchAll(/<loc>https:\/\/www\.sharksbayoasis\.com([^<]*)<\/loc>/g)].map((m) => decodeURIComponent(m[1] || '/'));
const virtualRoutes = new Set(locs.map((p) => p.split(/[?#]/)[0].replace(/\/+$/, '') || '/'));
const exists = (url) => {
  const p = decodeURIComponent(url.split(/[?#]/)[0]).replace(/\/+$/, '') || '/';
  if (p === '/' && fs.existsSync(path.join(dist, 'index.html'))) return true;
  const base = path.join(dist, p);
  return fs.existsSync(base + '.html') || fs.existsSync(path.join(base, 'index.html')) || (fs.existsSync(base) && fs.statSync(base).isFile()) || virtualRoutes.has(p);
};

const problems = [];
// These are the two critical entry points. With build.format='file', Astro
// writes the English homepage to /index.html and the Arabic homepage to /ar.html.
// Cloudflare Pages clean URLs then serve them at / and /ar.
if (!fs.existsSync(path.join(dist, 'index.html'))) problems.push('homepage: dist/index.html is missing (root / would return 404)');
if (!fs.existsSync(path.join(dist, 'ar.html'))) problems.push('Arabic homepage: dist/ar.html is missing (root /ar would return 404)');
const titles = new Map();
const descs = new Map();
let links = 0;

for (const f of htmlFiles) {
  const url = toUrl(f);
  if (url === '/admin' || url.startsWith('/admin/')) continue; // private staff app, rendered client-side
  const html = fs.readFileSync(f, 'utf8');
  const is404 = url === '/404';
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
  const desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1];
  if (!title) problems.push(`${url}: missing <title>`);
  if (!desc || desc.length < 50) problems.push(`${url}: missing/short meta description`);
  if (title) titles.set(title, [...(titles.get(title) ?? []), url]);
  if (desc) descs.set(desc, [...(descs.get(desc) ?? []), url]);
  const h1 = (html.match(/<h1[\s>]/g) ?? []).length;
  if (h1 !== 1) problems.push(`${url}: ${h1} <h1> elements`);
  if (!is404) {
    if (!/<link rel="canonical"/.test(html)) problems.push(`${url}: no canonical`);
    if (!/hreflang="ar"/.test(html)) problems.push(`${url}: no hreflang`);
  }
  if (!/<html lang="(en|ar)" dir="(ltr|rtl)"/.test(html)) problems.push(`${url}: html lang/dir missing`);
  for (const m of html.matchAll(/<img\b[^>]*>/g)) if (!/\salt(="|[\s>])/.test(m[0])) problems.push(`${url}: <img> without alt`);
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(m[1]); } catch { problems.push(`${url}: invalid JSON-LD`); }
  }
  if (/\b0\s*EGP|EGP\s*0\b|aggregateRating|ratingValue|starRating/i.test(html)) problems.push(`${url}: forbidden price/rating markup`);
  for (const m of html.matchAll(/\s(?:href|src)="(\/[^"]*)"/g)) {
    const target = m[1];
    if (target.startsWith('//')) continue;
    links++;
    if (!exists(target)) problems.push(`${url}: broken link ${target}`);
  }
  for (const m of html.matchAll(/srcset="([^"]+)"/g)) {
    for (const part of m[1].split(',')) {
      const u = part.trim().split(/\s+/)[0];
      if (u.startsWith('/') && !exists(u)) problems.push(`${url}: missing srcset asset ${u}`);
    }
  }
}
for (const [t, urls] of titles) if (urls.length > 1) problems.push(`duplicate title "${t}": ${urls.join(', ')}`);
for (const [d, urls] of descs) if (urls.length > 1) problems.push(`duplicate description on ${urls.join(', ')}`);

// Redirect destinations must exist; sources must not shadow real pages.
const redirects = fs.readFileSync(path.join(dist, '_redirects'), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
for (const line of redirects) {
  const [from, to, code] = line.trim().split(/\s+/);
  if (!to.includes(':splat') && !exists(to)) problems.push(`_redirects: ${from} → ${to} target missing`);
  if (code !== '301') problems.push(`_redirects: ${from} uses ${code}`);
  if (!from.includes('*') && exists(from) && from !== to) problems.push(`_redirects: ${from} shadows an existing page`);
}

// Sitemap entries are the source of truth for middleware-rendered public routes.
if (!locs.length) problems.push('sitemap: no public URLs found');
if (new Set(locs).size !== locs.length) problems.push('sitemap: duplicate URLs found');

// Security: the CSP placeholder must have been filled, and nothing secret-shaped may ship.
const headersFile = fs.readFileSync(path.join(dist, '_headers'), 'utf8');
if (headersFile.includes('__CSP__')) problems.push('_headers: CSP placeholder not replaced — run `npm run build`, not `astro build`');
if (!/Content-Security-Policy: default-src 'self'/.test(headersFile)) problems.push('_headers: Content-Security-Policy missing');
if (/script-src[^;]*'unsafe-inline'/.test(headersFile)) problems.push("_headers: script-src allows 'unsafe-inline'");
const SECRET = /(re_[A-Za-z0-9_]{16,}|sk_(live|test)_[A-Za-z0-9]{10,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|0x4AAAA[A-Za-z0-9_-]{20,}|RESEND_API_KEY\s*[=:]|TURNSTILE_SECRET\s*[=:])/;
for (const f of files.filter((f) => /\.(html|js|css|json|txt|xml|webmanifest|map)$|_headers$|_redirects$/.test(f))) {
  if (SECRET.test(fs.readFileSync(f, 'utf8'))) problems.push(`${path.relative(dist, f)}: looks like it contains a secret`);
  if (f.endsWith('.map')) problems.push(`${path.relative(dist, f)}: source map would be published`);
}

console.log(`Checked ${htmlFiles.length} pages, ${links} internal links/assets, ${redirects.length} redirects, ${locs.length} sitemap URLs, security headers and secret patterns.`);
if (problems.length) {
  console.log(`\n${problems.length} problem(s):\n` + problems.map((p) => ' - ' + p).join('\n'));
  process.exit(1);
}
console.log('All checks passed.');
