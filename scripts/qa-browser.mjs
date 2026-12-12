// Browser QA: loads pages at several viewport widths in headless Chrome and
// reports console errors, failed requests, broken images, horizontal overflow
// and layout shift. Optionally saves full-page screenshots.
//
//   node scripts/qa-browser.mjs <base-url> [--shots dir] [--widths 360,390,768,1440] [--paths /,/ar]
import fs from 'node:fs';
import * as chromeLauncher from 'chrome-launcher';
import puppeteer from 'puppeteer-core';

const args = process.argv.slice(2);
const base = (args[0] || 'http://localhost:4322').replace(/\/$/, '');
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i > -1 ? args[i + 1] : d; };
const shots = opt('shots', '');
const widths = opt('widths', '360,375,390,414,430,768,1024,1440').split(',').map(Number);
const defaultPaths = ['/', '/about', '/accommodation', '/accommodation/one-bedroom-apartment', '/accommodation/two-bedroom-apartment-3-adults', '/accommodation/two-bedroom-apartment-4-adults',
  '/experiences', '/experiences/beach', '/experiences/pools', '/experiences/diving', '/experiences/water-sports', '/experiences/safari', '/dining', '/gallery', '/gallery/beach', '/gallery/videos',
  '/contact', '/reservations', '/policies/cancellation', '/privacy'];
const paths = opt('paths', '') ? opt('paths').split(',') : [...defaultPaths, ...defaultPaths.map((p) => (p === '/' ? '/ar' : `/ar${p}`))];
if (shots) fs.mkdirSync(shots, { recursive: true });

const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new', '--no-sandbox', '--hide-scrollbars'] });
const browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${chrome.port}`, defaultViewport: null });
const problems = [];
for (const path of paths) {
  for (const width of widths) {
    const page = await browser.newPage();
    await page.setViewport({ width, height: width < 768 ? 800 : 900, isMobile: width < 768, hasTouch: width < 768 });
    const errs = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
    page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
    page.on('requestfailed', (r) => { if (!/youtube|google|ytimg/.test(r.url())) errs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`); });
    page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('/nope')) errs.push(`http ${r.status()}: ${r.url()}`); });
    await page.evaluateOnNewDocument(() => {
      window.__cls = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(base + path, { waitUntil: 'networkidle0', timeout: 60000 });
    // Load every image (lazy ones included) before measuring.
    await page.evaluate(() => document.querySelectorAll('img[loading=lazy]').forEach((i) => (i.loading = 'eager')));
    // Scroll through the page so reveals fire.
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += innerHeight * 0.7) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } scrollTo(0, 0); });
    await page.evaluate(() => Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 8000); }))));
    await new Promise((r) => setTimeout(r, 400));
    const r = await page.evaluate(() => {
      const over = document.documentElement.scrollWidth - innerWidth;
      const wide = over > 0 ? [...document.querySelectorAll('body *')].filter((el) => { const b = el.getBoundingClientRect(); return b.right > innerWidth + 1 || b.left < -1; }).filter((el) => !el.closest('[data-rail], .strip, .tabs ul, .table-wrap, .exp-rail, .hp, .visually-hidden')).slice(0, 4).map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`) : [];
      const broken = [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.src && !i.closest('dialog')).map((i) => i.currentSrc || i.src);
      const small = [...document.querySelectorAll('a[href], button, input, select, summary')].filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.height < 24 && !el.closest('p, li p, .prose, footer .legal, .crumbs, figcaption'); }).length;
      return { over, wide, broken, cls: Math.round(window.__cls * 1000) / 1000, small };
    });
    const issues = [...errs];
    if (r.over > 0) issues.push(`overflow ${r.over}px: ${r.wide.join(', ')}`);
    if (r.broken.length) issues.push(`broken images: ${r.broken.join(', ')}`);
    if (r.cls > 0.1) issues.push(`CLS ${r.cls}`);
    if (issues.length) problems.push(`${path} @${width}: ${[...new Set(issues)].join(' | ')}`);
    if (shots) { await page.evaluate(() => document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-in'))); await new Promise((r) => setTimeout(r, 1500)); }
    if (shots) await page.screenshot({ path: `${shots}/${(path.replace(/\//g, '_') || '_home')}-${width}.jpg`, fullPage: true, type: 'jpeg', quality: 55 });
    await page.close();
  }
}
await browser.disconnect();
await chrome.kill();
console.log(`Checked ${paths.length} paths × ${widths.length} widths.`);
console.log(problems.length ? problems.join('\n') : 'No console errors, failed requests, broken images, overflow or CLS > 0.1.');
process.exitCode = problems.length ? 1 : 0;
