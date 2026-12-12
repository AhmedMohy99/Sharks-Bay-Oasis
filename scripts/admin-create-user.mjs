// Creates an admin user directly in D1 — used once to create the first Super Admin
// (after that, Super Admins add users from Admin → Users).
//
//   node scripts/admin-create-user.mjs --name "Full Name" --email you@example.com --target production
//   node scripts/admin-create-user.mjs --name "..." --email "..." --target staging
//   node scripts/admin-create-user.mjs --name "..." --email "..." --target local --persist-to <dir>
//
// A random temporary password is generated and shown once in this terminal. It is never
// written to disk or to the database (only its PBKDF2 hash is); the user must replace it
// at first sign-in. Options: --role super_admin|website_manager|reservation_manager|analytics_viewer
//
// Shared staff password (sign in at /admin with the password only). The password is read
// from the SBO_ADMIN_PASSWORD environment variable, never from the command line, and only
// its hash is stored. Running it again changes the password (and signs everyone out):
//   $env:SBO_ADMIN_PASSWORD = '...'; node scripts/admin-create-user.mjs --shared --target staging
import { execFileSync } from 'node:child_process';
import { randomBytes, webcrypto } from 'node:crypto';
import { writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROLES = ['super_admin', 'website_manager', 'reservation_manager', 'analytics_viewer'];
const ITER = 100_000; // must match PBKDF2_ITER in src/server/auth.ts (the Workers maximum)

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]?.startsWith('--') ? true : all[i + 1] ?? true]] : acc), []));
const die = (m) => { console.error(m); process.exit(1); };
const shared = args.shared === true;
const name = shared ? 'Staff (shared password)' : String(args.name ?? '').trim();
const email = shared ? 'admin' : String(args.email ?? '').trim().toLowerCase(); // 'admin' = SHARED_LOGIN in src/server/auth.ts
const role = shared ? 'super_admin' : String(args.role ?? 'super_admin');
const target = String(args.target ?? '');
if (!name || name === 'true' || name.length > 80) die('--name "Full Name" is required (max 80 characters).');
if (!shared && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) die('--email must be a valid email address.');
if (!ROLES.includes(role)) die(`--role must be one of ${ROLES.join(', ')}.`);
const TARGETS = {
  production: ['sbo-site', '--remote'],
  staging: ['sbo-site-staging', '--remote', '--env', 'preview'],
  local: ['sbo-site', '--local', ...(args['persist-to'] ? ['--persist-to', String(args['persist-to'])] : [])],
};
if (!TARGETS[target]) die('--target must be production, staging or local.');

// Unambiguous characters; four groups plus a digit so it always passes the password rules.
const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const raw = Array.from(randomBytes(16), (b) => abc[b % abc.length]).join('');
let password = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12)}7`;
if (shared) {
  // Same rules as passwordProblem() in src/server/auth.ts.
  password = process.env.SBO_ADMIN_PASSWORD ?? '';
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length;
  if (password.length < 12 || password.length > 200 || classes < 2) die('Set SBO_ADMIN_PASSWORD to at least 12 characters mixing letters with numbers or symbols.');
}

const salt = randomBytes(16);
const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
const bits = await webcrypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, key, 256);
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const now = Date.now();
const hash = q(Buffer.from(bits).toString('base64')), saltB64 = q(salt.toString('base64'));
const sql = shared
  ? `INSERT INTO users (email, name, role, pw_hash, pw_salt, pw_iter, must_change, created_at, updated_at)
VALUES (${q(email)}, ${q(name)}, 'super_admin', ${hash}, ${saltB64}, ${ITER}, 0, ${now}, ${now})
ON CONFLICT(email) DO UPDATE SET pw_hash = excluded.pw_hash, pw_salt = excluded.pw_salt, pw_iter = excluded.pw_iter, must_change = 0, active = 1, updated_at = excluded.updated_at;
DELETE FROM auth_sessions WHERE user_id = (SELECT id FROM users WHERE email = ${q(email)});
INSERT INTO audit_log (ts, user_id, user_name, action, target_type, target_id, detail)
VALUES (${now}, NULL, 'setup script', 'user.password_reset', 'user', ${q(email)}, ${q(JSON.stringify({ shared: true, via: 'scripts/admin-create-user.mjs' }))});
`
  : `INSERT INTO users (email, name, role, pw_hash, pw_salt, pw_iter, must_change, created_at, updated_at)
VALUES (${q(email)}, ${q(name)}, ${q(role)}, ${hash}, ${saltB64}, ${ITER}, 1, ${now}, ${now});
INSERT INTO audit_log (ts, user_id, user_name, action, target_type, target_id, detail)
VALUES (${now}, NULL, 'setup script', 'user.create', 'user', ${q(email)}, ${q(JSON.stringify({ role, via: 'scripts/admin-create-user.mjs' }))});
`;

const dir = mkdtempSync(join(tmpdir(), 'sbo-admin-'));
const file = join(dir, 'create-user.sql');
writeFileSync(file, sql);
const [db, ...flags] = TARGETS[target];
try {
  // Run the project's wrangler with node directly (no shell, so paths and names are never re-parsed).
  execFileSync(process.execPath, [join('node_modules', 'wrangler', 'bin', 'wrangler.js'), 'd1', 'execute', db, ...flags, '--file', file, '--yes'], { stdio: ['ignore', 'pipe', 'pipe'] });
} catch (e) {
  const out = String(e.stdout ?? '') + String(e.stderr ?? '');
  die(out.includes('UNIQUE') ? `A user with the email ${email} already exists.` : `Could not create the user:\n${out.slice(-2000)}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

if (shared) {
  console.log(`\nShared staff password set in ${target}. Sign in at /admin with the password only.\n`);
  process.exit(0);
}
console.log(`\nCreated ${role.replace('_', ' ')} "${name}" <${email}> in ${target}.`);
console.log(`Temporary password (shown once, not stored): ${password}`);
console.log('Sign in at /admin. You will be asked to choose your own password straight away.\n');
