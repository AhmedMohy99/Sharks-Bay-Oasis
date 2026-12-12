// /api/admin/* router. Every route except /login authenticates the session and
// checks a permission on the server; the admin UI hiding a button is never the control.
import { HttpError, json, log, readJson, cleanText, intParam, isDate, sameOrigin } from './http';
import {
  ROLES, audit, authenticate, clearCookie, endSessions, hashPassword, login, logout, need, passwordProblem, permsFor,
  type Ctx, type Role,
  SHARED_LOGIN,
} from './auth';
import * as enq from './enquiries';
import { getSettings, saveSettings, maintenance, SETTINGS } from './settings';
import { cairoToday } from './time';

import { on, ok, routes, type AdminEnv, type Handler } from './router';
import './admin-media';
import './admin-cms';
import './admin-analytics';

export type { AdminEnv };
const kindOf = (url: URL) => (url.searchParams.get('kind') === 'contact' ? 'contact' : 'booking') as 'booking' | 'contact';

// ---- session / me -------------------------------------------------------------

on('GET', '/me', async (ctx, _r, _u, _p, db) => {
  const unread = ctx.perms.has('reservations.view')
    ? (await db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE id > ?').bind(ctx.user.notif_seen_id).first<{ n: number }>())?.n ?? 0
    : 0;
  return ok({ user: { id: ctx.user.id, name: ctx.user.name, email: ctx.user.email, role: ctx.user.role, mustChange: !!ctx.user.must_change },
    perms: [...ctx.perms], csrf: ctx.csrf, unread });
});

on('POST', '/logout', async (ctx, _r, _u, _p, db) => {
  await logout(db, ctx);
  return json(200, { ok: true }, { 'set-cookie': clearCookie() });
});

on('POST', '/me/password', async (ctx, req, _u, _p, db) => {
  const b = await readJson(req);
  const row = await db.prepare('SELECT pw_hash, pw_salt, pw_iter FROM users WHERE id = ?').bind(ctx.user.id).first<{ pw_hash: string; pw_salt: string; pw_iter: number }>();
  const cur = await hashPassword(String(b.current ?? ''), row!.pw_salt, row!.pw_iter);
  if (cur.hash !== row!.pw_hash) throw new HttpError(422, 'wrong_password');
  const problem = passwordProblem(b.next, ctx.user.email);
  if (problem) throw new HttpError(422, 'weak_password', { problem });
  const h = await hashPassword(String(b.next));
  await db.prepare('UPDATE users SET pw_hash = ?, pw_salt = ?, pw_iter = ?, must_change = 0, updated_at = ? WHERE id = ?')
    .bind(h.hash, h.salt, h.iter, Date.now(), ctx.user.id).run();
  await endSessions(db, ctx.user.id, ctx.tokenHash); // sign out other devices
  await audit(db, ctx.user, 'user.password_changed', { type: 'user', id: ctx.user.id }, undefined, ctx.ipHash);
  return ok();
});

// ---- overview & notifications -----------------------------------------------------

on('GET', '/overview', async (ctx, _r, _u, _p, db) => {
  await maintenance(db).catch((e) => log('error', 'maintenance_failed', { type: e?.name }));
  const out: Record<string, unknown> = {};
  if (ctx.perms.has('reservations.view')) {
    const from = cairoToday(-29), to = cairoToday();
    out.reservations = await enq.stats(db, 'booking', from, to);
    out.contacts = await enq.stats(db, 'contact', from, to);
    out.followups = await enq.openFollowups(db, 10);
    const today = cairoToday();
    out.arrivals = (await db.prepare(
      "SELECT id, ref, name, check_in, check_out, status, apartment FROM enquiries WHERE deleted_at IS NULL AND kind = 'booking' AND status IN ('confirmed','pending') AND check_in >= ? AND check_in <= ? ORDER BY check_in LIMIT 10",
    ).bind(today, cairoToday(14)).all()).results;
    out.recent = (await db.prepare(
      "SELECT id, ref, kind, name, status, check_in, check_out, created_at FROM enquiries WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 8",
    ).all()).results;
    out.range = { from, to };
  }
  return ok(out);
});

on('GET', '/notifications', async (ctx, _r, _u, _p, db) => {
  need(ctx, 'reservations.view');
  const items = await db.prepare('SELECT n.id, n.ts, n.kind, n.enquiry_id, n.text, e.kind AS enquiry_kind FROM notifications n LEFT JOIN enquiries e ON e.id = n.enquiry_id ORDER BY n.id DESC LIMIT 40').all();
  return ok({ items: items.results, seen: ctx.user.notif_seen_id });
});

on('POST', '/notifications/seen', async (ctx, req, _u, _p, db) => {
  need(ctx, 'reservations.view');
  const b = await readJson(req);
  const id = Number(b.id);
  if (!Number.isInteger(id) || id < 0) throw new HttpError(400, 'bad_request');
  await db.prepare('UPDATE users SET notif_seen_id = MAX(notif_seen_id, ?) WHERE id = ?').bind(id, ctx.user.id).run();
  return ok();
});

// ---- enquiries ------------------------------------------------------------------

on('GET', '/enquiries', async (ctx, _r, url, _p, db) => {
  need(ctx, 'reservations.view');
  const f = enq.parseFilter(url, kindOf(url));
  const page = intParam(url.searchParams.get('page'), 1, 10_000, 1);
  const size = intParam(url.searchParams.get('size'), 10, 100, 25);
  return ok(await enq.listEnquiries(db, f, page, size));
});

on('GET', '/enquiries/stats', async (ctx, _r, url, _p, db) => {
  need(ctx, 'reservations.view');
  const from = isDate(url.searchParams.get('from')) ? url.searchParams.get('from')! : cairoToday(-29);
  const to = isDate(url.searchParams.get('to')) ? url.searchParams.get('to')! : cairoToday();
  if (from > to) throw new HttpError(422, 'invalid_range');
  return ok({ from, to, ...(await enq.stats(db, kindOf(url), from, to)) });
});

on('GET', '/enquiries/calendar', async (ctx, _r, url, _p, db) => {
  need(ctx, 'reservations.view');
  const from = url.searchParams.get('from'), to = url.searchParams.get('to');
  if (!isDate(from) || !isDate(to) || from > to || Date.parse(to) - Date.parse(from) > 62 * 86_400_000) throw new HttpError(422, 'invalid_range');
  const statuses = (url.searchParams.get('status') ?? '').split(',').filter(Boolean);
  return ok({ items: await enq.calendar(db, from, to, statuses) });
});

on('GET', '/enquiries/export', async (ctx, req, url, _p, db) => {
  need(ctx, 'reservations.export');
  const f = enq.parseFilter(url, kindOf(url));
  const rows = await enq.exportRows(db, f);
  const created = rows.map((r) => ({ ...r, created_at: new Date(Number(r.created_at)).toISOString() }));
  await audit(db, ctx.user, 'enquiry.export', { type: 'enquiries', id: f.kind }, { rows: rows.length, filter: { ...f, q: f.q ? '(search)' : undefined } }, ctx.ipHash);
  const name = `sharks-bay-${f.kind === 'booking' ? 'reservations' : 'enquiries'}-${cairoToday()}.csv`;
  return new Response(String.fromCharCode(0xfeff) + enq.toCsv(created), {
    headers: {
      'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${name}"`,
      'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
    },
  });
});

on('GET', '/enquiries/:id', async (ctx, _r, _u, [id], db) => {
  need(ctx, 'reservations.view');
  const data = await detail(db, ctx, Number(id));
  await audit(db, ctx.user, 'enquiry.view', { type: 'enquiry', id: data.enquiry.ref }, undefined, ctx.ipHash);
  return ok(data);
});

/** The enquiry plus what the detail screen needs (assignable staff, whether this user may erase). */
async function detail(db: D1Database, ctx: Ctx, id: number) {
  const data = await enq.getEnquiry(db, id);
  const staff = await db.prepare("SELECT id, name FROM users WHERE active = 1 AND role IN ('super_admin','reservation_manager') ORDER BY name").all();
  return { ...data, staff: staff.results, canDelete: ctx.perms.has('reservations.delete') };
}

const mutate = (fn: (db: D1Database, ctx: Ctx, id: number, body: Record<string, unknown>) => Promise<unknown>): Handler =>
  async (ctx, req, _u, [id], db) => {
    need(ctx, 'reservations.edit');
    await fn(db, ctx, Number(id), await readJson(req));
    return ok(await detail(db, ctx, Number(id)));
  };
on('PATCH', '/enquiries/:id', mutate(enq.editEnquiry));
on('POST', '/enquiries/:id/status', mutate(enq.changeStatus));
on('POST', '/enquiries/:id/notes', mutate(enq.addNote));
on('POST', '/enquiries/:id/assign', mutate(enq.assign));
on('POST', '/enquiries/:id/contact', mutate(enq.logContact));
on('POST', '/enquiries/:id/followups', mutate(enq.addFollowup));
on('POST', '/enquiries/:id/followups/:fid/done', async (ctx, _req, _u, [id, fid], db) => {
  need(ctx, 'reservations.edit');
  await enq.completeFollowup(db, ctx, Number(id), Number(fid));
  return ok(await detail(db, ctx, Number(id)));
});
on('DELETE', '/enquiries/:id', async (ctx, _r, _u, [id], db) => {
  need(ctx, 'reservations.delete');
  await enq.eraseEnquiry(db, ctx, Number(id));
  return ok();
});

// ---- users ------------------------------------------------------------------------

const USER_COLS = 'id, email, name, role, active, must_change, created_at, last_login_at';

async function superAdminsLeft(db: D1Database, exceptId: number) {
  const r = await db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'super_admin' AND active = 1 AND id != ?").bind(exceptId).first<{ n: number }>();
  return r?.n ?? 0;
}

on('GET', '/users', async (ctx, _r, _u, _p, db) => {
  need(ctx, 'users.manage');
  const users = await db.prepare(`SELECT ${USER_COLS} FROM users ORDER BY active DESC, name`).all();
  return ok({ users: users.results, roles: ROLES.map((r) => ({ id: r, perms: permsFor(r) })) });
});

on('POST', '/users', async (ctx, req, _u, _p, db) => {
  need(ctx, 'users.manage');
  const b = await readJson(req);
  const email = cleanText(b.email, 254)?.toLowerCase();
  const name = cleanText(b.name, 80);
  const role = b.role as Role;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(422, 'invalid', { field: 'email' });
  if (!name) throw new HttpError(422, 'invalid', { field: 'name' });
  if (!ROLES.includes(role)) throw new HttpError(422, 'invalid', { field: 'role' });
  const problem = passwordProblem(b.password, email);
  if (problem) throw new HttpError(422, 'weak_password', { problem });
  const h = await hashPassword(String(b.password));
  const now = Date.now();
  try {
    const r = await db.prepare('INSERT INTO users (email, name, role, pw_hash, pw_salt, pw_iter, must_change, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)')
      .bind(email, name, role, h.hash, h.salt, h.iter, now, now).run();
    await audit(db, ctx.user, 'user.create', { type: 'user', id: r.meta.last_row_id as number }, { role }, ctx.ipHash);
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw new HttpError(409, 'email_taken');
    throw e;
  }
  return ok();
});

on('PATCH', '/users/:id', async (ctx, req, _u, [idS], db) => {
  need(ctx, 'users.manage');
  const id = Number(idS);
  const b = await readJson(req);
  const target = await db.prepare(`SELECT ${USER_COLS} FROM users WHERE id = ?`).bind(id).first<{ role: Role; active: number; name: string }>();
  if (!target) throw new HttpError(404, 'not_found');
  const sets: string[] = [], vals: unknown[] = [], changes: Record<string, unknown> = {};
  if ('name' in b) { const n = cleanText(b.name, 80); if (!n) throw new HttpError(422, 'invalid', { field: 'name' }); sets.push('name = ?'); vals.push(n); changes.name = true; }
  if ('role' in b) { if (!ROLES.includes(b.role as Role)) throw new HttpError(422, 'invalid', { field: 'role' }); sets.push('role = ?'); vals.push(b.role); changes.role = b.role; }
  if ('active' in b) { if (typeof b.active !== 'boolean') throw new HttpError(422, 'invalid', { field: 'active' }); sets.push('active = ?'); vals.push(b.active ? 1 : 0); changes.active = b.active; }
  if (!sets.length) return ok();
  // Never lock everyone out: the last active Super Admin cannot be demoted or deactivated.
  const losesSuper = target.role === 'super_admin' && target.active === 1 && ((changes.role && changes.role !== 'super_admin') || changes.active === false);
  if (losesSuper && (await superAdminsLeft(db, id)) === 0) throw new HttpError(422, 'last_super_admin');
  if (id === ctx.user.id && (changes.active === false || (changes.role && changes.role !== ctx.user.role))) throw new HttpError(422, 'cannot_change_self');
  await db.prepare(`UPDATE users SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`).bind(...vals, Date.now(), id).run();
  if (changes.active === false || changes.role) await endSessions(db, id);
  await audit(db, ctx.user, 'user.update', { type: 'user', id }, changes, ctx.ipHash);
  return ok();
});

on('POST', '/users/:id/password', async (ctx, req, _u, [idS], db) => {
  need(ctx, 'users.manage');
  const id = Number(idS);
  const b = await readJson(req);
  const target = await db.prepare('SELECT email FROM users WHERE id = ?').bind(id).first<{ email: string }>();
  if (!target) throw new HttpError(404, 'not_found');
  const problem = passwordProblem(b.password, target.email);
  if (problem) throw new HttpError(422, 'weak_password', { problem });
  const h = await hashPassword(String(b.password));
  await db.prepare('UPDATE users SET pw_hash = ?, pw_salt = ?, pw_iter = ?, must_change = 1, updated_at = ? WHERE id = ?').bind(h.hash, h.salt, h.iter, Date.now(), id).run();
  await endSessions(db, id);
  await audit(db, ctx.user, 'user.password_reset', { type: 'user', id }, undefined, ctx.ipHash);
  return ok();
});

// ---- settings & audit ---------------------------------------------------------------

on('GET', '/settings', async (ctx, _r, _u, _p, db) => {
  need(ctx, 'settings.manage');
  return ok({ values: await getSettings(db), labels: Object.fromEntries(Object.entries(SETTINGS).map(([k, d]) => [k, d.label])) });
});

on('PUT', '/settings', async (ctx, req, _u, _p, db) => {
  need(ctx, 'settings.manage');
  const b = await readJson(req);
  const keys = await saveSettings(db, ctx.user.id, (b.values ?? {}) as Record<string, unknown>);
  await audit(db, ctx.user, 'settings.update', { type: 'settings', id: 'site' }, Object.fromEntries(keys.map((k) => [k, (b.values as Record<string, unknown>)[k]])), ctx.ipHash);
  return ok({ values: await getSettings(db) });
});

on('GET', '/audit', async (ctx, _r, url, _p, db) => {
  need(ctx, 'audit.view');
  const page = intParam(url.searchParams.get('page'), 1, 10_000, 1);
  const size = 50;
  const w: string[] = ['1 = 1'], b: unknown[] = [];
  const action = (url.searchParams.get('action') ?? '').slice(0, 40);
  if (action) { w.push('action LIKE ?'); b.push(action.replace(/[%_]/g, '') + '%'); }
  const user = url.searchParams.get('user');
  if (user && /^[0-9]+$/.test(user)) { w.push('user_id = ?'); b.push(Number(user)); }
  const [rows, total] = await db.batch([
    db.prepare(`SELECT id, ts, user_id, user_name, action, target_type, target_id, detail FROM audit_log WHERE ${w.join(' AND ')} ORDER BY id DESC LIMIT ? OFFSET ?`).bind(...b, size, (page - 1) * size),
    db.prepare(`SELECT COUNT(*) AS n FROM audit_log WHERE ${w.join(' AND ')}`).bind(...b),
  ]);
  return ok({ rows: rows.results, total: (total.results[0] as { n: number }).n, page, size });
});

// ---- entry point ------------------------------------------------------------------------

export async function handleAdmin(request: Request, env: AdminEnv): Promise<Response> {
  try {
    if (!env.DB) throw new HttpError(503, 'not_configured');
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api\/admin/, '') || '/';

    if (path === '/login') {
      if (request.method !== 'POST') return json(405, { ok: false, error: 'method_not_allowed' }, { allow: 'POST' });
      if (!sameOrigin(request, true)) throw new HttpError(403, 'forbidden_origin');
      const b = await readJson(request, 4096);
      // No email means the shared staff account (password-only sign-in).
      const email = typeof b.email === 'string' && b.email.trim() ? b.email : SHARED_LOGIN;
      const { cookie, user, csrf } = await login(env.DB, request, email, b.password);
      return json(200, { ok: true, user: { id: user.id, name: user.name, role: user.role, mustChange: !!user.must_change }, csrf }, { 'set-cookie': cookie });
    }

    const route = routes.find((r) => r.method === request.method && r.pattern.test(path));
    if (!route) {
      const exists = routes.some((r) => r.pattern.test(path));
      throw exists ? new HttpError(405, 'method_not_allowed') : new HttpError(404, 'not_found');
    }
    const ctx = await authenticate(env.DB, request);
    // An account with a temporary password may only change it (or sign out).
    if (ctx.user.must_change && !['/me', '/me/password', '/logout'].includes(path)) throw new HttpError(403, 'must_change_password');
    const params = path.match(route.pattern)!.slice(1);
    return await route.handler(ctx, request, url, params, env.DB, env);
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { ok: false, error: err.code, ...err.extra });
    log('error', 'admin_unhandled', { type: err instanceof Error ? err.name : typeof err, msg: err instanceof Error ? err.message.slice(0, 120) : '' });
    return json(500, { ok: false, error: 'server_error' });
  }
}
