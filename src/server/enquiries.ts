// Stored enquiries: written by the public form (POST /api/enquiry), managed in
// Admin → Reservations / Customer enquiries. An enquiry is a request, never a
// confirmed booking, until staff set status 'confirmed'.
import { nights, type Enquiry } from '../lib/enquiry';
import { HttpError, cleanText, isDate } from './http';
import type { Ctx } from './auth';
import { audit } from './auth';

export const STATUSES = ['new', 'contacted', 'pending', 'confirmed', 'completed', 'cancelled', 'rejected'] as const;
export type Status = (typeof STATUSES)[number];
export const KINDS = ['booking', 'contact'] as const;

/** Allowed status changes. Cancelled/rejected can be reopened; completed only follows confirmed. */
const NEXT: Record<Status, Status[]> = {
  new: ['contacted', 'pending', 'confirmed', 'cancelled', 'rejected'],
  contacted: ['pending', 'confirmed', 'cancelled', 'rejected', 'new'],
  pending: ['confirmed', 'contacted', 'cancelled', 'rejected'],
  confirmed: ['completed', 'pending', 'cancelled'],
  completed: ['confirmed'],
  cancelled: ['new', 'contacted', 'pending'],
  rejected: ['new', 'contacted'],
};
export const nextStatuses = (s: Status) => NEXT[s] ?? [];

export interface Attribution {
  visitorId?: string; sessionId?: string; source?: string; medium?: string; campaign?: string; landingPath?: string; referrerHost?: string;
}

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newRef() {
  const r = crypto.getRandomValues(new Uint8Array(6));
  return 'SBO-' + [...r].map((b) => REF_ALPHABET[b % REF_ALPHABET.length]).join('');
}

/** Stores a validated public enquiry. Idempotent on submissionId. */
export async function storeEnquiry(db: D1Database, e: Enquiry, submissionId: string | undefined, a: Attribution = {}) {
  if (submissionId) {
    const prior = await db.prepare('SELECT id, ref FROM enquiries WHERE submission_id = ?').bind(submissionId).first<{ id: number; ref: string }>();
    if (prior) return { ...prior, duplicate: true };
  }
  const now = Date.now();
  for (let attempt = 0; attempt < 4; attempt++) {
    const ref = newRef();
    try {
      const res = await db.prepare(
        `INSERT INTO enquiries (ref, submission_id, kind, status, locale, name, email, phone, check_in, check_out, nights, adults, children,
           children_ages, apartment, message, visitor_id, session_id, source, medium, campaign, landing_path, referrer_host, created_at, updated_at)
         VALUES (?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(ref, submissionId ?? null, e.kind, e.locale, e.name, e.email, e.phone ?? null, e.checkIn ?? null, e.checkOut ?? null,
        e.kind === 'booking' ? nights(e) ?? null : null, e.adults ?? null, e.children ?? null, e.childrenAges ?? null, e.apartment ?? null,
        e.message ?? null, a.visitorId ?? null, a.sessionId ?? null, a.source ?? null, a.medium ?? null, a.campaign ?? null,
        a.landingPath ?? null, a.referrerHost ?? null, now, now).run();
      const id = res.meta.last_row_id as number;
      const label = e.kind === 'booking' ? `New reservation enquiry ${ref}` + (e.checkIn ? ` · ${e.checkIn} → ${e.checkOut}` : '') : `New contact enquiry ${ref}`;
      await db.batch([
        db.prepare("INSERT INTO enquiry_events (enquiry_id, ts, type, to_status, body) VALUES (?, ?, 'created', 'new', ?)").bind(id, now, 'Submitted through the website'),
        db.prepare("INSERT INTO notifications (ts, kind, enquiry_id, text) VALUES (?, 'enquiry_new', ?, ?)").bind(now, id, label),
      ]);
      return { id, ref, duplicate: false };
    } catch (err) {
      const msg = String(err);
      if (msg.includes('submission_id')) {
        const prior = await db.prepare('SELECT id, ref FROM enquiries WHERE submission_id = ?').bind(submissionId).first<{ id: number; ref: string }>();
        if (prior) return { ...prior, duplicate: true };
      }
      if (!msg.includes('UNIQUE') || !msg.includes('ref')) throw err; // only a reference collision is retried
    }
  }
  throw new Error('ref_exhausted');
}

export async function setEmailStatus(db: D1Database, id: number, status: 'sent' | 'failed' | 'not_configured') {
  await db.prepare('UPDATE enquiries SET email_status = ? WHERE id = ?').bind(status, id).run();
}

// ---- admin queries ------------------------------------------------------------

export interface ListFilter {
  kind: 'booking' | 'contact'; status?: string; q?: string; apartment?: string; source?: string; assigned?: string;
  dateField: 'created' | 'stay'; from?: string; to?: string; sort: string; dir: 'asc' | 'desc';
}

const SORTS: Record<string, string> = {
  created: 'e.created_at', checkin: 'e.check_in', status: 'e.status', name: 'e.name COLLATE NOCASE', ref: 'e.ref', guests: '(COALESCE(e.adults,0)+COALESCE(e.children,0))',
};
import { cairoDay, dayStartMs } from './time';
export { dayStartMs };

export function parseFilter(url: URL, kind: 'booking' | 'contact'): ListFilter {
  const p = url.searchParams;
  const status = p.get('status') ?? '';
  return {
    kind,
    status: status && (STATUSES as readonly string[]).includes(status) ? status : status === 'open' ? 'open' : undefined,
    q: (p.get('q') ?? '').trim().slice(0, 100) || undefined,
    apartment: (p.get('apartment') ?? '').slice(0, 80) || undefined,
    source: (p.get('source') ?? '').slice(0, 80) || undefined,
    assigned: (p.get('assigned') ?? '').slice(0, 12) || undefined,
    dateField: p.get('dateField') === 'stay' ? 'stay' : 'created',
    from: isDate(p.get('from')) ? p.get('from')! : undefined,
    to: isDate(p.get('to')) ? p.get('to')! : undefined,
    sort: SORTS[p.get('sort') ?? ''] ? p.get('sort')! : 'created',
    dir: p.get('dir') === 'asc' ? 'asc' : 'desc',
  };
}

function where(f: ListFilter) {
  const w = ['e.deleted_at IS NULL', 'e.kind = ?'];
  const b: unknown[] = [f.kind];
  if (f.status === 'open') w.push("e.status IN ('new','contacted','pending')");
  else if (f.status) { w.push('e.status = ?'); b.push(f.status); }
  if (f.q) {
    const like = '%' + f.q.replace(/[%_]/g, '') + '%';
    w.push('(e.name LIKE ? OR e.email LIKE ? OR e.phone LIKE ? OR e.ref LIKE ? OR REPLACE(e.phone, \' \', \'\') LIKE ?)');
    b.push(like, like, like, like, '%' + f.q.replace(/[^0-9+]/g, '') + '%');
  }
  if (f.apartment === 'none') w.push('e.apartment IS NULL');
  else if (f.apartment) { w.push('e.apartment = ?'); b.push(f.apartment); }
  if (f.source === 'unknown') w.push('e.source IS NULL');
  else if (f.source) { w.push('e.source = ?'); b.push(f.source); }
  if (f.assigned === 'none') w.push('e.assigned_to IS NULL');
  else if (f.assigned && /^[0-9]+$/.test(f.assigned)) { w.push('e.assigned_to = ?'); b.push(Number(f.assigned)); }
  if (f.dateField === 'stay') {
    // Stays overlapping the range.
    if (f.from) { w.push('e.check_out >= ?'); b.push(f.from); }
    if (f.to) { w.push('e.check_in <= ?'); b.push(f.to); }
  } else {
    if (f.from) { w.push('e.created_at >= ?'); b.push(dayStartMs(f.from)); }
    if (f.to) { w.push('e.created_at < ?'); b.push(dayStartMs(f.to) + 86_400_000); }
  }
  return { sql: w.join(' AND '), binds: b };
}

const LIST_COLS = `e.id, e.ref, e.kind, e.status, e.locale, e.name, e.email, e.phone, e.check_in, e.check_out, e.nights, e.adults, e.children,
  e.apartment, substr(e.message, 1, 140) AS message, e.assigned_to, u.name AS assigned_name, e.source, e.medium, e.campaign, e.email_status,
  e.created_at, e.updated_at`;

export async function listEnquiries(db: D1Database, f: ListFilter, page: number, size: number) {
  const { sql, binds } = where(f);
  const order = `${SORTS[f.sort]} ${f.dir.toUpperCase()} NULLS LAST, e.id DESC`;
  const [rows, total] = await db.batch([
    db.prepare(`SELECT ${LIST_COLS} FROM enquiries e LEFT JOIN users u ON u.id = e.assigned_to WHERE ${sql} ORDER BY ${order} LIMIT ? OFFSET ?`)
      .bind(...binds, size, (page - 1) * size),
    db.prepare(`SELECT COUNT(*) AS n FROM enquiries e WHERE ${sql}`).bind(...binds),
  ]);
  return { rows: rows.results, total: (total.results[0] as { n: number }).n, page, size };
}

export async function exportRows(db: D1Database, f: ListFilter) {
  const { sql, binds } = where(f);
  const res = await db.prepare(
    `SELECT e.ref, e.kind, e.status, e.created_at, e.name, e.email, e.phone, e.check_in, e.check_out, e.nights, e.adults, e.children,
       e.children_ages, e.apartment, e.message, u.name AS assigned_name, e.source, e.medium, e.campaign, e.landing_path, e.locale
       FROM enquiries e LEFT JOIN users u ON u.id = e.assigned_to WHERE ${sql} ORDER BY ${SORTS[f.sort]} ${f.dir.toUpperCase()} NULLS LAST LIMIT 10000`,
  ).bind(...binds).all();
  return res.results as Record<string, unknown>[];
}

/** KPI counts for a period (by submission date) plus series for charts. */
export async function stats(db: D1Database, kind: 'booking' | 'contact', from: string, to: string) {
  const a = dayStartMs(from), b = dayStartMs(to) + 86_400_000;
  const [byStatus, byDay, byApt, bySource, allOpen] = await db.batch([
    db.prepare('SELECT status, COUNT(*) AS n FROM enquiries WHERE deleted_at IS NULL AND kind = ? AND created_at >= ? AND created_at < ? GROUP BY status').bind(kind, a, b),
    db.prepare('SELECT created_at FROM enquiries WHERE deleted_at IS NULL AND kind = ? AND created_at >= ? AND created_at < ?').bind(kind, a, b),
    db.prepare("SELECT COALESCE(apartment, 'none') AS k, COUNT(*) AS n FROM enquiries WHERE deleted_at IS NULL AND kind = ? AND created_at >= ? AND created_at < ? GROUP BY k ORDER BY n DESC").bind(kind, a, b),
    db.prepare("SELECT COALESCE(source, 'unknown') AS k, COUNT(*) AS n, SUM(status IN ('confirmed','completed')) AS confirmed FROM enquiries WHERE deleted_at IS NULL AND kind = ? AND created_at >= ? AND created_at < ? GROUP BY k ORDER BY n DESC").bind(kind, a, b),
    db.prepare("SELECT status, COUNT(*) AS n FROM enquiries WHERE deleted_at IS NULL AND kind = ? AND status IN ('new','contacted','pending') GROUP BY status").bind(kind),
  ]);
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;
  for (const r of byStatus.results as { status: Status; n: number }[]) counts[r.status] = r.n;
  const total = Object.values(counts).reduce((x, y) => x + y, 0);
  const won = counts.confirmed + counts.completed;
  return {
    total, counts,
    conversion: total ? won / total : null,
    openNow: Object.fromEntries((allOpen.results as { status: string; n: number }[]).map((r) => [r.status, r.n])),
    byDay: bucketDays(byDay.results as { created_at: number }[]), byApartment: byApt.results, bySource: bySource.results,
  };
}

/** Counts per Cairo calendar day. */
function bucketDays(rows: { created_at: number }[]) {
  const m = new Map<string, number>();
  for (const r of rows) { const d = cairoDay(r.created_at); m.set(d, (m.get(d) ?? 0) + 1); }
  return [...m].sort(([x], [y]) => (x < y ? -1 : 1)).map(([day, n]) => ({ day, n }));
}

/** Stays overlapping [from, to] (YYYY-MM-DD), for the calendar. No message text. */
export async function calendar(db: D1Database, from: string, to: string, statuses: string[]) {
  const st = statuses.filter((s) => (STATUSES as readonly string[]).includes(s));
  const inList = st.length ? `AND status IN (${st.map(() => '?').join(',')})` : '';
  const res = await db.prepare(
    `SELECT id, ref, status, name, check_in, check_out, nights, adults, children, apartment FROM enquiries
      WHERE deleted_at IS NULL AND kind = 'booking' AND check_in IS NOT NULL AND check_out >= ? AND check_in <= ? ${inList}
      ORDER BY check_in LIMIT 2000`,
  ).bind(from, to, ...st).all();
  return res.results;
}

export async function getEnquiry(db: D1Database, id: number) {
  const e = await db.prepare(`SELECT e.*, u.name AS assigned_name FROM enquiries e LEFT JOIN users u ON u.id = e.assigned_to WHERE e.id = ? AND e.deleted_at IS NULL`)
    .bind(id).first<Record<string, unknown> & { status: Status; updated_at: number; ref: string }>();
  if (!e) throw new HttpError(404, 'not_found');
  delete e.submission_id;
  const events = await db.prepare('SELECT id, ts, user_id, user_name, type, from_status, to_status, body, due_at FROM enquiry_events WHERE enquiry_id = ? ORDER BY ts, id')
    .bind(id).all();
  return { enquiry: e, events: events.results, next: nextStatuses(e.status) };
}

async function event(db: D1Database, ctx: Ctx, id: number, type: string, fields: { from?: string; to?: string; body?: string; dueAt?: number } = {}) {
  const now = Date.now();
  await db.batch([
    db.prepare('INSERT INTO enquiry_events (enquiry_id, ts, user_id, user_name, type, from_status, to_status, body, due_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, now, ctx.user.id, ctx.user.name, type, fields.from ?? null, fields.to ?? null, fields.body ?? null, fields.dueAt ?? null),
    db.prepare('UPDATE enquiries SET updated_at = ? WHERE id = ?').bind(now, id),
  ]);
}

/** Optimistic concurrency: the client sends the updated_at it last saw. */
async function load(db: D1Database, id: number, version: unknown) {
  const e = await db.prepare('SELECT id, ref, status, updated_at, kind FROM enquiries WHERE id = ? AND deleted_at IS NULL').bind(id)
    .first<{ id: number; ref: string; status: Status; updated_at: number; kind: string }>();
  if (!e) throw new HttpError(404, 'not_found');
  if (version !== undefined && Number(version) !== e.updated_at) throw new HttpError(409, 'stale');
  return e;
}

export async function changeStatus(db: D1Database, ctx: Ctx, id: number, body: Record<string, unknown>) {
  const e = await load(db, id, body.version);
  const to = body.to as Status;
  if (!nextStatuses(e.status).includes(to)) throw new HttpError(422, 'invalid_transition');
  const note = cleanText(body.note, 2000, true);
  const now = Date.now();
  await db.batch([
    db.prepare('UPDATE enquiries SET status = ?, updated_at = ? WHERE id = ?').bind(to, now, id),
    db.prepare("INSERT INTO enquiry_events (enquiry_id, ts, user_id, user_name, type, from_status, to_status, body) VALUES (?, ?, ?, ?, 'status', ?, ?, ?)")
      .bind(id, now, ctx.user.id, ctx.user.name, e.status, to, note || null),
    db.prepare("INSERT INTO notifications (ts, kind, enquiry_id, text) VALUES (?, 'enquiry_status', ?, ?)")
      .bind(now, id, `${e.ref}: ${e.status} → ${to} by ${ctx.user.name}`),
  ]);
  await audit(db, ctx.user, 'enquiry.status', { type: 'enquiry', id: e.ref }, { from: e.status, to }, ctx.ipHash);
}

export async function addNote(db: D1Database, ctx: Ctx, id: number, body: Record<string, unknown>) {
  const e = await load(db, id, undefined);
  const text = cleanText(body.body, 4000, true);
  if (!text) throw new HttpError(422, 'empty');
  await event(db, ctx, id, 'note', { body: text });
  await audit(db, ctx.user, 'enquiry.note', { type: 'enquiry', id: e.ref }, undefined, ctx.ipHash);
}

export async function assign(db: D1Database, ctx: Ctx, id: number, body: Record<string, unknown>) {
  const e = await load(db, id, undefined);
  const userId = body.userId === null ? null : Number(body.userId);
  let name = 'nobody';
  if (userId !== null) {
    const u = await db.prepare("SELECT name FROM users WHERE id = ? AND active = 1 AND role IN ('super_admin','reservation_manager')").bind(userId).first<{ name: string }>();
    if (!u) throw new HttpError(422, 'invalid_user');
    name = u.name;
  }
  await db.prepare('UPDATE enquiries SET assigned_to = ? WHERE id = ?').bind(userId, id).run();
  await event(db, ctx, id, 'assign', { body: `Assigned to ${name}` });
  await audit(db, ctx.user, 'enquiry.assign', { type: 'enquiry', id: e.ref }, { userId }, ctx.ipHash);
}

const CHANNELS = ['phone', 'whatsapp', 'email', 'in_person', 'other'];
export async function logContact(db: D1Database, ctx: Ctx, id: number, body: Record<string, unknown>) {
  const e = await load(db, id, undefined);
  const channel = String(body.channel);
  if (!CHANNELS.includes(channel)) throw new HttpError(422, 'invalid_channel');
  const note = cleanText(body.note, 2000, true);
  await event(db, ctx, id, 'contact', { body: `[${channel}] ${note ?? ''}`.trim() });
  await audit(db, ctx.user, 'enquiry.contact', { type: 'enquiry', id: e.ref }, { channel }, ctx.ipHash);
}

export async function addFollowup(db: D1Database, ctx: Ctx, id: number, body: Record<string, unknown>) {
  const e = await load(db, id, undefined);
  const text = cleanText(body.body, 500, true);
  const due = Number(body.dueAt);
  if (!text || !Number.isFinite(due) || due < Date.now() - 86_400_000 || due > Date.now() + 400 * 86_400_000) throw new HttpError(422, 'invalid');
  await event(db, ctx, id, 'followup', { body: text, dueAt: due });
  await audit(db, ctx.user, 'enquiry.followup', { type: 'enquiry', id: e.ref }, undefined, ctx.ipHash);
}

export async function completeFollowup(db: D1Database, ctx: Ctx, id: number, eventId: number) {
  const e = await load(db, id, undefined);
  const f = await db.prepare("SELECT id, body FROM enquiry_events WHERE id = ? AND enquiry_id = ? AND type = 'followup'").bind(eventId, id).first<{ id: number; body: string }>();
  if (!f) throw new HttpError(404, 'not_found');
  const done = await db.prepare("SELECT 1 FROM enquiry_events WHERE enquiry_id = ? AND type = 'followup_done' AND body = ?").bind(id, String(eventId)).first();
  if (done) return;
  await event(db, ctx, id, 'followup_done', { body: String(eventId) });
  await audit(db, ctx.user, 'enquiry.followup_done', { type: 'enquiry', id: e.ref }, undefined, ctx.ipHash);
}

/** Open follow-ups across all enquiries (for the overview), soonest first. */
export async function openFollowups(db: D1Database, limit = 20) {
  const res = await db.prepare(
    `SELECT f.id, f.enquiry_id, f.body, f.due_at, f.user_name, e.ref, e.name FROM enquiry_events f JOIN enquiries e ON e.id = f.enquiry_id
      WHERE f.type = 'followup' AND e.deleted_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM enquiry_events d WHERE d.enquiry_id = f.enquiry_id AND d.type = 'followup_done' AND d.body = CAST(f.id AS TEXT))
      ORDER BY f.due_at LIMIT ?`,
  ).bind(limit).all();
  return res.results;
}

/** Staff edits of the guest's details (typos, changed dates). Every change is recorded. */
export async function editEnquiry(db: D1Database, ctx: Ctx, id: number, body: Record<string, unknown>) {
  const e = await load(db, id, body.version);
  const cur = await db.prepare('SELECT name, email, phone, check_in, check_out, adults, children, children_ages, apartment, message FROM enquiries WHERE id = ?')
    .bind(id).first<Record<string, unknown>>();
  const next: Record<string, unknown> = {};
  const f = (body.fields ?? {}) as Record<string, unknown>;
  if ('name' in f) { const v = cleanText(f.name, 120); if (!v) throw new HttpError(422, 'name'); next.name = v; }
  if ('email' in f) { const v = cleanText(f.email, 254); if (!v || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new HttpError(422, 'email'); next.email = v; }
  if ('phone' in f) next.phone = cleanText(f.phone, 32) || null;
  if ('check_in' in f) { if (f.check_in !== null && !isDate(f.check_in)) throw new HttpError(422, 'check_in'); next.check_in = f.check_in; }
  if ('check_out' in f) { if (f.check_out !== null && !isDate(f.check_out)) throw new HttpError(422, 'check_out'); next.check_out = f.check_out; }
  for (const k of ['adults', 'children'] as const) {
    if (k in f) { const n = f[k] === null ? null : Number(f[k]); if (n !== null && (!Number.isInteger(n) || n < 0 || n > 30)) throw new HttpError(422, k); next[k] = n; }
  }
  if ('children_ages' in f) next.children_ages = cleanText(f.children_ages, 60) || null;
  if ('apartment' in f) next.apartment = f.apartment === null ? null : cleanText(f.apartment, 80) || null;
  if ('message' in f) next.message = cleanText(f.message, 2000, true) || null;
  const ci = (next.check_in ?? cur!.check_in) as string | null, co = (next.check_out ?? cur!.check_out) as string | null;
  if (ci && co && co <= ci) throw new HttpError(422, 'check_out');
  const changed = Object.keys(next).filter((k) => next[k] !== cur![k]);
  if (!changed.length) return;
  if (ci && co) next.nights = Math.round((Date.parse(co) - Date.parse(ci)) / 86_400_000);
  const keys = Object.keys(next);
  const now = Date.now();
  await db.prepare(`UPDATE enquiries SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).bind(...keys.map((k) => next[k]), now, id).run();
  // The history records which fields changed and their previous values, so mistakes can be undone.
  const diff = Object.fromEntries(changed.map((k) => [k, { from: cur![k], to: next[k] }]));
  await db.prepare("INSERT INTO enquiry_events (enquiry_id, ts, user_id, user_name, type, body) VALUES (?, ?, ?, ?, 'edit', ?)")
    .bind(id, now, ctx.user.id, ctx.user.name, JSON.stringify(diff)).run();
  await audit(db, ctx.user, 'enquiry.edit', { type: 'enquiry', id: e.ref }, { fields: changed }, ctx.ipHash);
}

/** Permanent erasure (data-protection requests). Super Admin only; audit keeps the reference, not the data. */
export async function eraseEnquiry(db: D1Database, ctx: Ctx, id: number) {
  const e = await load(db, id, undefined);
  await db.batch([
    db.prepare('DELETE FROM notifications WHERE enquiry_id = ?').bind(id),
    db.prepare('DELETE FROM enquiry_events WHERE enquiry_id = ?').bind(id),
    db.prepare('DELETE FROM enquiries WHERE id = ?').bind(id),
  ]);
  await audit(db, ctx.user, 'enquiry.erase', { type: 'enquiry', id: e.ref }, undefined, ctx.ipHash);
}

export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return 'no rows\r\n';
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // spreadsheet formula injection
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n') + '\r\n';
}
