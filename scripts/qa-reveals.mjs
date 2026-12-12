// Scroll-reveal QA: scrolls each page the way a visitor does (wheel steps, no
// forced classes) and reports any [data-reveal] element that never became
// visible. qa-browser.mjs forces reveals for its screenshots, so it cannot
// catch a reveal that never fires — this script does.
//
//   node scripts/qa-reveals.mjs <base-url> [--widths 390,1440] [--paths /,/ar]
import * as chromeLauncher from 'chrome-launcher';
import puppeteer from 'puppeteer-core';

const args = process.argv.slice(2);
const base = (args[0] || 'http://localhost:4322').replace(/\/$/, '');
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i > -1 ? args[i + 1] : d; };
const widths = opt('widths', '390,1440').split(',').map(Number);
const defaultPaths = ['/', '/about', '/accommodation', '/accommodation/one-bedroom-apartment', '/experiences', '/experiences/beach', '/dining', '/gallery', '/contact', '/reservations'];
const paths = opt('paths', '') ? opt('paths').split(',') : [...defaultPaths, ...defaultPaths.map((p) => (p === '/' ? '/ar' : `/ar${p}`))];

const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new', '--no-sandbox', '--hide-scrollbars'] });
const browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${chrome.port}`, defaultViewport: null });
const page = await browser.newPage();
const problems = [];
let total = 0;
for (const path of paths) for (const width of widths) {
  await page.setViewport({ width, height: 840 });
  await page.goto(base + path, { waitUntil: 'networkidle0' });
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 200) { await page.mouse.wheel({ deltaY: 200 }); await new Promise((r) => setTimeout(r, 40)); }
  await new Promise((r) => setTimeout(r, 1500));
  const r = await page.evaluate(() => {
    // Items in a horizontal rail that the visitor hasn't swiped to are legitimately unrevealed.
    const offside = (e) => { const r = e.getBoundingClientRect(); return e.closest('.rail') && (r.left >= innerWidth || r.right <= 0); };
    const els = [...document.querySelectorAll('[data-reveal]')].filter((e) => e.getClientRects().length && !offside(e));
    return { n: els.length, stuck: els.filter((e) => !e.classList.contains('is-in')).map((e) => `${e.closest('section,article,footer')?.className.split(' ')[0] || '?'} › ${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} [${e.dataset.reveal || 'fade-up'}]`) };
  });
  total += r.n;
  if (r.stuck.length) problems.push(`${path} @${width}: ${r.stuck.length}/${r.n} never revealed — ${[...new Set(r.stuck)].slice(0, 6).join('; ')}`);
}
await browser.disconnect(); await chrome.kill();
console.log(`Checked ${paths.length} paths × ${widths.length} widths, ${total} reveal elements.`);
console.log(problems.length ? problems.join('\n') : 'Every reveal element became visible.');
process.exitCode = problems.length ? 1 : 0;
