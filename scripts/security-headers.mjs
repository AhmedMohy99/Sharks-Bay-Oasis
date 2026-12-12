// Post-build: writes the Content-Security-Policy into dist/_headers.
//
// The policy is derived from what the built site actually contains:
//  - every inline <script> is allowed by its SHA-256 hash (no 'unsafe-inline' for scripts);
//  - third-party hosts are added only if the build references them
//    (Google Maps iframe, YouTube embeds/thumbnails, and — only when configured —
//    Google Analytics and Cloudflare Turnstile).
// public/_headers holds the other headers and a __CSP__ placeholder; the build fails
// if the placeholder would be shipped. Run automatically by `npm run build`.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const DIST = 'dist';
const files = [];
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(html|js)$/.test(f)) files.push(p);
  }
})(DIST);

const scriptHashes = new Set();
let corpus = '';
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  corpus += text;
  if (!file.endsWith('.html')) continue;
  for (const m of text.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/type=["']?application\/(ld\+)?json/.test(m[1])) continue; // data blocks are not executed
    scriptHashes.add(`'sha256-${createHash('sha256').update(m[2], 'utf8').digest('base64')}'`);
  }
  if (/\son[a-z]+=["']/i.test(text.replace(/<script[\s\S]*?<\/script>/g, ''))) {
    throw new Error(`${file}: inline event handler found — move it into a script (CSP blocks it).`);
  }
}

const uses = (s) => corpus.includes(s);
const ga = uses('googletagmanager.com/gtag/js');
const turnstile = uses('challenges.cloudflare.com/turnstile');
const maps = uses('www.google.com/maps');
const youtube = uses('youtube-nocookie.com/embed');
const ytThumbs = uses('i.ytimg.com');

const policy = {
  'default-src': ["'self'"],
  'script-src': ["'self'", ...[...scriptHashes].sort(), ...(ga ? ['https://www.googletagmanager.com'] : []), ...(turnstile ? ['https://challenges.cloudflare.com'] : [])],
  // Inline style attributes and inlined stylesheets are part of the design system.
  'style-src': ["'self'", "'unsafe-inline'"],
  // blob: lets the admin media library preview an image or video before it is uploaded.
  'img-src': ["'self'", 'data:', 'blob:', ...(ytThumbs ? ['https://i.ytimg.com'] : []), ...(ga ? ['https://*.google-analytics.com', 'https://*.googletagmanager.com'] : [])],
  // A few small font subsets are inlined by the bundler as data: URIs.
  'font-src': ["'self'", 'data:'],
  'connect-src': ["'self'", ...(ga ? ['https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://*.googletagmanager.com'] : [])],
  // 'self': the admin's content editor and heatmaps frame the site's own pages.
  'frame-src': ["'self'", ...(maps ? ['https://www.google.com'] : []), ...(youtube ? ['https://www.youtube-nocookie.com'] : []), ...(turnstile ? ['https://challenges.cloudflare.com'] : [])],
  'media-src': ["'self'", 'blob:'],
  'manifest-src': ["'self'"],
  'worker-src': ["'none'"],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
  // 'self': the admin's content editor and heatmaps show the real pages in a same-origin frame.
  'frame-ancestors': ["'self'"],
  'report-uri': ['/api/csp-report'],
};
const csp = [...Object.entries(policy).map(([k, v]) => `${k} ${v.join(' ')}`), 'upgrade-insecure-requests'].join('; ');

const headersPath = join(DIST, '_headers');
const headers = readFileSync(headersPath, 'utf8');
const LINE = 'Content-Security-Policy: __CSP__';
if (!headers.includes(LINE)) throw new Error('dist/_headers has no "' + LINE + '" line.');
writeFileSync(headersPath, headers.replace(LINE, `Content-Security-Policy: ${csp}`));
console.log(`CSP written: ${scriptHashes.size} script hashes; maps=${maps} youtube=${youtube} analytics=${ga} turnstile=${turnstile} (${csp.length} chars)`);
