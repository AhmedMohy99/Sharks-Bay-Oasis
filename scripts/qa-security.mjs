// Security test suite (non-destructive). Prints one line per test:
// case Â· expected Â· actual Â· PASS/FAIL, then a summary; exits 1 on any failure.
//
// LOCAL â€” full suite against `wrangler pages dev` instances (no real email is ever sent):
//   A  validation/delivery:  --binding RESEND_API_KEY=test RESEND_API_URL=http://127.0.0.1:8799/emails ENQUIRY_IP_LIMIT=1000 ENQUIRY_EMAIL_LIMIT=1000
//   B  default rate limits:  --binding RESEND_API_KEY=test RESEND_API_URL=http://127.0.0.1:8799/emails
//   C  Turnstile on:         --binding RESEND_API_KEY=test TURNSTILE_SECRET=2x0000000000000000000000000000000AA   (Cloudflare's always-fail test secret)
//   node scripts/qa-security.mjs local --a http://127.0.0.1:8790 --b http://127.0.0.1:8791 --c http://127.0.0.1:8792
//   (this script runs the mock email API on :8799 itself)
//
// REMOTE â€” safe checks only against a deployed URL. Sends no valid enquiry, so it can
// never deliver an email; only a handful of requests reach the rate limiter.
//   node scripts/qa-security.mjs remote https://sharks-bay-oasis-website.pages.dev
import http from 'node:http';
import { randomUUID } from 'node:crypto';

const args = process.argv.slice(2);
const mode = args[0];
const opt = (k) => { const i = args.indexOf(`--${k}`); return i > -1 ? args[i + 1] : undefined; };
const results = [];
const record = (name, expected, actual, pass) => {
  results.push({ name, pass });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}\n      expected: ${expected}\n      actual:   ${actual}`);
};

const future = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const valid = (over = {}) => ({
  kind: 'booking', locale: 'en', name: 'Test Guest', email: 'guest@example.com', phone: '+20 100 000 0000',
  checkIn: future(30), checkOut: future(34), adults: '2', children: '1', childrenAges: '7', apartment: 'one-bedroom-apartment',
  message: 'Security test â€” please ignore.', consent: true, startedAt: Date.now() - 10_000, submissionId: randomUUID(), sbo_hp: '', ...over,
});

async function post(base, body, { headers = {}, raw } = {}) {
  const res = await fetch(`${base}/api/enquiry`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base, ...headers },
    body: raw !== undefined ? raw : JSON.stringify(body),
  });
  let json = {};
  try { json = await res.json(); } catch { /* not JSON */ }
  return { status: res.status, json, headers: res.headers };
}
const expectStatus = async (name, base, body, status, extra = {}, check = () => true) => {
  const r = await post(base, body, extra);
  const ok = r.status === status && check(r);
  record(name, `HTTP ${status}${extra.note ? ' ' + extra.note : ''}`, `HTTP ${r.status} ${JSON.stringify(r.json)}`, ok);
  return r;
};

// ---------- shared checks (safe for any environment) ----------
async function headerChecks(base) {
  for (const path of ['/', '/ar', '/reservations', '/accommodation/one-bedroom-apartment', '/does-not-exist']) {
    const res = await fetch(base + path, { redirect: 'manual' });
    const h = (k) => res.headers.get(k) ?? '';
    const csp = h('content-security-policy');
    const scriptSrc = (csp.match(/script-src([^;]*)/) || [])[1] ?? '';
    const checks = {
      csp: csp.includes("default-src 'self'"),
      'no unsafe-inline/eval scripts': !!scriptSrc && !/'unsafe-(inline|eval)'/.test(scriptSrc),
      'frame-ancestors self': /frame-ancestors 'self'/.test(csp),
      'object-src none': /object-src 'none'/.test(csp),
      hsts: /max-age=\d{7,}/.test(h('strict-transport-security')) || base.startsWith('http://'),
      nosniff: h('x-content-type-options') === 'nosniff',
      'x-frame-options': h('x-frame-options') === 'SAMEORIGIN',
      referrer: h('referrer-policy') === 'strict-origin-when-cross-origin',
      'permissions-policy': h('permissions-policy').includes('camera=()'),
      coop: h('cross-origin-opener-policy') === 'same-origin',
    };
    const failed = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k);
    record(`Security headers on ${path}`, 'all present and correct', failed.length ? `missing/wrong: ${failed.join(', ')}` : `all ${Object.keys(checks).length} present`, !failed.length);
  }
}

async function methodAndOriginChecks(base) {
  for (const method of ['GET', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
    const res = await fetch(`${base}/api/enquiry`, { method, headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST' } });
    const acao = res.headers.get('access-control-allow-origin');
    record(`${method} /api/enquiry`, '405, Allow: POST, no CORS grant', `${res.status}, Allow: ${res.headers.get('allow')}, ACAO: ${acao}`, res.status === 405 && res.headers.get('allow') === 'POST' && !acao);
  }
  const r = await post(base, valid(), { headers: { origin: 'https://evil.example' } });
  record('Cross-site POST (Origin: evil.example)', '403, no ACAO header', `${r.status}, ACAO: ${r.headers.get('access-control-allow-origin')}`, r.status === 403 && !r.headers.get('access-control-allow-origin'));
  await expectStatus('Opaque origin (Origin: null, e.g. sandboxed iframe)', base, valid(), 403, { headers: { origin: 'null' } });
  await expectStatus('Sec-Fetch-Site: cross-site', base, valid(), 403, { headers: { 'sec-fetch-site': 'cross-site' } });
  await expectStatus('Content-Type text/plain (simple cross-site form)', base, valid(), 415, { headers: { 'content-type': 'text/plain' } });
  await expectStatus('Content-Type "text/plain; application/json" (CORS-safelisted trick)', base, valid(), 415, { headers: { 'content-type': 'text/plain; application/json' } });
  await expectStatus('Body > 16 KB (Content-Length)', base, null, 413, { raw: JSON.stringify(valid({ message: 'x'.repeat(20_000) })) });
  await expectStatus('Malformed JSON', base, null, 400, { raw: '{"name": "x",' });
  await expectStatus('JSON array instead of object', base, null, 400, { raw: '[1,2,3]' });
  await expectStatus('Honeypot filled (bot)', base, valid({ sbo_hp: 'http://spam.example' }), 200, { note: '(silently dropped, not delivered)' });
  await expectStatus('Submitted too fast (startedAt = now)', base, valid({ startedAt: Date.now() }), 400, {}, (r) => r.json.error === 'too_fast');
  await expectStatus('Missing startedAt', base, (({ startedAt, ...rest }) => rest)(valid()), 400, {}, (r) => r.json.error === 'too_fast');
  // Response hygiene on the API
  const r2 = await post(base, null, { raw: 'not json' });
  const h = (k) => r2.headers.get(k) ?? '';
  const leaks = /(stack|at \w+ \(|node_modules|\.ts:\d+|workerd|Error:)/i.test(JSON.stringify(r2.json));
  record('API error response hygiene', 'JSON, no-store, nosniff, CSP none, no stack/paths', `ct=${h('content-type')}, cache=${h('cache-control')}, nosniff=${h('x-content-type-options')}, csp=${h('content-security-policy')}, leak=${leaks}`,
    h('content-type').startsWith('application/json') && h('cache-control') === 'no-store' && h('x-content-type-options') === 'nosniff' && h('content-security-policy').includes("default-src 'none'") && !leaks);
}

async function secretScan(base) {
  const pages = ['/', '/reservations', '/contact', '/ar'];
  const SECRET = /(re_[A-Za-z0-9_]{16,}|sk_(live|test)_[A-Za-z0-9]{10,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|0x4AAAA[A-Za-z0-9_-]{20,}|RESEND_API_KEY|TURNSTILE_SECRET)/;
  const urls = new Set();
  let hits = [];
  for (const p of pages) {
    const html = await (await fetch(base + p)).text();
    if (SECRET.test(html)) hits.push(p);
    for (const m of html.matchAll(/(?:src|href)="(\/_astro\/[^"]+\.js)"/g)) urls.add(m[1]);
  }
  for (const u of urls) if (SECRET.test(await (await fetch(base + u)).text())) hits.push(u);
  for (const u of ['/.env', '/.dev.vars', '/wrangler.toml', '/package.json', '/.git/config', '/functions/api/enquiry.ts', '/src/lib/enquiry.ts']) {
    const res = await fetch(base + u, { redirect: 'manual' });
    const body = res.status === 200 ? await res.text() : '';
    if (res.status === 200 && !/<!doctype html/i.test(body)) hits.push(`${u} served (${res.status})`);
  }
  record('No secrets in served HTML/JS; no source/config files served', 'none found', hits.length ? hits.join(', ') : `none (${pages.length} pages, ${urls.size} bundles, 7 sensitive paths)`, !hits.length);
}

// ---------- local-only checks ----------
const mail = [];
function startMock() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        mail.push({ headers: req.headers, body: JSON.parse(body || '{}') });
        res.writeHead(200, { 'content-type': 'application/json' }).end('{"id":"mock"}');
      });
    }).listen(8799, '127.0.0.1', () => resolve(srv));
  });
}

async function validationChecks(A) {
  const bad = [
    ['Email without @', { email: 'guest.example.com' }, 'email'],
    ['Email header injection (CRLF + Bcc)', { email: 'guest@example.com\r\nBcc: victim@example.com' }, 'email'],
    ['Email with markup', { email: '<script>@example.com' }, 'email'],
    ['Email > 254 chars', { email: `${'a'.repeat(250)}@example.com` }, 'email'],
    ['Name with <script>', { name: '<script>alert(1)</script>' }, 'name'],
    ['Name with a link (spam)', { name: 'Cheap pills https://spam.example' }, 'name'],
    ['Name > 120 chars', { name: 'A'.repeat(121) }, 'name'],
    ['Name as object (NoSQL operator)', { name: { $gt: '' } }, 'name'],
    ['Message > 2000 chars', { message: 'x'.repeat(2001) }, 'message'],
    ['Phone with letters', { phone: '+20 ABC DEF' }, 'phone'],
    ['Impossible date 2026-02-31', { checkIn: '2026-02-31' }, 'checkIn'],
    ['Arrival in the past', { checkIn: '2020-01-01' }, 'checkIn'],
    ['Arrival > 2 years ahead', { checkIn: future(900), checkOut: future(905) }, 'checkIn'],
    ['Departure before arrival', { checkOut: future(20) }, 'checkOut'],
    ['Stay > 90 nights', { checkOut: future(150) }, 'checkOut'],
    ['Adults 0', { adults: '0' }, 'adults'],
    ['Adults 999 (was silently clamped before)', { adults: '999' }, 'adults'],
    ['Adults -1', { adults: -1 }, 'adults'],
    ['Adults 2.5', { adults: 2.5 }, 'adults'],
    ['Adults "3abc"', { adults: '3abc' }, 'adults'],
    ['Children 11', { children: '11', childrenAges: '1,2,3,4,5,6,7,8,9,10,11' }, 'children'],
    ['Child ages missing', { children: '2', childrenAges: '7' }, 'childrenAges'],
    ['Child age 25', { childrenAges: '25' }, 'childrenAges'],
    ['Unknown apartment', { apartment: 'penthouse' }, 'apartment'],
    ['Consent false', { consent: false }, 'consent'],
  ];
  for (const [name, over, field] of bad) {
    const r = await post(A, valid(over));
    const ok = r.status === 422 && Array.isArray(r.json.errors) && r.json.errors.includes(field);
    record(`Invalid input: ${name}`, `422 with error "${field}"`, `${r.status} ${JSON.stringify(r.json.errors ?? r.json)}`, ok);
  }
  await expectStatus('Mass assignment: unexpected field isAdmin', A, valid({ isAdmin: true }), 400, {}, (r) => r.json.error === 'unexpected_field');
  await expectStatus('Unknown kind "admin"', A, valid({ kind: 'admin' }), 400, {}, (r) => r.json.error === 'unexpected_field');
  await expectStatus('Prototype pollution key __proto__', A, null, 400, { raw: JSON.stringify(valid()).replace(/}$/, ',"__proto__":{"isAdmin":true}}') });
  await expectStatus('Invalid UTF-8 body', A, null, 400, { raw: new Uint8Array([0x7b, 0x22, 0xff, 0xfe, 0x22, 0x7d]) });

  // Chunked body with no Content-Length must still be capped.
  const big = JSON.stringify(valid({ message: 'y'.repeat(40_000) }));
  const stream = new ReadableStream({ start(c) { for (let i = 0; i < big.length; i += 4096) c.enqueue(new TextEncoder().encode(big.slice(i, i + 4096))); c.close(); } });
  const rc = await fetch(`${A}/api/enquiry`, { method: 'POST', headers: { 'content-type': 'application/json', origin: A }, body: stream, duplex: 'half' });
  record('Oversized chunked body (no Content-Length)', 'HTTP 413', `HTTP ${rc.status}`, rc.status === 413);

  // Delivery path, via the mock email API.
  const before = mail.length;
  const injected = valid({
    name: 'Robert Oâ€™Brien',
    message: '<img src=x onerror=alert(1)> \'; DROP TABLE enquiries;-- {"$ne": null} $(rm -rf /) `id`',
  });
  const ok1 = await post(A, injected);
  const m = mail[mail.length - 1];
  record('Valid enquiry is delivered', 'HTTP 200 ok:true and one email', `${ok1.status} ${JSON.stringify(ok1.json)}, emails +${mail.length - before}`, ok1.status === 200 && ok1.json.ok === true && mail.length === before + 1);
  const html = m?.body?.html ?? '';
  record('XSS/HTML in message is escaped in the email', 'no raw <img, escaped &lt;img', html.includes('<img') ? 'raw <img present' : html.includes('&lt;img src=x onerror=alert(1)&gt;') ? 'escaped' : 'not found', !html.includes('<img') && html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  record('SQL/NoSQL/command payloads are inert plain text', 'carried verbatim in text part, nothing executed', (m?.body?.text ?? '').includes("DROP TABLE enquiries;--") ? 'verbatim text' : 'missing', (m?.body?.text ?? '').includes("DROP TABLE enquiries;--"));
  record('Email headers: no CR/LF in subject, reply_to = guest', 'subject single line; reply_to guest@example.com', `subject=${JSON.stringify(m?.body?.subject)} reply_to=${m?.body?.reply_to}`, !/[\r\n]/.test(m?.body?.subject ?? '\n') && m?.body?.reply_to === 'guest@example.com');
  record('API key sent only to the email API, as Bearer', 'authorization: Bearer â€¦', m?.headers?.authorization ? 'Bearer (redacted)' : 'missing', /^Bearer /.test(m?.headers?.authorization ?? ''));

  // Duplicate protection
  const id = randomUUID();
  const n0 = mail.length;
  const d1 = await post(A, valid({ submissionId: id }));
  const d2 = await post(A, valid({ submissionId: id }));
  const d3 = await post(A, valid({ submissionId: randomUUID() }));
  record('Resend with the same submissionId', 'first delivered, second ignored (duplicate:true), new id delivered', `${d1.json.ok}/${d2.json.duplicate}/${d3.json.ok}, emails +${mail.length - n0}`, d1.json.ok && d2.json.duplicate === true && d3.json.ok && mail.length === n0 + 2);
  record('Idempotency key forwarded to the email API', 'idempotency-key header = submissionId', mail[mail.length - 1]?.headers?.['idempotency-key'] ? 'present' : 'missing', !!mail[mail.length - 1]?.headers?.['idempotency-key']);

  const n1 = mail.length;
  await post(A, valid({ sbo_hp: 'bot' }));
  await post(A, valid({ website: 'bot' })); // former honeypot name (cached pages)
  record('Honeypot submissions are never delivered', 'no email', `emails +${mail.length - n1}`, mail.length === n1);
}

async function rateLimitChecks(B) {
  const n0 = mail.length;
  const same = 'repeat@example.com';
  const r = [];
  for (let i = 0; i < 4; i++) r.push(await post(B, valid({ email: same })));
  record('Per-email limit (3/hour)', '200,200,200,429', r.map((x) => x.status).join(','), r.map((x) => x.status).join(',') === '200,200,200,429');
  r.push(await post(B, valid({ email: 'other@example.com' })));
  const sixth = await post(B, valid({ email: 'third@example.com' }));
  record('Per-IP limit (5/hour) with Retry-After', '6th request 429, Retry-After 3600', `${sixth.status}, Retry-After ${sixth.headers.get('retry-after')}`, sixth.status === 429 && sixth.headers.get('retry-after') === '3600');
  record('Rate-limited requests are not delivered', 'exactly 4 emails', `emails +${mail.length - n0}`, mail.length === n0 + 4);
}

async function turnstileChecks(C) {
  await expectStatus('Turnstile enabled, no token', C, valid(), 400, {}, (r) => r.json.error === 'challenge_failed');
  await expectStatus('Turnstile enabled, forged token (server-side siteverify rejects)', C, valid({ 'cf-turnstile-response': 'forged-token-from-browser' }), 400, {}, (r) => r.json.error === 'challenge_failed');
}

// ---------- run ----------
if (mode === 'local') {
  const A = opt('a'), B = opt('b'), C = opt('c');
  const srv = await startMock();
  await headerChecks(A);
  await methodAndOriginChecks(A);
  await secretScan(A);
  await validationChecks(A);
  if (B) await rateLimitChecks(B);
  if (C) await turnstileChecks(C);
  srv.close();
} else if (mode === 'remote') {
  const base = args[1].replace(/\/$/, '');
  await headerChecks(base);
  await methodAndOriginChecks(base);
  await secretScan(base);
  // One invalid enquiry: proves server-side validation is live without delivering anything.
  const r = await post(base, valid({ email: 'not-an-email', adults: '999' }));
  record('Server-side validation live (invalid email + 999 adults)', '422 [email, adults]', `${r.status} ${JSON.stringify(r.json.errors ?? r.json)}`, r.status === 422 && r.json.errors?.includes('email') && r.json.errors?.includes('adults'));
  // HTTP â†’ HTTPS
  if (base.startsWith('https://')) {
    const res = await fetch(base.replace('https://', 'http://') + '/', { redirect: 'manual' });
    const loc = res.headers.get('location') ?? '';
    record('HTTP redirects to HTTPS', '301/302/307/308 to https://', `${res.status} â†’ ${loc}`, [301, 302, 307, 308].includes(res.status) && loc.startsWith('https://'));
  }
} else {
  console.error('usage: qa-security.mjs local --a URL [--b URL] [--c URL] | remote URL');
  process.exit(2);
}

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} security checks passed.`);
if (failed.length) { console.log('Failed:\n' + failed.map((f) => ' - ' + f.name).join('\n')); process.exitCode = 1; }
