// Admin authentication: PBKDF2 password hashing, server-side sessions in D1,
// sign-in lockout, CSRF tokens, roles/permissions and the audit log.
import { HttpError, ipHash, randomToken, sha256Hex, sameOrigin } from './http';

export type Role = 'super_admin' | 'website_manager' | 'reservation_manager' | 'analytics_viewer';
export const ROLES: Role[] = ['super_admin', 'website_manager', 'reservation_manager', 'analytics_viewer'];

/** Every permission the server checks. The client only uses this list to hide navigation. */
export type Perm =
  | 'reservations.view' | 'reservations.edit' | 'reservations.export' | 'reservations.delete'
  | 'content.edit' | 'media.edit'
  | 'analytics.view' | 'analytics.journeys.linked'
  | 'users.manage' | 'settings.manage' | 'audit.view';

const PERMS: Record<Role, Perm[]> = {
  super_admin: ['reservations.view', 'reservations.edit', 'reservations.export', 'reservations.delete', 'content.edit', 'media.edit',
    'analytics.view', 'analytics.journeys.linked', 'users.manage', 'settings.manage', 'audit.view'],
  website_manager: ['content.edit', 'media.edit', 'analytics.view'],
  reservation_manager: ['reservations.view', 'reservations.edit', 'reservations.export', 'analytics.journeys.linked'],
  analytics_viewer: ['analytics.view'],
};
export const permsFor = (role: Role): Perm[] => PERMS[role] ?? [];

// Cloudflare Workers caps PBKDF2 at 100,000 iterations; the count is stored per user so it can rise later.
export const PBKDF2_ITER = 100_000;
const COOKIE = '__Host-sbo_admin';
const IDLE_MS = 30 * 60_000;            // signed out after 30 minutes without activity
const ABSOLUTE_MS = 12 * 3_600_000;     // and after 12 hours regardless
const TOUCH_MS = 60_000;                // last_seen_at is written at most once a minute
const LOCK_WINDOW_MS = 15 * 60_000;
const MAX_FAILS_ACCOUNT = 5;            // per account per 15 minutes
const MAX_FAILS_IP = 20;                // per IP per 15 minutes

export interface User {
  id: number; email: string; name: string; role: Role; active: number; must_change: number;
  notif_seen_id: number; last_login_at: number | null;
}
export interface Ctx { user: User; perms: Set<Perm>; csrf: string; tokenHash: string; ipHash: string }

const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function hashPassword(password: string, saltB64?: string, iter = PBKDF2_ITER) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
  return { hash: b64(bits), salt: b64(salt), iter };
}

/** Constant-time comparison of two equal-length strings. */
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Password rules: 12+ characters, not just one character class, not the email. */
/** Login name of the shared staff account: signing in with only a password uses it. */
export const SHARED_LOGIN = 'admin';

export function passwordProblem(pw: unknown, email = ''): string | null {
  if (typeof pw !== 'string') return 'required';
  if (pw.length < 12) return 'too_short';
  if (pw.length > 200) return 'too_long';
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  if (classes < 2) return 'too_simple';
  if (email.includes('@') && pw.toLowerCase().includes(email.split('@')[0].toLowerCase())) return 'contains_email';
  return null;
}

// ---- audit -----------------------------------------------------------------

export async function audit(db: D1Database, who: { id?: number; name?: string } | null, action: string,
  target?: { type: string; id: string | number }, detail?: Record<string, unknown>, ip?: string) {
  await db.prepare('INSERT INTO audit_log (ts, user_id, user_name, action, target_type, target_id, detail, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(Date.now(), who?.id ?? null, who?.name ?? null, action, target?.type ?? null, target ? String(target.id) : null,
      detail ? JSON.stringify(detail).slice(0, 2000) : null, ip ?? null)
    .run();
}

// ---- sign-in ----------------------------------------------------------------

async function failures(db: D1Database, key: string, since: number) {
  const row = await db.prepare('SELECT COUNT(*) AS n FROM login_attempts WHERE key = ? AND ts > ?').bind(key, since).first<{ n: number }>();
  return row?.n ?? 0;
}

// A real hash to compare against when the account does not exist, so timing does not reveal valid emails.
let dummy: { hash: string; salt: string } | undefined;

export async function login(db: D1Database, request: Request, emailRaw: unknown, password: unknown) {
  if (typeof emailRaw !== 'string' || typeof password !== 'string' || emailRaw.length > 254 || password.length > 200) {
    throw new HttpError(400, 'bad_request');
  }
  const email = emailRaw.trim().toLowerCase();
  const ip = await ipHash(request);
  const acctKey = 'acct:' + (await sha256Hex('sbo-acct:' + email, 12));
  const since = Date.now() - LOCK_WINDOW_MS;
  if ((await failures(db, 'ip:' + ip, since)) >= MAX_FAILS_IP || (await failures(db, acctKey, since)) >= MAX_FAILS_ACCOUNT) {
    await audit(db, null, 'login_locked', undefined, undefined, ip);
    throw new HttpError(429, 'locked', { retryAfterMinutes: 15 });
  }

  const user = await db.prepare('SELECT * FROM users WHERE email = ?').bind(email).first<User & { pw_hash: string; pw_salt: string; pw_iter: number }>();
  dummy ??= await hashPassword('not-a-real-password-x');
  const h = await hashPassword(password, user?.pw_salt ?? dummy.salt, user?.pw_iter ?? PBKDF2_ITER);
  const ok = !!user && user.active === 1 && safeEqual(h.hash, user.pw_hash);
  if (!ok) {
    const now = Date.now();
    await db.batch([
      db.prepare('INSERT INTO login_attempts (key, ts) VALUES (?, ?)').bind('ip:' + ip, now),
      db.prepare('INSERT INTO login_attempts (key, ts) VALUES (?, ?)').bind(acctKey, now),
      db.prepare('DELETE FROM login_attempts WHERE ts < ?').bind(now - 24 * 3_600_000),
    ]);
    await audit(db, user ? { id: user.id, name: user.name } : null, 'login_failed', undefined, { reason: !user ? 'unknown' : user.active ? 'password' : 'inactive' }, ip);
    throw new HttpError(401, 'invalid_credentials');
  }

  const token = randomToken(32);
  const csrf = randomToken(24);
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  const ua = (request.headers.get('user-agent') ?? '').slice(0, 200);
  await db.batch([
    db.prepare('INSERT INTO auth_sessions (token_hash, user_id, csrf, created_at, last_seen_at, expires_at, ip_hash, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(tokenHash, user.id, csrf, now, now, now + ABSOLUTE_MS, ip, ua),
    db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(now, user.id),
    db.prepare('DELETE FROM login_attempts WHERE key = ?').bind(acctKey),
    db.prepare('DELETE FROM auth_sessions WHERE expires_at < ? OR last_seen_at < ?').bind(now, now - IDLE_MS),
  ]);
  await audit(db, user, 'login', undefined, undefined, ip);
  return { cookie: sessionCookie(token, ABSOLUTE_MS / 1000), user, csrf };
}

export const sessionCookie = (token: string, maxAge: number) =>
  `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

function readCookie(request: Request): string | null {
  const header = request.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return v.join('=') || null;
  }
  return null;
}

/** Resolves the signed-in user, or throws 401. State-changing methods also need CSRF + same origin. */
export async function authenticate(db: D1Database, request: Request): Promise<Ctx> {
  const token = readCookie(request);
  if (!token || token.length > 100) throw new HttpError(401, 'unauthenticated');
  const tokenHash = await sha256Hex(token);
  const row = await db.prepare(
    `SELECT s.csrf, s.last_seen_at, s.expires_at, u.id, u.email, u.name, u.role, u.active, u.must_change, u.notif_seen_id, u.last_login_at
       FROM auth_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`,
  ).bind(tokenHash).first<User & { csrf: string; last_seen_at: number; expires_at: number }>();
  const now = Date.now();
  if (!row || row.active !== 1 || row.expires_at < now || row.last_seen_at < now - IDLE_MS) {
    if (row) await db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').bind(tokenHash).run();
    throw new HttpError(401, 'unauthenticated');
  }
  if (!['GET', 'HEAD'].includes(request.method)) {
    if (!sameOrigin(request, true)) throw new HttpError(403, 'forbidden_origin');
    const sent = request.headers.get('x-csrf') ?? '';
    if (!safeEqual(sent, row.csrf)) throw new HttpError(403, 'csrf');
  }
  if (now - row.last_seen_at > TOUCH_MS) {
    await db.prepare('UPDATE auth_sessions SET last_seen_at = ? WHERE token_hash = ?').bind(now, tokenHash).run();
  }
  const user: User = { id: row.id, email: row.email, name: row.name, role: row.role, active: row.active, must_change: row.must_change, notif_seen_id: row.notif_seen_id, last_login_at: row.last_login_at };
  return { user, perms: new Set(permsFor(user.role)), csrf: row.csrf, tokenHash, ipHash: await ipHash(request) };
}

export function need(ctx: Ctx, perm: Perm) {
  if (!ctx.perms.has(perm)) throw new HttpError(403, 'forbidden');
}

export async function logout(db: D1Database, ctx: Ctx) {
  await db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').bind(ctx.tokenHash).run();
  await audit(db, ctx.user, 'logout', undefined, undefined, ctx.ipHash);
}

/** Ends every session of a user except (optionally) the current one. */
export async function endSessions(db: D1Database, userId: number, keepTokenHash?: string) {
  await db.prepare('DELETE FROM auth_sessions WHERE user_id = ? AND token_hash != ?').bind(userId, keepTokenHash ?? '').run();
}
