// Admin API smoke test against a LOCAL `wrangler pages dev` instance only (refuses any other host).
// Creates one throwaway account per role directly in the local D1 (random passwords, kept in
// memory, never printed or written to disk), then checks sign-in, roles, CSRF/origin protection,
// a reservation note on test data, and sign-out. Exits 1 on any failure.
//
//   npx wrangler pages dev dist --port 8790 --persist-to <dir>
//   node scripts/qa-admin.mjs http://127.0.0.1:8790 --persist-to <dir>
import { execFileSync } from 'node:child_process';
import { randomBytes, webcrypto } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = (process.argv[2] || '').replace(/\/$/, '');
const persistIdx = process.argv.indexOf('--persist-to');
const persist = persistIdx > 0 ? process.argv[persistIdx + 1] : '';
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base) || !persist) {
  console.error('Usage: node scripts/qa-admin.mjs http://127.0.0.1:<port> --persist-to <local D1 dir>  (local only)');
  process.exit(2);
}

const ITER = 100_000;
const b64 = (u) => Buffer.from(u).toString('base64');
async function hash(pw) {
  const salt = randomBytes(16);
  const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await webcrypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, key, 256);
  return { hash: b64(new Uint8Array(bits)), salt: b64(salt) };
}
// SQL goes through a temporary file (password hashes only, never passwords), deleted at once.
function sql(statement) {
  const dir = mkdtempSync(join(tmpdir(), 'sbo-qa-'));
  try {
    const file = join(dir, 'seed.sql');
    writeFileSync(file, statement);
    execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx',
      ['wrangler', 'd1', 'execute', 'sbo-site', '--local', '--persist-to', `"${persist}"`, '--file', `"${file}"`],
      { stdio: ['ignore', 'pipe', 'pipe'], shell: true });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const ROLES = ['super_admin', 'website_manager', 'reservation_manager', 'analytics_viewer'];
const run = randomBytes(3).toString('hex');
const accounts = {};
const now = Date.now();
const rows = [];
for (const role of ROLES) {
  const email = `qa-${role.replace(/_/g, '-')}-${run}@example.test`;
  const password = `Qa-${randomBytes(12).toString('base64url')}-9`;
  const h = await hash(password);
  accounts[role] = { email, password };
  rows.push(`('${email}', 'QA ${role}', '${role}', '${h.hash}', '${h.salt}', ${ITER}, 0, ${now}, ${now})`);
}
sql(`INSERT INTO users (email, name, role, pw_hash, pw_salt, pw_iter, must_change, created_at, updated_at) VALUES ${rows.join(', ')};`);

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`); };
const api = (path, { method = 'GET', session, body, origin = base, csrf = session?.csrf } = {}) => fetch(`${base}/api/admin${path}`, {
  method,
  headers: {
    ...(origin ? { origin } : {}),
    ...(session ? { cookie: session.cookie } : {}),
    ...(csrf && method !== 'GET' ? { 'x-csrf': csrf } : {}),
    ...(body ? { 'content-type': 'application/json' } : {}),
  },
  body: body ? JSON.stringify(body) : undefined,
});
async function signIn(role) {
  const { email, password } = accounts[role];
  const r = await api('/login', { method: 'POST', body: { email, password } });
  const j = await r.json();
  const setCookie = r.headers.get('set-cookie') ?? '';
  return { status: r.status, csrf: j.csrf, cookie: setCookie.split(';')[0], setCookie, user: j.user };
}

// Sign-in
check('No session: /me refused', (await api('/me')).status === 401);
const bad = await api('/login', { method: 'POST', body: { email: accounts.super_admin.email, password: 'wrong-password-123' } });
check('Wrong password refused', bad.status === 401, `HTTP ${bad.status}`);
const xo = await api('/login', { method: 'POST', origin: 'https://evil.example', body: accounts.super_admin });
check('Cross-origin sign-in refused', xo.status === 403, `HTTP ${xo.status}`);

const s = {};
for (const role of ROLES) {
  s[role] = await signIn(role);
  check(`Sign-in: ${role}`, s[role].status === 200 && s[role].user?.role === role, `HTTP ${s[role].status}`);
}
const flags = s.super_admin.setCookie;
check('Session cookie: __Host-, HttpOnly, Secure, SameSite=Strict', /^__Host-/.test(flags) && /HttpOnly/i.test(flags) && /Secure/i.test(flags) && /SameSite=Strict/i.test(flags));

// Every read endpoint for the super admin
for (const p of ['/me', '/overview', '/enquiries', '/enquiries/stats', '/enquiries/calendar?from=2026-11-01&to=2026-12-31', '/analytics/overview', '/analytics/pages',
  '/analytics/sources', '/analytics/sessions', '/analytics/reports', '/cms/status', '/media', '/users', '/audit', '/settings', '/notifications']) {
  const r = await api(p, { session: s.super_admin });
  check(`super_admin GET ${p}`, r.status === 200, `HTTP ${r.status}`);
}

// Role boundaries (server-side, not just hidden menus)
const matrix = [
  ['analytics_viewer', '/analytics/overview', 200], ['analytics_viewer', '/enquiries', 403], ['analytics_viewer', '/users', 403], ['analytics_viewer', '/cms/status', 403],
  ['reservation_manager', '/enquiries', 200], ['reservation_manager', '/enquiries/export', 200], ['reservation_manager', '/cms/status', 403], ['reservation_manager', '/users', 403], ['reservation_manager', '/settings', 403],
  ['website_manager', '/cms/status', 200], ['website_manager', '/media', 200], ['website_manager', '/enquiries', 403], ['website_manager', '/users', 403],
];
for (const [role, p, want] of matrix) {
  const r = await api(p, { session: s[role] });
  check(`${role} GET ${p} → ${want}`, r.status === want, `HTTP ${r.status}`);
}

// Reservations: list shows stored test enquiries; a note needs CSRF and same origin
const list = await (await api('/enquiries', { session: s.reservation_manager })).json();
const first = list.rows?.[0];
check('Reservations list returns stored enquiries', Array.isArray(list.rows) && list.rows.length > 0, `${list.rows?.length ?? 0} row(s), total ${list.total}`);
if (first) {
  const noCsrf = await api(`/enquiries/${first.id}/notes`, { method: 'POST', session: s.reservation_manager, csrf: 'x', body: { body: 'QA note' } });
  check('Note without valid CSRF token refused', noCsrf.status === 403, `HTTP ${noCsrf.status}`);
  const cross = await api(`/enquiries/${first.id}/notes`, { method: 'POST', session: s.reservation_manager, origin: 'https://evil.example', body: { body: 'QA note' } });
  check('Note from another origin refused', cross.status === 403, `HTTP ${cross.status}`);
  const note = await api(`/enquiries/${first.id}/notes`, { method: 'POST', session: s.reservation_manager, body: { body: 'QA note (automated test, local data)' } });
  check('Note with CSRF + same origin accepted', note.status === 200, `HTTP ${note.status}`);
  const viewer = await api(`/enquiries/${first.id}/notes`, { method: 'POST', session: s.analytics_viewer, body: { body: 'QA note' } });
  check('Analytics viewer cannot write to reservations', viewer.status === 403, `HTTP ${viewer.status}`);
}

// Audit log records sign-ins
const auditRows = await (await api('/audit', { session: s.super_admin })).json();
check('Audit log records sign-ins', JSON.stringify(auditRows).includes('login'));

// Sign-out ends the session
const out = await api('/logout', { method: 'POST', session: s.super_admin, body: {} });
check('Sign-out', out.status === 200, `HTTP ${out.status}`);
check('Session refused after sign-out', (await api('/me', { session: s.super_admin })).status === 401);

const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} admin checks passed.`);
process.exit(failed ? 1 : 0);
