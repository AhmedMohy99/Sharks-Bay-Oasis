// Admin → Visitor analytics, User journeys, Heatmaps, Sessions & live visitors, Reports.
// Everything is computed from first-party data recorded with the visitor's consent
// (src/server/analytics.ts). Definitions are documented in docs/analytics.md.
import { HttpError, isDate, intParam } from './http';
import { audit, need, type Ctx } from './auth';
import { on, ok } from './router';
import { getSettings } from './settings';
import { cairoDay, cairoToday, dayStartMs, TZ } from './time';
import { toCsv } from './enquiries';

// A bounced session: one page view, under 10 s of engaged time, no booking button click, no enquiry.
const BOUNCE = '(s.pageviews <= 1 AND s.engaged_ms < 10000 AND s.cta_clicks = 0 AND s.converted = 0)';
const DAY = 86_400_000;
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);

interface Range { from: string; to: string; start: number; end: number; days: number; prev: { from: string; to: string; start: number; end: number } }

function rangeOf(url: URL): Range {
  let from = url.searchParams.get('from'), to = url.searchParams.get('to');
  if (!isDate(from) || !isDate(to)) { to = cairoToday(); from = cairoToday(-6); }
  if (from > to) throw new HttpError(422, 'invalid_range');
  const days = Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1;
  if (days > 400) throw new HttpError(422, 'invalid_range');
  const pf = addDays(from, -days), pt = addDays(from, -1);
  return {
    from, to, days, start: dayStartMs(from), end: dayStartMs(addDays(to, 1)),
    prev: { from: pf, to: pt, start: dayStartMs(pf), end: dayStartMs(from) },
  };
}

/** WHERE clause on a_sessions (alias s) for the range and the common filters. */
function sessWhere(url: URL, start: number, end: number) {
  const where = ['s.started_at >= ?', 's.started_at < ?'];
  const binds: unknown[] = [start, end];
  const add = (sql: string, v: unknown) => { where.push(sql); binds.push(v); };
  const device = url.searchParams.get('device');
  if (device && ['desktop', 'tablet', 'mobile'].includes(device)) add('s.device = ?', device);
  const channel = url.searchParams.get('channel');
  if (channel && /^[a-z]{3,12}$/.test(channel)) add('s.channel = ?', channel);
  const source = url.searchParams.get('source');
  if (source && source.length <= 80) add("COALESCE(s.source, '') = ?", source);
  const campaign = url.searchParams.get('campaign');
  if (campaign && campaign.length <= 80) add("COALESCE(s.campaign, '') = ?", campaign);
  const landing = url.searchParams.get('landing');
  if (landing && landing.startsWith('/') && landing.length <= 200) add('s.landing_path = ?', landing);
  const exit = url.searchParams.get('exit');
  if (exit && exit.startsWith('/') && exit.length <= 200) add('s.exit_path = ?', exit);
  const conv = url.searchParams.get('converted');
  if (conv === '1' || conv === '0') add('s.converted = ?', Number(conv));
  if (url.searchParams.get('abandoned') === '1') where.push('s.form_started = 1 AND s.converted = 0');
  const page = url.searchParams.get('page');
  if (page && page.startsWith('/') && page.length <= 200) add("EXISTS (SELECT 1 FROM a_events pe WHERE pe.session_id = s.id AND pe.type = 'pageview' AND pe.path = ?)", page);
  return { sql: where.join(' AND '), binds };
}

const all = async <T = Record<string, unknown>>(db: D1Database, sql: string, binds: unknown[]) =>
  (await db.prepare(sql).bind(...binds).all<T>()).results;

async function kpis(db: D1Database, url: URL, start: number, end: number) {
  const w = sessWhere(url, start, end);
  const k = await db.prepare(`SELECT COUNT(*) AS sessions, COUNT(DISTINCT s.visitor_id) AS visitors,
      COUNT(DISTINCT CASE WHEN s.is_new = 1 THEN s.visitor_id END) AS new_visitors,
      COUNT(DISTINCT CASE WHEN s.is_new = 0 THEN s.visitor_id END) AS returning_visitors,
      COALESCE(SUM(s.pageviews), 0) AS pageviews, COALESCE(AVG(s.engaged_ms), 0) AS avg_engaged_ms,
      COALESCE(AVG(s.last_at - s.started_at), 0) AS avg_duration_ms,
      COALESCE(SUM(CASE WHEN ${BOUNCE} THEN 1 ELSE 0 END), 0) AS bounces,
      COALESCE(SUM(s.converted), 0) AS conversions, COALESCE(SUM(s.form_viewed), 0) AS form_views,
      COALESCE(SUM(s.form_started), 0) AS form_starts, COALESCE(SUM(CASE WHEN s.cta_clicks > 0 THEN 1 ELSE 0 END), 0) AS cta_sessions
    FROM a_sessions s WHERE ${w.sql}`).bind(...w.binds).first<Record<string, number>>();
  const clicks = await all<{ label: string; n: number; sessions: number }>(db,
    `SELECT e.label, COUNT(*) AS n, COUNT(DISTINCT e.session_id) AS sessions FROM a_events e JOIN a_sessions s ON s.id = e.session_id
     WHERE ${w.sql} AND e.type = 'click' AND e.label IS NOT NULL GROUP BY e.label`, w.binds);
  const forms = await all<{ label: string; sessions: number }>(db,
    `SELECT e.label, COUNT(DISTINCT e.session_id) AS sessions FROM a_events e JOIN a_sessions s ON s.id = e.session_id
     WHERE ${w.sql} AND e.type = 'track' AND e.label IN ('form_submit', 'form_error') GROUP BY e.label`, w.binds);
  const c = Object.fromEntries(clicks.map((r) => [r.label, r.n]));
  const f = Object.fromEntries(forms.map((r) => [r.label, r.sessions]));
  const s = (k ?? {}) as Record<string, number>;
  const out: Record<string, number | null> = {
    ...s,
    pages_per_session: s.sessions ? s.pageviews / s.sessions : 0,
    bounce_rate: s.sessions ? s.bounces / s.sessions : null,
    engagement_rate: s.sessions ? 1 - s.bounces / s.sessions : null,
    conversion_rate: s.sessions ? s.conversions / s.sessions : null,
    booking_clicks: c.booking_cta ?? 0, phone_clicks: c.phone_click ?? 0, email_clicks: c.email_click ?? 0,
    whatsapp_clicks: c.whatsapp_click ?? 0, directions_clicks: c.directions_click ?? 0,
    form_submits: f.form_submit ?? 0, form_errors: f.form_error ?? 0,
  };
  return out;
}

const hourFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' });

async function series(db: D1Database, url: URL, r: Range) {
  const w = sessWhere(url, r.start, r.end);
  const rows = await all<{ h: number; sessions: number; pageviews: number; conversions: number }>(db,
    `SELECT s.started_at / 3600000 AS h, COUNT(*) AS sessions, SUM(s.pageviews) AS pageviews, SUM(s.converted) AS conversions
     FROM a_sessions s WHERE ${w.sql} GROUP BY h`, w.binds);
  const hourly = r.days === 1;
  const buckets = new Map<string, { label: string; sessions: number; pageviews: number; conversions: number }>();
  if (hourly) for (let i = 0; i < 24; i++) { const l = String(i).padStart(2, '0'); buckets.set(l, { label: l + ':00', sessions: 0, pageviews: 0, conversions: 0 }); }
  else for (let i = 0; i < r.days; i++) { const d = addDays(r.from, i); buckets.set(d, { label: d, sessions: 0, pageviews: 0, conversions: 0 }); }
  for (const row of rows) {
    const t = Math.floor(row.h) * 3_600_000;
    const key = hourly ? hourFmt.format(new Date(t)).padStart(2, '0') : cairoDay(t);
    const b = buckets.get(key);
    if (b) { b.sessions += row.sessions; b.pageviews += row.pageviews; b.conversions += row.conversions; }
  }
  return { unit: hourly ? 'hour' : 'day', points: [...buckets.values()] };
}

const DIMS: Record<string, string> = {
  channel: 's.channel', source: 's.source', medium: 's.medium', campaign: 's.campaign', content: 's.content', term: 's.term',
  referrer: 's.referrer_host', device: 's.device', locale: 's.locale', landing: 's.landing_path', exit: 's.exit_path',
};

async function breakdown(db: D1Database, url: URL, start: number, end: number, dim: string, limit = 50) {
  const col = DIMS[dim];
  if (!col) throw new HttpError(422, 'invalid', { field: 'dim' });
  const w = sessWhere(url, start, end);
  return all(db, `SELECT COALESCE(${col}, '') AS k, COUNT(*) AS sessions, COUNT(DISTINCT s.visitor_id) AS visitors,
      SUM(s.pageviews) AS pageviews, SUM(CASE WHEN ${BOUNCE} THEN 1 ELSE 0 END) AS bounces, SUM(s.converted) AS conversions,
      AVG(s.engaged_ms) AS avg_engaged_ms
    FROM a_sessions s WHERE ${w.sql} GROUP BY k ORDER BY sessions DESC LIMIT ${limit}`, w.binds);
}

async function pages(db: D1Database, url: URL, start: number, end: number, limit = 100) {
  const w = sessWhere(url, start, end);
  const views = await all<{ path: string; views: number; sessions: number }>(db,
    `SELECT e.path, COUNT(*) AS views, COUNT(DISTINCT e.session_id) AS sessions FROM a_events e JOIN a_sessions s ON s.id = e.session_id
     WHERE ${w.sql} AND e.type = 'pageview' GROUP BY e.path ORDER BY views DESC LIMIT ${limit}`, w.binds);
  const leave = await all<{ path: string; avg_ms: number; avg_scroll: number }>(db,
    `SELECT e.path, AVG(e.dur) AS avg_ms, AVG(e.scroll) AS avg_scroll FROM a_events e JOIN a_sessions s ON s.id = e.session_id
     WHERE ${w.sql} AND e.type = 'leave' GROUP BY e.path`, w.binds);
  const clicks = await all<{ path: string; clicks: number }>(db,
    `SELECT e.path, COUNT(*) AS clicks FROM a_events e JOIN a_sessions s ON s.id = e.session_id
     WHERE ${w.sql} AND e.type = 'click' GROUP BY e.path`, w.binds);
  const lv = new Map(leave.map((r) => [r.path, r])), ck = new Map(clicks.map((r) => [r.path, r.clicks]));
  return views.map((v) => ({ ...v, avg_time_ms: lv.get(v.path)?.avg_ms ?? null, avg_scroll: lv.get(v.path)?.avg_scroll ?? null, clicks: ck.get(v.path) ?? 0 }));
}

on('GET', '/analytics/overview', async (ctx, _r, url, _p, db) => {
  need(ctx, 'analytics.view');
  const r = rangeOf(url);
  const [cur, prev, s, channels, devices, top, landing, exit, totals] = await Promise.all([
    kpis(db, url, r.start, r.end), kpis(db, url, r.prev.start, r.prev.end), series(db, url, r),
    breakdown(db, url, r.start, r.end, 'channel', 10), breakdown(db, url, r.start, r.end, 'device', 5),
    pages(db, url, r.start, r.end, 10), breakdown(db, url, r.start, r.end, 'landing', 10), breakdown(db, url, r.start, r.end, 'exit', 10),
    db.prepare('SELECT COUNT(*) AS n, MIN(started_at) AS first FROM a_sessions').first<{ n: number; first: number | null }>(),
  ]);
  return ok({ range: r, kpis: cur, previous: prev, series: s, channels, devices, topPages: top, landing, exit, everRecorded: totals?.n ?? 0, firstRecorded: totals?.first ?? null });
});

on('GET', '/analytics/pages', async (ctx, _r, url, _p, db) => {
  need(ctx, 'analytics.view');
  const r = rangeOf(url);
  const [list, landing, exit] = await Promise.all([pages(db, url, r.start, r.end), breakdown(db, url, r.start, r.end, 'landing'), breakdown(db, url, r.start, r.end, 'exit')]);
  return ok({ range: r, pages: list, landing, exit });
});

on('GET', '/analytics/sources', async (ctx, _r, url, _p, db) => {
  need(ctx, 'analytics.view');
  const r = rangeOf(url);
  const dim = url.searchParams.get('dim') ?? 'channel';
  const [rows, prev] = await Promise.all([breakdown(db, url, r.start, r.end, dim), breakdown(db, url, r.prev.start, r.prev.end, dim)]);
  return ok({ range: r, dim, rows, previous: prev });
});

// ---- sessions, journeys, live -----------------------------------------------------------

async function timeouts(db: D1Database) {
  const s = await getSettings(db);
  return { timeout: Number(s['analytics.sessionTimeoutMin']) * 60_000, live: Number(s['analytics.liveWindowMin']) * 60_000 };
}

/** How a session ended. 'exit' = the browser sent a page-close signal; 'timeout' = it went quiet and
 * expired after the inactivity timeout (end time = last activity, an estimate); 'active' = still open. */
const endType = (last: number, lastType: string, now: number, timeout: number) =>
  now - last < timeout ? 'active' : lastType === 'leave' ? 'exit' : 'timeout';

const SESSION_COLS = 's.id, s.visitor_id, s.started_at, s.last_at, s.last_type, s.landing_path, s.exit_path, s.referrer_host, s.channel, s.source, s.medium, s.campaign, s.content, s.term, s.device, s.locale, s.is_new, s.pageviews, s.events, s.engaged_ms, s.cta_clicks, s.form_viewed, s.form_started, s.converted, s.enquiry_id';

on('GET', '/analytics/sessions', async (ctx, _r, url, _p, db) => {
  need(ctx, 'analytics.view');
  const r = rangeOf(url);
  const w = sessWhere(url, r.start, r.end);
  const q = url.searchParams.get('q')?.trim().toLowerCase();
  if (q && /^[a-z0-9]{4,32}$/.test(q)) { w.sql += ' AND (s.id LIKE ? OR s.visitor_id LIKE ?)'; w.binds.push(q + '%', q + '%'); }
  const page = intParam(url.searchParams.get('p'), 1, 10_000, 1), size = 50;
  const [rows, total, t] = await Promise.all([
    all<Record<string, unknown> & { last_at: number; last_type: string }>(db, `SELECT ${SESSION_COLS} FROM a_sessions s WHERE ${w.sql} ORDER BY s.started_at DESC LIMIT ${size} OFFSET ${(page - 1) * size}`, w.binds),
    db.prepare(`SELECT COUNT(*) AS n FROM a_sessions s WHERE ${w.sql}`).bind(...w.binds).first<{ n: number }>(),
    timeouts(db),
  ]);
  const now = Date.now();
  const linked = ctx.perms.has('reservations.view');
  return ok({
    range: r, page, size, total: total?.n ?? 0, timeoutMin: t.timeout / 60_000,
    items: rows.map((s) => ({ ...s, enquiry_id: linked ? s.enquiry_id : s.enquiry_id ? true : null, end: endType(s.last_at, s.last_type, now, t.timeout) })),
  });
});

on('GET', '/analytics/sessions/:key', async (ctx, _r, _u, [id], db) => {
  const s = await db.prepare(`SELECT ${SESSION_COLS} FROM a_sessions s WHERE s.id = ?`).bind(id).first<Record<string, unknown> & { visitor_id: string; enquiry_id: number | null; last_at: number; last_type: string }>();
  // Analytics roles see every journey; reservation staff only journeys that led to an enquiry.
  if (!ctx.perms.has('analytics.view')) {
    if (!ctx.perms.has('analytics.journeys.linked') || !s?.enquiry_id) throw new HttpError(403, 'forbidden');
  }
  if (!s) throw new HttpError(404, 'not_found');
  const [events, others, t] = await Promise.all([
    all(db, 'SELECT ts, type, path, label, item, el, scroll, dur FROM a_events WHERE session_id = ? ORDER BY ts, id LIMIT 3000', [id]),
    ctx.perms.has('analytics.view')
      ? all(db, 'SELECT id, started_at, pageviews, converted, channel FROM a_sessions WHERE visitor_id = ? AND id != ? ORDER BY started_at DESC LIMIT 20', [s.visitor_id, id])
      : Promise.resolve([]),
    timeouts(db),
  ]);
  let enquiry = null;
  if (s.enquiry_id && ctx.perms.has('reservations.view')) {
    enquiry = await db.prepare('SELECT id, ref, kind, status, created_at FROM enquiries WHERE id = ? AND deleted_at IS NULL').bind(s.enquiry_id).first();
  }
  return ok({
    session: { ...s, enquiry_id: ctx.perms.has('reservations.view') ? s.enquiry_id : s.enquiry_id ? true : null, end: endType(s.last_at, s.last_type, Date.now(), t.timeout) },
    events, otherSessions: others, enquiry, timeoutMin: t.timeout / 60_000,
  });
});

/** Most common page sequences (first four pages of each session). */
on('GET', '/analytics/paths', async (ctx, _r, url, _p, db) => {
  need(ctx, 'analytics.view');
  const r = rangeOf(url);
  const w = sessWhere(url, r.start, r.end);
  const rows = await all<{ session_id: string; path: string; converted: number }>(db,
    `SELECT e.session_id, e.path, s.converted FROM a_events e JOIN a_sessions s ON s.id = e.session_id
     WHERE ${w.sql} AND e.type = 'pageview' AND s.id IN (SELECT s.id FROM a_sessions s WHERE ${w.sql} ORDER BY s.started_at DESC LIMIT 3000)
     ORDER BY e.session_id, e.ts, e.id`, [...w.binds, ...w.binds]);
  const seq = new Map<string, { pages: string[]; converted: number }>();
  for (const row of rows) {
    const s = seq.get(row.session_id) ?? { pages: [], converted: row.converted };
    if (s.pages.length < 4 && s.pages[s.pages.length - 1] !== row.path) s.pages.push(row.path);
    seq.set(row.session_id, s);
  }
  const counts = new Map<string, { pages: string[]; sessions: number; conversions: number }>();
  for (const s of seq.values()) {
    const k = s.pages.join(' → ');
    const c = counts.get(k) ?? { pages: s.pages, sessions: 0, conversions: 0 };
    c.sessions++; c.conversions += s.converted;
    counts.set(k, c);
  }
  return ok({ range: r, sessions: seq.size, paths: [...counts.values()].sort((a, b) => b.sessions - a.sessions).slice(0, 25) });
});

on('GET', '/analytics/live', async (ctx, _r, _u, _p, db) => {
  need(ctx, 'analytics.view');
  const t = await timeouts(db);
  const now = Date.now(), since = now - t.live, todayStart = dayStartMs(cairoToday());
  const [sessions, feed, today] = await Promise.all([
    all<Record<string, unknown> & { last_at: number; last_type: string }>(db, `SELECT ${SESSION_COLS} FROM a_sessions s WHERE s.last_at >= ? ORDER BY s.last_at DESC LIMIT 200`, [since]),
    all(db, `SELECT e.session_id, e.ts, e.type, e.path, e.label, e.device FROM a_events e WHERE e.ts >= ? AND e.type IN ('pageview', 'click', 'track', 'conversion', 'leave') ORDER BY e.ts DESC LIMIT 40`, [since]),
    db.prepare('SELECT COUNT(*) AS sessions, COALESCE(SUM(pageviews), 0) AS pageviews, COALESCE(SUM(converted), 0) AS conversions FROM a_sessions WHERE started_at >= ?').bind(todayStart).first(),
  ]);
  // A visitor whose last signal was a page close is "left" unless they opened another page since.
  const items = sessions.map((s) => ({ ...s, exit_path: String(s.exit_path), state: s.last_type === 'leave' ? 'left' : 'active', enquiry_id: s.enquiry_id ? true : null }));
  const byPage = new Map<string, number>();
  for (const s of items) if (s.state === 'active') byPage.set(s.exit_path, (byPage.get(s.exit_path) ?? 0) + 1);
  return ok({
    now, windowMin: t.live / 60_000, timeoutMin: t.timeout / 60_000,
    active: items.filter((s) => s.state === 'active').length, items, feed, today,
    pages: [...byPage.entries()].map(([path, n]) => ({ path, n })).sort((a, b) => b.n - a.n),
  });
});

// ---- heatmaps -----------------------------------------------------------------------------

function heatWhere(url: URL, r: Range) {
  const path = url.searchParams.get('path') ?? '/';
  if (!/^\/[A-Za-z0-9\-/._~%]{0,200}$/.test(path)) throw new HttpError(422, 'invalid', { field: 'path' });
  const device = url.searchParams.get('device');
  const where = ['e.path = ?', 'e.ts >= ?', 'e.ts < ?'];
  const binds: unknown[] = [path, r.start, r.end];
  if (device && ['desktop', 'tablet', 'mobile'].includes(device)) { where.push('e.device = ?'); binds.push(device); }
  return { sql: where.join(' AND '), binds, path };
}

on('GET', '/analytics/heatmap/pages', async (ctx, _r, url, _p, db) => {
  need(ctx, 'analytics.view');
  const r = rangeOf(url);
  const rows = await all(db, `SELECT path, SUM(CASE WHEN type = 'pageview' THEN 1 ELSE 0 END) AS views, SUM(CASE WHEN type = 'click' THEN 1 ELSE 0 END) AS clicks
    FROM a_events WHERE ts >= ? AND ts < ? AND type IN ('pageview', 'click') GROUP BY path ORDER BY views DESC LIMIT 150`, [r.start, r.end]);
  return ok({ range: r, pages: rows });
});

on('GET', '/analytics/heatmap', async (ctx, _r, url, _p, db) => {
  need(ctx, 'analytics.view');
  const r = rangeOf(url);
  const w = heatWhere(url, r);
  const [points, elements, views, scrollBins, milestones, devices] = await Promise.all([
    all(db, `SELECT e.el, e.ex, e.ey, e.x, e.y FROM a_events e WHERE ${w.sql} AND e.type = 'click' ORDER BY e.id DESC LIMIT 8000`, w.binds),
    all(db, `SELECT e.el, COUNT(*) AS clicks, COUNT(DISTINCT e.session_id) AS sessions, MAX(e.label) AS label FROM a_events e
      WHERE ${w.sql} AND e.type = 'click' AND e.el IS NOT NULL GROUP BY e.el ORDER BY clicks DESC LIMIT 40`, w.binds),
    db.prepare(`SELECT COUNT(*) AS n, AVG(e.page_h) AS page_h FROM a_events e WHERE ${w.sql} AND e.type = 'pageview'`).bind(...w.binds).first<{ n: number; page_h: number | null }>(),
    all<{ b: number; n: number }>(db, `SELECT CAST(e.scroll / 5 AS INTEGER) * 5 AS b, COUNT(*) AS n FROM a_events e WHERE ${w.sql} AND e.type = 'leave' AND e.scroll IS NOT NULL GROUP BY b ORDER BY b`, w.binds),
    all<{ label: string; n: number }>(db, `SELECT e.label, COUNT(*) AS n FROM a_events e WHERE ${w.sql} AND e.type = 'scroll' GROUP BY e.label`, w.binds),
    all(db, `SELECT e.device, SUM(CASE WHEN e.type = 'pageview' THEN 1 ELSE 0 END) AS views, SUM(CASE WHEN e.type = 'click' THEN 1 ELSE 0 END) AS clicks,
      AVG(CASE WHEN e.type = 'leave' THEN e.scroll END) AS avg_scroll FROM a_events e WHERE e.path = ? AND e.ts >= ? AND e.ts < ? GROUP BY e.device`, [w.path, r.start, r.end]),
  ]);
  // reach[p] = share of page views whose deepest scroll reached at least p% of the page
  const leaves = scrollBins.reduce((a, b) => a + b.n, 0);
  const reach: { pct: number; share: number }[] = [];
  for (let p = 0; p <= 100; p += 5) reach.push({ pct: p, share: leaves ? scrollBins.filter((b) => b.b >= p || (p === 100 && b.b >= 100)).reduce((a, b) => a + b.n, 0) / leaves : 0 });
  const avgScroll = leaves ? scrollBins.reduce((a, b) => a + b.n * Math.min(100, b.b + 2.5), 0) / leaves : null;
  return ok({
    range: r, path: w.path, views: views?.n ?? 0, pageHeight: views?.page_h ?? null, points, elements,
    scroll: { measured: leaves, reach, avg: avgScroll, milestones: Object.fromEntries(['25', '50', '75', '90'].map((m) => [m, milestones.find((x) => x.label === m)?.n ?? 0])) },
    devices,
  });
});

// ---- reports & exports ---------------------------------------------------------------------

async function reports(ctx: Ctx, db: D1Database, url: URL, r: Range) {
  const w = sessWhere(url, r.start, r.end);
  const [k, cta, forms, conv, devices, channels, landing, campaigns] = await Promise.all([
    kpis(db, url, r.start, r.end),
    all(db, `SELECT e.label, COALESCE(e.item, '') AS item, COUNT(*) AS clicks, COUNT(DISTINCT e.session_id) AS sessions,
        COUNT(DISTINCT CASE WHEN s.converted = 1 THEN e.session_id END) AS converted_sessions
      FROM a_events e JOIN a_sessions s ON s.id = e.session_id WHERE ${w.sql} AND e.type = 'click' AND e.label IS NOT NULL
      GROUP BY e.label, item ORDER BY clicks DESC LIMIT 60`, w.binds),
    all<{ item: string; label: string; sessions: number }>(db, `SELECT COALESCE(e.item, '') AS item, e.label, COUNT(DISTINCT e.session_id) AS sessions
      FROM a_events e JOIN a_sessions s ON s.id = e.session_id WHERE ${w.sql} AND e.type = 'track' AND e.label IN ('form_view', 'form_start', 'form_submit', 'form_error')
      GROUP BY item, e.label`, w.binds),
    all<{ label: string; sessions: number }>(db, `SELECT e.label, COUNT(DISTINCT e.session_id) AS sessions FROM a_events e JOIN a_sessions s ON s.id = e.session_id
      WHERE ${w.sql} AND e.type = 'conversion' GROUP BY e.label`, w.binds),
    breakdown(db, url, r.start, r.end, 'device', 5), breakdown(db, url, r.start, r.end, 'channel', 10),
    breakdown(db, url, r.start, r.end, 'landing', 20), breakdown(db, url, r.start, r.end, 'campaign', 20),
  ]);
  const formKinds = ['booking', 'contact'].map((kind) => {
    const get = (label: string) => forms.find((f) => f.item === kind && f.label === label)?.sessions ?? 0;
    const sent = conv.find((c) => c.label === (kind === 'booking' ? 'reservation_enquiry' : 'contact_enquiry'))?.sessions ?? 0;
    const started = get('form_start');
    return { kind, viewed: get('form_view'), started, submitted: sent, errors: get('form_error'), abandoned: Math.max(0, started - sent), completion: started ? sent / started : null };
  });
  const funnel = [
    { step: 'Visited the website', sessions: k.sessions },
    { step: 'Clicked a booking button', sessions: k.cta_sessions },
    { step: 'Saw an enquiry form', sessions: k.form_views },
    { step: 'Started filling in a form', sessions: k.form_starts },
    { step: 'Sent an enquiry', sessions: k.conversions },
  ];
  let reservations = null;
  if (ctx.perms.has('reservations.view')) {
    const [byStatus, bySource, byApartment, linked] = await Promise.all([
      all(db, 'SELECT kind, status, COUNT(*) AS n FROM enquiries WHERE deleted_at IS NULL AND created_at >= ? AND created_at < ? GROUP BY kind, status', [r.start, r.end]),
      all(db, `SELECT COALESCE(source, '(not tracked)') AS source, COUNT(*) AS enquiries,
          SUM(CASE WHEN status IN ('confirmed', 'completed') THEN 1 ELSE 0 END) AS confirmed
        FROM enquiries WHERE deleted_at IS NULL AND kind = 'booking' AND created_at >= ? AND created_at < ? GROUP BY 1 ORDER BY enquiries DESC LIMIT 30`, [r.start, r.end]),
      all(db, `SELECT COALESCE(apartment, '(no preference)') AS apartment, COUNT(*) AS enquiries,
          SUM(CASE WHEN status IN ('confirmed', 'completed') THEN 1 ELSE 0 END) AS confirmed
        FROM enquiries WHERE deleted_at IS NULL AND kind = 'booking' AND created_at >= ? AND created_at < ? GROUP BY 1 ORDER BY enquiries DESC`, [r.start, r.end]),
      db.prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN session_id IS NOT NULL THEN 1 ELSE 0 END) AS linked FROM enquiries WHERE deleted_at IS NULL AND created_at >= ? AND created_at < ?').bind(r.start, r.end).first(),
    ]);
    reservations = { byStatus, bySource, byApartment, linked };
  }
  // Homepage journey: sessions reaching each moment of the day (see src/scripts/dawn.ts, journey.ts).
  // Per step, sessions are counted per label (and chapter); steps are independent, not a strict funnel.
  const jr = await all<{ label: string; item: string; sessions: number }>(db, `SELECT e.label, COALESCE(e.item, '') AS item, COUNT(DISTINCT e.session_id) AS sessions
    FROM a_events e JOIN a_sessions s ON s.id = e.session_id WHERE ${w.sql} AND (
      (e.type = 'track' AND e.label IN ('intro_start', 'intro_complete', 'intro_skip', 'chapter_view', 'accommodation_view', 'experience_view', 'history_view', 'gallery_open'))
      OR (e.type = 'click' AND e.label IN ('hero_cta', 'gallery_interaction'))) GROUP BY e.label, item`, w.binds);
  const anyOf = await all<{ label: string; sessions: number }>(db, `SELECT e.label, COUNT(DISTINCT e.session_id) AS sessions
    FROM a_events e JOIN a_sessions s ON s.id = e.session_id WHERE ${w.sql} AND e.label IN ('intro_start', 'intro_complete', 'intro_skip', 'hero_cta', 'accommodation_view', 'experience_view', 'gallery_interaction', 'gallery_open')
    GROUP BY e.label`, w.binds);
  const all1 = (label: string) => anyOf.find((x) => x.label === label)?.sessions ?? 0;
  const one = (label: string, item: string) => jr.find((x) => x.label === label && x.item === item)?.sessions ?? 0;
  const chapterSteps: [string, string][] = [['sunrise', '02 Sunrise'], ['morning', '03 The morning'], ['blue-hours', '04 The blue hours'], ['afternoon', '05 Afternoon'], ['sunset', '06 Sunset'], ['after-dark', '07 After dark']];
  const journey = jr.length ? [
    { step: 'Intro started (full or short)', sessions: all1('intro_start') },
    { step: 'Intro watched to the end', sessions: all1('intro_complete') },
    { step: 'Intro skipped', sessions: all1('intro_skip') },
    { step: 'Clicked a hero button', sessions: all1('hero_cta') },
    ...chapterSteps.map(([id, name]) => ({ step: `Reached ${name}`, sessions: one('chapter_view', id) })),
    { step: 'Viewed an apartment', sessions: all1('accommodation_view') },
    { step: 'Viewed an experience', sessions: all1('experience_view') },
    { step: 'Viewed the history', sessions: one('history_view', 'heritage') },
    { step: 'Used the gallery', sessions: Math.max(all1('gallery_interaction'), all1('gallery_open')) },
    { step: 'Clicked a booking button', sessions: k.cta_sessions },
    { step: 'Started a reservation enquiry', sessions: formKinds[0].started },
    { step: 'Sent a reservation enquiry', sessions: formKinds[0].submitted },
  ] : [];
  return { range: r, kpis: k, funnel, cta, forms: formKinds, devices, channels, landing, campaigns, reservations, journey };
}

on('GET', '/analytics/reports', async (ctx, _r, url, _p, db) => {
  need(ctx, 'analytics.view');
  return ok(await reports(ctx, db, url, rangeOf(url)));
});

const pct = (n: number | null | undefined) => (n === null || n === undefined ? '' : (n * 100).toFixed(1));

/** CSV exports. Contain no guest names or contact details; reservation figures need reservations.export. */
on('GET', '/analytics/export', async (ctx, _r, url, _p, db) => {
  need(ctx, 'analytics.view');
  const r = rangeOf(url);
  const report = url.searchParams.get('report') ?? '';
  let rows: Record<string, unknown>[];
  const conv = (x: Record<string, unknown>) => ({ ...x, bounce_rate_pct: pct(Number(x.sessions) ? Number(x.bounces) / Number(x.sessions) : null), conversion_rate_pct: pct(Number(x.sessions) ? Number(x.conversions) / Number(x.sessions) : null) });
  switch (report) {
    case 'summary': {
      const k = await kpis(db, url, r.start, r.end), p = await kpis(db, url, r.prev.start, r.prev.end);
      rows = Object.keys(k).map((key) => ({ metric: key, [`${r.from}_to_${r.to}`]: (k as Record<string, unknown>)[key], [`${r.prev.from}_to_${r.prev.to}`]: (p as Record<string, unknown>)[key] }));
      break;
    }
    case 'daily': rows = (await series(db, url, r)).points; break;
    case 'pages': rows = await pages(db, url, r.start, r.end, 500); break;
    case 'sessions': {
      const w = sessWhere(url, r.start, r.end);
      const t = await timeouts(db), now = Date.now();
      rows = (await all<Record<string, unknown> & { started_at: number; last_at: number; last_type: string; enquiry_id: unknown }>(db,
        `SELECT ${SESSION_COLS} FROM a_sessions s WHERE ${w.sql} ORDER BY s.started_at DESC LIMIT 20000`, w.binds))
        .map(({ enquiry_id, ...s }) => ({ ...s, linked_to_enquiry: enquiry_id ? 'yes' : 'no', started_at: new Date(s.started_at).toISOString(), last_at: new Date(s.last_at).toISOString(), end: endType(s.last_at, s.last_type, now, t.timeout) }));
      break;
    }
    case 'funnel': rows = (await reports(ctx, db, url, r)).funnel; break;
    case 'cta': rows = (await reports(ctx, db, url, r)).cta as Record<string, unknown>[]; break;
    case 'forms': rows = (await reports(ctx, db, url, r)).forms; break;
    case 'reservations': {
      need(ctx, 'reservations.export');
      const rep = (await reports(ctx, db, url, r)).reservations!;
      rows = [...(rep.bySource as Record<string, unknown>[]).map((x) => ({ group: 'source', ...x })), ...(rep.byApartment as Record<string, unknown>[]).map((x) => ({ group: 'apartment', ...x }))];
      break;
    }
    default:
      if (report in DIMS) { rows = (await breakdown(db, url, r.start, r.end, report, 1000)).map(conv); break; }
      throw new HttpError(422, 'invalid', { field: 'report' });
  }
  await audit(db, ctx.user, 'analytics.export', { type: 'analytics', id: report }, { from: r.from, to: r.to, rows: rows.length }, ctx.ipHash);
  return new Response(String.fromCharCode(0xfeff) + toCsv(rows), {
    headers: {
      'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="sharks-bay-${report}-${r.from}-to-${r.to}.csv"`,
      'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
    },
  });
});
