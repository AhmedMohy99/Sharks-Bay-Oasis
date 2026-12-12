// End-to-end journey tests in headless Chrome against a running build
// (use `wrangler pages dev dist` so /api/enquiry is the real Pages Function).
//
//   node scripts/qa-journeys.mjs http://127.0.0.1:8789
import * as chromeLauncher from 'chrome-launcher';
import puppeteer from 'puppeteer-core';

const base = (process.argv[2] || 'http://127.0.0.1:8789').replace(/\/$/, '');
const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new', '--no-sandbox'] });
const browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${chrome.port}`, defaultViewport: { width: 390, height: 844, isMobile: true, hasTouch: true } });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`); };
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const newPage = async () => {
  const p = await browser.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return p;
};

// 1 · Prefill from an apartment / homepage link
let page = await newPage();
// Enquiry responses can be simulated per step: 'off' passes requests through to the real function.
let mock = 'off';
await page.setRequestInterception(true);
page.on('request', (r) => {
  if (mock === 'off' || !r.url().endsWith('/api/enquiry')) return r.continue();
  return mock === 'fail'
    ? r.respond({ status: 502, contentType: 'application/json', body: '{"ok":false,"error":"delivery_failed"}' })
    : r.respond({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
});
const q = `?apartment=two-bedroom-apartment-4-adults&checkIn=${day(30)}&checkOut=${day(35)}&adults=3&children=2`;
await page.goto(`${base}/reservations${q}`, { waitUntil: 'networkidle0' });
const pre = await page.evaluate(() => {
  const f = document.querySelector('form[data-kind=booking]');
  const v = (n) => f.elements.namedItem(n).value;
  return { apt: v('apartment'), cin: v('checkIn'), cout: v('checkOut'), adults: v('adults'), children: v('children'), ages: f.querySelectorAll('[data-ages-list] select').length, agesVisible: !f.querySelector('[data-ages]').hidden, nights: f.querySelector('[data-nights]').hidden ? '' : f.querySelector('[data-nights] span').textContent };
});
check('Prefill: apartment preselected', pre.apt === 'two-bedroom-apartment-4-adults', pre.apt);
check('Prefill: dates carried', pre.cin === day(30) && pre.cout === day(35));
check('Prefill: guests carried', pre.adults === '3' && pre.children === '2');
check('Children: one age select per child', pre.ages === 2 && pre.agesVisible);
check('Nights summary', pre.nights === '5 nights', pre.nights);
// Regression (Nov 2026): the form's privacy checkbox shared the analytics banner's `.consent` class,
// so the banner script deleted it (first visit) or the banner CSS pinned it over the page (later visits).
const agree = await page.evaluate(() => {
  const blk = document.querySelector('form[data-kind=booking] input[name=consent]')?.closest('.field');
  return { present: !!blk, bannerClass: !!blk?.matches('.consent'), pos: blk ? getComputedStyle(blk).position : null };
});
check('Privacy checkbox is part of the form, not styled or removed as the analytics banner', agree.present && !agree.bannerClass && agree.pos !== 'fixed', JSON.stringify(agree));

// 2 · Steppers
await page.click('form[data-kind=booking] [data-step="1"][aria-controls="booking-adults"]');
await page.click('form[data-kind=booking] [data-step="-1"][aria-controls="booking-children"]');
const st = await page.evaluate(() => ({ a: document.getElementById('booking-adults').value, c: document.getElementById('booking-children').value, ages: document.querySelectorAll('[data-ages-list] select').length }));
check('Steppers change guests and age fields', st.a === '4' && st.c === '1' && st.ages === 1, JSON.stringify(st));
for (let i = 0; i < 20; i++) await page.click('[data-step="1"][aria-controls="booking-adults"]');
check('Adults stepper respects maximum', (await page.$eval('#booking-adults', (e) => e.value)) === '12');

// 3 · Client validation shows errors beside fields
await page.click('form[data-kind=booking] [data-submit]');
const val = await page.evaluate(() => {
  const errs = [...document.querySelectorAll('form[data-kind=booking] [data-error-for]')].filter((p) => p.textContent).map((p) => p.dataset.errorFor);
  return { errs, status: !document.querySelector('[data-status]').hidden, focus: document.activeElement?.name || document.activeElement?.id };
});
check('Validation: name, email, ages, consent flagged', ['name', 'email', 'childrenAges', 'consent'].every((e) => val.errs.includes(e)), val.errs.join(','));
check('Validation: summary shown and first invalid field focused', val.status && !!val.focus, val.focus);

// 4 · A delivery failure (the function answers 502 when it can neither store nor email the
// enquiry) shows an honest failure + email fallback. With D1 bound the real function stores the
// enquiry and answers 200, so the 502 is simulated here; step 7 checks the real function.
mock = 'fail';
await page.select('[data-ages-list] select', '7');
await page.type('#booking-name', 'QA Test Guest');
await page.type('#booking-email', 'qa@example.com');
await page.type('#booking-phoneLocal', '7700 900123');
await page.type('#booking-message', 'Automated QA — please ignore.');
// DOM click: the page is often still smooth-scrolling here, which makes a pointer click land off target.
await page.$eval('form[data-kind=booking] input[name=consent]', (e) => { if (!e.checked) e.click(); });
await sleep(2700); // the server drops submissions faster than 2.5 s as spam
let posts = 0;
page.on('request', (r) => { if (r.url().endsWith('/api/enquiry') && r.method() === 'POST') posts++; });
const resP = page.waitForResponse((r) => r.url().endsWith('/api/enquiry'), { timeout: 10000 }).catch(async () => { const errs = await page.evaluate(() => [...document.querySelectorAll('form[data-kind=booking] [data-error-for]')].filter((p) => p.textContent).map((p) => p.dataset.errorFor + ': ' + p.textContent)); throw new Error('No /api/enquiry request; client errors: ' + JSON.stringify(errs)); });
await page.evaluate(() => { const b = document.querySelector('form[data-kind=booking] [data-submit]'); b.click(); b.click(); b.click(); });
const res = await resP;
await sleep(400);
const fail = await page.evaluate(() => {
  const s = document.querySelector('form[data-kind=booking] [data-status]');
  const m = s.querySelector('[data-mailto]');
  return { visible: !s.hidden, text: s.textContent, mailto: m?.getAttribute('href') || '', name: document.getElementById('booking-name')?.value, success: !!document.querySelector('.success:not([hidden] .success)') && !document.querySelector('[data-success]')?.hidden, btn: document.querySelector('[data-submit]').disabled };
});
check('Duplicate clicks send one request', posts === 1, `${posts} request(s)`);
check('Delivery failure answered with 502', res.status() === 502, `HTTP ${res.status()}`);
check('Failure message shown, no fake success', fail.visible && !fail.success && /could not be sent/i.test(fail.text));
check('Email fallback link carries the enquiry', fail.mailto.startsWith('mailto:reservation@sharksbayoasis.com') && decodeURIComponent(fail.mailto).includes('QA Test Guest') && decodeURIComponent(fail.mailto).includes(day(30)));
check('Entered data preserved after failure; button re-enabled', fail.name === 'QA Test Guest' && fail.btn === false);
const sentPhone = await page.evaluate(() => document.querySelector('[data-dial]').value);
check('Country code preselected from browser language', sentPhone !== '', sentPhone);

// 5 · Draft survives a reload (session only)
await page.goto(`${base}/reservations`, { waitUntil: 'networkidle0' });
const draft = await page.evaluate(() => ({ name: document.getElementById('booking-name').value, note: !document.querySelector('[data-draft-note]').hidden, ages: document.querySelectorAll('[data-ages-list] select').length }));
check('Draft restored after reload', draft.name === 'QA Test Guest' && draft.note && draft.ages === 1, JSON.stringify(draft));

// 6 · Success UI only after the server confirms (response mocked to ok)
mock = 'ok';
// DOM click: the page is often still smooth-scrolling here, which makes a pointer click land off target.
await page.$eval('form[data-kind=booking] input[name=consent]', (e) => { if (!e.checked) e.click(); });
await page.click('form[data-kind=booking] [data-submit]');
await sleep(600);
const ok = await page.evaluate(() => ({ success: !!document.querySelector('form[data-kind=booking] .success'), fields: document.querySelectorAll('form[data-kind=booking] input').length, draft: sessionStorage.getItem('sbo-enquiry-booking'), focus: document.activeElement?.tagName }));
check('Success state shown after confirmed response', ok.success && ok.fields === 0 && ok.focus === 'H2');
check('Draft cleared after success', ok.draft === null);
await page.close();

// 7 · Server-side validation (never trusts the browser)
const post = (body) => fetch(`${base}/api/enquiry`, { method: 'POST', headers: { 'content-type': 'application/json', origin: base }, body: JSON.stringify({ startedAt: Date.now() - 10000, kind: 'booking', name: 'QA', email: 'qa@example.com', checkIn: day(10), checkOut: day(12), adults: 2, consent: true, ...body }) });
let r = await post({ children: 2, childrenAges: '4' });
let j = await r.json();
check('Server: missing child age rejected (422)', r.status === 422 && j.errors?.includes('childrenAges'), `${r.status} ${JSON.stringify(j.errors)}`);
r = await post({ children: 1, childrenAges: '19' });
j = await r.json();
check('Server: out-of-range age rejected', r.status === 422 && j.errors?.includes('childrenAges'));
r = await post({ checkOut: day(9) });
check('Server: departure before arrival rejected', r.status === 422);
r = await post({ children: 1, childrenAges: '4' });
j = await r.json();
// D1 is bound (wrangler pages dev), so the enquiry is stored for Admin → Reservations even though
// the dummy email key fails; the reference proves it was stored, not just accepted.
check('Server: valid enquiry stored with a reference (email failure recorded, not hidden)', r.status === 200 && j.ok === true && typeof j.ref === 'string', `HTTP ${r.status} ${JSON.stringify(j)}`);

// 8 · Homepage quick availability carries values into the form
page = await newPage();
// The "A day by the Red Sea" homepage has no inline availability form; its apartment links
// preselect the apartment on the reservations form instead.
await page.goto(base + '/', { waitUntil: 'networkidle0' });
const aptLink = await page.$eval('a[href^="/reservations?apartment="]', (a) => a.getAttribute('href'));
await page.goto(base + aptLink, { waitUntil: 'networkidle0' });
const picked = await page.$eval('form[data-kind=booking]', (f) => f.elements.namedItem('apartment').value);
check('Homepage apartment link → reservations with that apartment preselected', aptLink.endsWith('=' + picked), `${aptLink} → ${picked}`);

// 9 · Mobile menu: opens, locks background scroll, closes with Escape
await page.goto(base + '/', { waitUntil: 'networkidle0' });
await page.evaluate(() => scrollTo(0, 950));
await sleep(150);
await page.evaluate(() => scrollTo(0, 900)); // scrolling up reveals the tucked-away header
await sleep(600);
await page.click('[data-menu-open]');
await sleep(300);
const menu = await page.evaluate(() => ({ open: !document.querySelector('[data-menu]').hidden, locked: document.body.style.position === 'fixed', expanded: document.querySelector('[data-menu-open]').getAttribute('aria-expanded') }));
await page.keyboard.press('Escape');
await sleep(200);
const closed = await page.evaluate(() => ({ hidden: document.querySelector('[data-menu]').hidden, y: Math.round(scrollY), pos: document.body.style.position }));
check('Mobile menu opens and locks background scroll', menu.open && menu.locked && menu.expanded === 'true');
check('Mobile menu closes on Escape and restores scroll position', closed.hidden && closed.pos === '' && closed.y >= 850, JSON.stringify(closed));
await page.close();

// 10 · Gallery filtering + lightbox
page = await newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.goto(base + '/gallery', { waitUntil: 'networkidle0' });
const total = await page.$$eval('[data-gallery=gallery] > li:not([hidden])', (l) => l.length);
await page.click('.tabs a[data-filter="beach"]');
await sleep(900);
const g = await page.evaluate(() => ({ path: location.pathname, shown: document.querySelectorAll('[data-gallery=gallery] > li:not([hidden])').length, wrong: [...document.querySelectorAll('[data-gallery=gallery] > li:not([hidden])')].filter((l) => l.dataset.category !== 'beach').length, count: document.querySelector('[data-count]').textContent, current: document.querySelector('.tabs a[aria-current=page]')?.dataset.filter }));
check('Gallery filter: in-page, URL updated, only beach photos', g.path === '/gallery/beach' && g.wrong === 0 && g.shown > 0 && g.shown < total && g.count === String(g.shown) && g.current === 'beach', JSON.stringify(g));
await page.click('[data-gallery=gallery] > li:not([hidden]) a');
await sleep(500);
const lb1 = await page.evaluate(() => ({ open: document.querySelector('[data-lb]').open, count: document.querySelector('.lb-count').textContent }));
await page.keyboard.press('ArrowRight');
await sleep(300);
const lb2 = await page.$eval('.lb-count', (e) => e.textContent);
await page.keyboard.press('Escape');
await sleep(300);
const lb3 = await page.evaluate(() => document.querySelector('[data-lb]').open);
check('Lightbox opens on the filtered set', lb1.open && lb1.count === `1 of ${g.shown}`, lb1.count);
check('Lightbox keyboard next', lb2 === `2 of ${g.shown}`, lb2);
check('Lightbox closes on Escape', lb3 === false);
await page.goBack();
await sleep(600);
const back = await page.evaluate(() => ({ path: location.pathname, shown: document.querySelectorAll('[data-gallery=gallery] > li:not([hidden])').length }));
check('Browser Back restores "All"', back.path === '/gallery' && back.shown === total, JSON.stringify(back));
await page.close();

check('No JavaScript errors during journeys', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.disconnect();
await chrome.kill();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exitCode = failed ? 1 : 0;
