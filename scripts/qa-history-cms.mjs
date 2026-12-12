// CMS round trip for /our-history against a LOCAL `wrangler pages dev` only (refuses any other host).
// Signs in as a throwaway Website manager (created in the local D1, random password kept in memory),
// then, through the same admin API the visual editor uses:
//   edits a chapter title and a milestone date, adds a milestone (duplicate) and fills it in,
//   hides a chapter (unpublish), reorders the then/today pairs, swaps a pair photo for a new
//   Media library upload, and edits a photo caption; publishes; and checks that the public page
//   (EN) shows every change while the Arabic page is untouched. Finally publishes an empty
//   document so the page returns to its built state. Exits 1 on any failure.
//
//   npx wrangler pages dev dist --port 8790 --persist-to <dir>
//   node scripts/qa-history-cms.mjs http://127.0.0.1:8790 --persist-to <dir>
import { execFileSync } from 'node:child_process';
import { randomBytes, webcrypto } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

const base = (process.argv[2] || '').replace(/\/$/, '');
const persistIdx = process.argv.indexOf('--persist-to');
const persist = persistIdx > 0 ? process.argv[persistIdx + 1] : '';
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base) || !persist) {
  console.error('Usage: node scripts/qa-history-cms.mjs http://127.0.0.1:<port> --persist-to <local D1 dir>  (local only)');
  process.exit(2);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`); };

// ---- throwaway Website manager in the local D1 --------------------------------------------
const ITER = 100_000;
const b64 = (u) => Buffer.from(u).toString('base64');
const salt = randomBytes(16);
const password = `Qa-${randomBytes(12).toString('base64url')}-9`;
const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
const bits = await webcrypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, key, 256);
const email = `qa-history-${randomBytes(3).toString('hex')}@example.test`;
const dir = mkdtempSync(join(tmpdir(), 'sbo-qa-'));
try {
  const file = join(dir, 'seed.sql');
  writeFileSync(file, `INSERT INTO users (email, name, role, pw_hash, pw_salt, pw_iter, must_change, created_at, updated_at) VALUES ('${email}', 'QA history', 'website_manager', '${b64(new Uint8Array(bits))}', '${b64(salt)}', ${ITER}, 0, ${Date.now()}, ${Date.now()});`);
  execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['wrangler', 'd1', 'execute', 'sbo-site', '--local', '--persist-to', `"${persist}"`, '--file', `"${file}"`], { stdio: ['ignore', 'pipe', 'pipe'], shell: true });
} finally { rmSync(dir, { recursive: true, force: true }); }

const login = await fetch(`${base}/api/admin/login`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
const lj = await login.json();
const session = { cookie: (login.headers.get('set-cookie') ?? '').split(';')[0], csrf: lj.csrf };
check('Website manager signs in', login.status === 200 && lj.user?.role === 'website_manager', `HTTP ${login.status}`);
const api = (path, { method = 'GET', body, raw, type } = {}) => fetch(`${base}/api/admin${path}`, {
  method,
  headers: { origin: base, cookie: session.cookie, ...(method !== 'GET' ? { 'x-csrf': session.csrf } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...(raw ? { 'content-type': type, 'content-length': String(raw.byteLength) } : {}) },
  body: body ? JSON.stringify(body) : raw,
});

// ---- read the keys from the built page, as the editor does -----------------------------------
const pageHtml = async (p) => (await fetch(`${base}${p}`, { headers: { 'cache-control': 'no-cache' } })).text();
const before = await pageHtml('/our-history');
const textKey = (html, text) => new RegExp(`data-cms="([^"]+)"[^>]*>\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).exec(html)?.[1];
const listKey = (html, cls) => new RegExp(`class="[^"]*\\b${cls}\\b[^"]*"[^>]*data-cms-list="([^"]+)"|data-cms-list="([^"]+)"[^>]*class="[^"]*\\b${cls}\\b`).exec(html)?.slice(1).find(Boolean);
const sectionKey = (html, id) => new RegExp(`id="${id}"[^>]*data-cms-section="([^"]+)"|data-cms-section="([^"]+)"[^>]*id="${id}"`).exec(html)?.slice(1).find(Boolean);
const k = {
  placeTitleWords: textKey(before, 'Between the mountains'),
  when: textKey(before, 'Undated · the archive years'),
  timeline: listKey(before, 'hx-timeline'),
  pairs: listKey(before, 'hx-pairs'),
  place: sectionKey(before, 'the-place'),
};
// The first pair's "then" photo (a <picture> inside .hx-then).
k.thenImg = /class="hx-layer hx-then"[^>]*>\s*<picture[^>]*data-cms-img="([^"]+)"/.exec(before)?.[1];
// A print caption.
k.caption = textKey(before, 'An evening gathering in traditional Bedouin dress.');
check('Keys found on the page (title, milestone, lists, chapter, photo, caption)', Object.values(k).every(Boolean), JSON.stringify(k));

// h2 holds rich text: find the key of the h2 itself (a chapter that stays published in this test).
k.earlyTitle = /<h2 id="hx-early-title"[^>]*data-cms="([^"]+)"|<h2[^>]*data-cms="([^"]+)"[^>]*id="hx-early-title"/.exec(before)?.slice(1).find(Boolean);
k.milestoneTitle = textKey(before, 'Reed huts and a name on the hill');
k.milestoneText = textKey(before, 'Reed-walled huts, palm-thatch shade and a Bedouin tent on open sand, as the archive prints show.');

// ---- upload a photo to the Media library -------------------------------------------------------
const jpeg = await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#2a6f97' } }).jpeg({ quality: 80 }).toBuffer();
const webp = await sharp(jpeg).resize(960).webp().toBuffer();
const decl = await (await api('/media', { method: 'POST', body: { filename: 'qa-history-test.jpg', mime: 'image/jpeg', bytes: jpeg.byteLength, width: 1200, height: 800, alt_en: 'QA test photo', alt_ar: 'صورة اختبار' } })).json();
const up1 = await api(`/media/${decl.id}/file?v=1&variant=orig`, { method: 'PUT', raw: jpeg, type: 'image/jpeg' });
const up2 = await api(`/media/${decl.id}/file?v=1&variant=w960`, { method: 'PUT', raw: webp, type: 'image/webp' });
const commit = await api(`/media/${decl.id}/commit`, { method: 'POST', body: { version: 1, mime: 'image/jpeg', bytes: jpeg.byteLength, width: 1200, height: 800 } });
check('Photo uploaded to the Media library', !!decl.id && up1.ok && up2.ok && commit.ok, `media ${decl.id}`);

// ---- edit, save draft, publish -----------------------------------------------------------------
const scope = encodeURIComponent('/our-history');
const cur = await (await api(`/cms/doc?scope=${scope}`)).json();
const itemKeys = [...before.matchAll(new RegExp(`data-cms-item="(${k.timeline}-\\d+)"`, 'g'))].map((m) => m[1]);
const pairKeys = [...before.matchAll(new RegExp(`data-cms-item="(${k.pairs}-\\d+)"`, 'g'))].map((m) => m[1]);
const cloneId = 'cqa' + randomBytes(3).toString('hex').replace(/[^a-z0-9]/g, '0');
// Duplicate the "archive years" milestone, wherever it sits in the list.
const srcItem = itemKeys.find((key) => { const i = before.indexOf(`data-cms-item="${key}"`); return before.slice(i, before.indexOf('</li>', i)).includes(`data-cms="${k.when}"`); });
const msOrder = itemKeys.flatMap((key) => (key === srcItem ? [key, `${key}~${cloneId}`] : [key]));
const doc = {
  text: {
    [k.earlyTitle]: 'QA: From the <em>family archive</em>',
    [k.when]: 'QA: undated, confirmed by management',
    // The duplicated milestone's own texts carry the clone id as a suffix.
    [`${k.when}~${cloneId}`]: 'QA: 2001',
    [`${k.milestoneTitle}~${cloneId}`]: 'QA milestone added in the admin',
    [`${k.milestoneText}~${cloneId}`]: 'QA milestone text.',
    [k.caption]: 'QA caption for the evening gathering.',
  },
  img: { [k.thenImg]: { m: decl.id } },
  hide: [k.place],
  clones: { [k.timeline]: [{ id: cloneId, from: srcItem }] },
  order: {
    [k.timeline]: msOrder,
    [k.pairs]: [...pairKeys].reverse(),
  },
};
const save = await api(`/cms/doc?scope=${scope}`, { method: 'PUT', body: { doc, base: cur.draftUpdatedAt ?? null } });
check('Draft saved', save.status === 200, `HTTP ${save.status}`);
const pub = await api(`/cms/publish?scope=${scope}`, { method: 'POST', body: { note: 'QA history round trip' } });
check('Draft published', pub.status === 200, `HTTP ${pub.status}`);

// ---- the public page reflects it (published content is cached for ~15 s at the edge) ----------
let after = '';
for (let i = 0; i < 20; i++) { after = await pageHtml('/our-history'); if (after.includes('QA: undated')) break; await sleep(2000); }
check('Chapter title edited', after.includes('QA: From the <em>family archive</em>'));
check('Milestone date edited', after.includes('QA: undated, confirmed by management'));
const tlStart = after.search(/<ol[^>]*class="hx-timeline/);
const tlHtml = after.slice(tlStart, after.indexOf('</ol>', tlStart));
const msOk = /QA: undated[\s\S]*QA: 2001[\s\S]*QA milestone added in the admin[\s\S]*Today/.test(tlHtml);
check('Milestone added (duplicated, filled in, placed after its original)', msOk, msOk ? '' : tlHtml.replace(/\s+/g, ' ').replace(/ data-[a-z-]+="[^"]*"/g, '').slice(0, 900));
check('Chapter hidden (The place unpublished)', !after.includes('id="the-place"') && !after.includes('Between the mountains'));
const pairOrder = [...after.matchAll(/<li class="hx-pair"[\s\S]*?<h3[^>]*>([^<]+)<\/h3>/g)].map((m) => m[1].trim());
check('Then/today pairs reordered', pairOrder.join(' | ') === 'Under the thatch | The bay from the water | The name on the hillside', pairOrder.join(' | '));
check('Pair photo replaced by the uploaded file', new RegExp(`/media/${decl.id}|${decl.id}`).test(after));
check('Photo caption edited', after.includes('QA caption for the evening gathering.'));
const ar = await pageHtml('/ar/our-history');
// "QA" alone occurs by chance in embedded font data and file hashes; the test texts all start "QA:" or "QA ".
check('Arabic page unaffected (edits are per language)', !/QA[: ]/.test(ar) && ar.includes('id="the-place"'));

// ---- back to the built state --------------------------------------------------------------------
const cur2 = await (await api(`/cms/doc?scope=${scope}`)).json();
await api(`/cms/doc?scope=${scope}`, { method: 'PUT', body: { doc: { text: { [k.when]: 'Undated · the archive years' } }, base: cur2.draftUpdatedAt ?? null } });
await api(`/cms/publish?scope=${scope}`, { method: 'POST', body: { note: 'QA reset' } });
const cur3 = await (await api(`/cms/doc?scope=${scope}`)).json();
await api(`/cms/doc?scope=${scope}`, { method: 'PUT', body: { doc: {}, base: cur3.draftUpdatedAt ?? null } });
await api(`/cms/publish?scope=${scope}`, { method: 'POST', body: { note: 'QA reset' } });
let reset = '';
for (let i = 0; i < 20; i++) { reset = await pageHtml('/our-history'); if (!/QA[: ]/.test(reset)) break; await sleep(2000); }
check('Reset: page back to its built state', !/QA[: ]/.test(reset) && reset.includes('id="the-place"'));
await api(`/media/${decl.id}`, { method: 'DELETE' });

const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} history CMS checks passed.`);
process.exit(failed ? 1 : 0);
