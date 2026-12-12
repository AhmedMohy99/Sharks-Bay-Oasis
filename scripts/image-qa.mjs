// Visual image QA on a built site, in headless Chrome.
//
//   node scripts/image-qa.mjs <dist-folder> <out-folder> [--shots key1,key2,…]
//
// Serves <dist-folder> on a local port, opens every page at 1920/1440/1366 px desktop,
// 1440 px at 2× density, tablet (820) and phone (390, 3×), scrolls so lazy images load, then records per image:
// broken (failed to load), sharpness (decoded pixels ÷ rendered CSS pixels × device pixel ratio),
// stretching (object-fit:fill with a different aspect ratio), plus cumulative layout shift and
// image bytes per page. With --shots, saves 2× close-ups of the named photos for comparisons.
// Writes <out>/qa.json and <out>/shots/*.png.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const [dist, out] = process.argv.slice(2);
const shotKeys = (process.argv.find((a) => a.startsWith('--shots=')) ?? '').slice(8).split(',').filter(Boolean);
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => fs.existsSync(p));
fs.mkdirSync(path.join(out, 'shots'), { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.avif': 'image/avif', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.xml': 'application/xml' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const cands = [p, p + '.html', path.posix.join(p, 'index.html')];
  for (const c of cands) {
    const f = path.join(dist, c);
    if (fs.existsSync(f) && fs.statSync(f).isFile()) { res.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); return fs.createReadStream(f).pipe(res); }
  }
  res.writeHead(404); res.end();
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const pages = fs.readdirSync(dist, { recursive: true }).map((f) => String(f).replace(/\\/g, '/'))
  .filter((f) => f.endsWith('.html') && !f.startsWith('admin') && f !== '404.html' && !f.startsWith('ar/'))
  .map((f) => '/' + f.replace(/(^|\/)index\.html$/, '').replace(/\.html$/, ''));
pages.push('/ar', '/ar/accommodation', '/ar/experiences/pools');
const VIEWS = [
  { name: 'desktop-1920', width: 1920, height: 1080, dpr: 1 },
  { name: 'desktop-1440', width: 1440, height: 900, dpr: 1 },
  { name: 'desktop-1366', width: 1366, height: 768, dpr: 1 },
  { name: 'retina-1440', width: 1440, height: 900, dpr: 2 },
  { name: 'tablet-820', width: 820, height: 1180, dpr: 2, mobile: true },
  { name: 'phone-390', width: 390, height: 844, dpr: 3, mobile: true },
];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
const results = [];
for (const view of VIEWS) {
  for (const p of pages) {
    const page = await browser.newPage();
    await page.setViewport({ width: view.width, height: view.height, deviceScaleFactor: view.dpr, isMobile: !!view.mobile, hasTouch: !!view.mobile });
    // Keep the consent banner out of the way (decline = no tracking).
    await page.evaluateOnNewDocument(() => { try { localStorage.setItem('sbo_consent', 'denied'); } catch {} });
    let imgBytes = 0;
    page.on('response', async (r) => { if (r.request().resourceType() === 'image') { const len = Number(r.headers()['content-length']); imgBytes += len || (await r.buffer().catch(() => Buffer.alloc(0))).length; } });
    await page.evaluateOnNewDocument(() => { window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
    await page.goto(BASE + p, { waitUntil: 'networkidle0' });
    await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.7) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } scrollTo(0, 0); });
    await page.waitForNetworkIdle({ idleTime: 400, timeout: 20000 }).catch(() => {});
    const data = await page.evaluate(async (dpr) => {
      const rows = [];
      // naturalWidth is density-corrected for srcset "w" candidates, so decode the chosen file to get real pixels.
      const realWidth = (url) => new Promise((r) => { const im = new Image(); im.onload = () => r(im.naturalWidth); im.onerror = () => r(0); im.src = url; });
      for (const i of document.querySelectorAll('img')) {
        const b = i.getBoundingClientRect();
        if (b.width < 60 || getComputedStyle(i).visibility === 'hidden' || i.closest('[hidden]')) continue;
        // Lazy images that never came near the viewport (e.g. off-screen carousel slides) have not started loading.
        if (!i.currentSrc) continue;
        const loaded = i.complete && i.naturalWidth > 0;
        const px = loaded ? await realWidth(i.currentSrc) : 0;
        const fit = getComputedStyle(i).objectFit;
        const ar = i.naturalWidth / Math.max(1, i.naturalHeight), br = b.width / Math.max(1, b.height);
        const cssNeed = fit === 'cover' ? Math.max(b.width, b.height * ar) : b.width;
        // Largest candidate offered for this photo = the real resolution the site has for it.
        const sets = [i, ...(i.parentElement?.tagName === 'PICTURE' ? i.parentElement.querySelectorAll('source') : [])].map((e) => e.getAttribute('srcset') ?? '');
        const sourcePx = Math.max(px, ...sets.flatMap((s) => [...s.matchAll(/\s(\d+)w/g)].map((m) => +m[1])));
        rows.push({
          key: decodeURIComponent(i.currentSrc.split('/').pop()).split('.')[0],
          broken: i.complete && !loaded,
          natural: px, sourcePx, needPx: Math.round(cssNeed * dpr),
          sharpness: +(px / (cssNeed * dpr)).toFixed(2),
          sourceSharpness: +(sourcePx / (cssNeed * dpr)).toFixed(2),
          stretched: fit === 'fill' && loaded && Math.abs(ar - br) / ar > 0.03,
        });
      }
      return { cls: +window.__cls.toFixed(3), rows };
    }, view.dpr);
    results.push({ view: view.name, page: p, imgBytes, ...data });
    if (shotKeys.length && view.name === 'retina-1440') {
      for (const k of shotKeys) {
        const name = k.split('/').pop();
        const h = await page.evaluateHandle((n) => [...document.querySelectorAll('img')].find((i) => (i.currentSrc || '').includes('/' + n + '.') && i.getBoundingClientRect().width > 200), name);
        const el = h.asElement();
        const file = path.join(out, 'shots', k.replace('/', '__') + '.png');
        if (el && !fs.existsSync(file)) { await el.scrollIntoView(); await new Promise((r) => setTimeout(r, 500)); await el.screenshot({ path: file }).catch(() => {}); }
      }
    }
    await page.close();
  }
  console.log('done', view.name);
}
await browser.close();
server.close();
fs.writeFileSync(path.join(out, 'qa.json'), JSON.stringify(results, null, 1));

const all = results.flatMap((r) => r.rows.map((x) => ({ ...x, view: r.view, page: r.page })));
const photo = all.filter((x) => !/logo|hqdefault|maxres/.test(x.key));
console.log(`${results.length} page views, ${photo.length} photo renders; broken ${all.filter((x) => x.broken).length}; stretched ${all.filter((x) => x.stretched).length}; max CLS ${Math.max(...results.map((r) => r.cls))}`);
for (const v of VIEWS) {
  const s = photo.filter((x) => x.view === v.name && !x.broken);
  const soft = s.filter((x) => x.sourceSharpness < 0.9);
  const bytes = results.filter((r) => r.view === v.name).reduce((n, r) => n + r.imgBytes, 0);
  console.log(`${v.name.padEnd(13)} photos ${String(s.length).padStart(4)}  delivered<0.9× ${String(s.filter((x) => x.sharpness < 0.9).length).padStart(3)}  source<0.9× ${String(soft.length).padStart(3)} (${[...new Set(soft.map((x) => x.key))].join(', ')})  image MB ${(bytes / 1e6).toFixed(1)}`);
}
