// POST /api/collect — first-party analytics for visitors who allowed it (see src/scripts/tracker.ts).
// Collects page views, clicks (position + element key), scroll depth, engagement time and
// form progress. Never form values, keystrokes or anything typed. Timestamps are the server's.
import { json, readLimited, sameOrigin, log } from './http';
import { getSettings } from './settings';

export interface CollectEnv { DB?: D1Database }

const ID = /^[a-z0-9]{16,32}$/;
const PATH = /^\/[A-Za-z0-9\-/._~%]{0,200}$/;
const LABEL = /^[a-z0-9_.:-]{1,40}$/;
const EL = /^[A-Za-z0-9~_-]{1,60}$/;
const TYPES = new Set(['pageview', 'leave', 'ping', 'click', 'scroll', 'track']);
const MAX_EVENTS_PER_SESSION = 3000;
const CTA = new Set(['booking_cta', 'availability_check']);

// Per-isolate request budget per IP (abuse guard; the session cap is the durable limit).
const hits = new Map<string, { n: number; at: number }>();
function overBudget(ip: string) {
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const h = hits.get(ip);
  if (!h || now - h.at > 60_000) { hits.set(ip, { n: 1, at: now }); return false; }
  return ++h.n > 90;
}

let settingsCache: { at: number; timeout: number } | null = null;
async function timeoutMs(db: D1Database) {
  if (!settingsCache || Date.now() - settingsCache.at > 60_000) {
    const s = await getSettings(db);
    settingsCache = { at: Date.now(), timeout: Number(s['analytics.sessionTimeoutMin']) * 60_000 };
  }
  return settingsCache.timeout;
}

export const deviceOf = (vw: number) => (vw < 768 ? 'mobile' : vw < 1024 ? 'tablet' : 'desktop');

const SEARCH = /(^|\.)(google|bing|yahoo|duckduckgo|yandex|baidu|ecosia|qwant)\./;
const SOCIAL = /(^|\.)(facebook|fb|instagram|t|twitter|x|linkedin|lnkd|youtube|pinterest|tiktok|snapchat|reddit|whatsapp|wa|threads|vk)\.(com|me|co|in)$|(^|\.)(l\.facebook|lm\.facebook|m\.facebook)\./;
const SOCIAL_SOURCES = /^(facebook|fb|instagram|ig|twitter|x|linkedin|youtube|pinterest|tiktok|snapchat|whatsapp|threads|social)$/;

/** Traffic channel from UTM tags and the referrer (documented in docs/analytics.md). */
export function channelOf(refHost: string | null, utm: Record<string, string | undefined>): { channel: string; source: string | null } {
  const medium = (utm.medium ?? '').toLowerCase(), source = (utm.source ?? '').toLowerCase();
  if (/^(cpc|ppc|paid|paidsearch|paid_search|paidsocial|paid_social|display|cpm|cpv|ads?|banner)$/.test(medium)) return { channel: 'paid', source: source || refHost };
  if (medium === 'email' || medium === 'newsletter') return { channel: 'email', source: source || refHost };
  if (medium === 'social' || SOCIAL_SOURCES.test(source)) return { channel: 'social', source: source || refHost };
  if (medium === 'organic') return { channel: 'organic', source: source || refHost };
  if (source || medium || utm.campaign) return { channel: 'campaign', source: source || refHost };
  if (refHost && SEARCH.test(refHost)) return { channel: 'organic', source: refHost.replace(/^www\./, '').split('.')[0] };
  if (refHost && SOCIAL.test(refHost)) return { channel: 'social', source: refHost.replace(/^(www|m|l|lm)\./, '') };
  if (refHost) return { channel: 'referral', source: refHost.replace(/^www\./, '') };
  return { channel: 'direct', source: null };
}

const str = (v: unknown, re: RegExp) => (typeof v === 'string' && re.test(v) ? v : null);
const num = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null);
const frac = (v: unknown) => { const n = num(v, 0, 1); return n === null ? null : Math.round(n * 1000) / 1000; };
const utmVal = (v: unknown) => (typeof v === 'string' ? v.replace(/[^\p{L}\p{N} _.:/+-]/gu, '').trim().slice(0, 80) || undefined : undefined);

interface Ev { type: string; path: string; ts: number; label: string | null; item: string | null; el: string | null; ex: number | null; ey: number | null; x: number | null; y: number | null; h: number | null; vw: number | null; scroll: number | null; dur: number | null }

export async function collect(request: Request, env: CollectEnv): Promise<Response> {
  const headers = { 'cache-control': 'no-store' };
  if (request.method !== 'POST') return json(405, { ok: false }, { allow: 'POST' });
  if (!env.DB) return json(503, { ok: false, error: 'not_configured' });
  if (!sameOrigin(request, true)) return json(403, { ok: false, error: 'forbidden' });
  const type = (request.headers.get('content-type') ?? '').split(';')[0].trim();
  if (type !== 'text/plain' && type !== 'application/json') return json(415, { ok: false });
  const ip = request.headers.get('cf-connecting-ip') ?? 'local';
  if (overBudget(ip)) return json(429, { ok: false, error: 'rate_limited' }, { 'retry-after': '60' });
  const text = await readLimited(request, 24_576).catch(() => null);
  if (!text) return json(413, { ok: false });
  let b: Record<string, unknown>;
  try { b = JSON.parse(text); } catch { return json(400, { ok: false }); }
  const db = env.DB;
  const vid = str(b.v, ID);
  if (!vid) return json(400, { ok: false, error: 'invalid' });

  // Consent withdrawn: delete everything recorded for this browser.
  if (b.forget === true) {
    await db.batch([
      db.prepare('DELETE FROM a_events WHERE session_id IN (SELECT id FROM a_sessions WHERE visitor_id = ?)').bind(vid),
      db.prepare('DELETE FROM a_sessions WHERE visitor_id = ?').bind(vid),
      db.prepare('DELETE FROM a_visitors WHERE id = ?').bind(vid),
    ]);
    return json(200, { ok: true }, headers);
  }

  let sid = str(b.s, ID);
  if (!sid || !Array.isArray(b.e) || b.e.length > 60) return json(400, { ok: false, error: 'invalid' });
  const now = Date.now();
  const sent = num(b.t, 0, 9e15) ?? now; // client clock, only used for relative offsets
  const vw = num(b.vw, 200, 8000) ?? 1280;
  const device = deviceOf(vw);
  const events: Ev[] = [];
  for (const raw of b.e as Record<string, unknown>[]) {
    if (!raw || typeof raw !== 'object' || !TYPES.has(String(raw.k))) continue;
    const path = str(raw.p, PATH);
    if (!path) continue;
    const ago = Math.min(10 * 60_000, Math.max(0, sent - (num(raw.t, 0, 9e15) ?? sent)));
    events.push({
      type: String(raw.k), path, ts: now - ago, label: str(raw.l, LABEL), item: str(raw.i, LABEL), el: str(raw.el, EL),
      ex: frac(raw.ex), ey: frac(raw.ey), x: frac(raw.x), y: frac(raw.y), h: num(raw.h, 0, 100_000), vw,
      scroll: num(raw.sc, 0, 100), dur: num(raw.d, 0, 30 * 60_000),
    });
  }
  if (!events.length) return json(200, { ok: true, s: sid }, headers);

  const timeout = await timeoutMs(db);
  let sess = await db.prepare('SELECT id, visitor_id, last_at, events FROM a_sessions WHERE id = ?').bind(sid).first<{ id: string; visitor_id: string; last_at: number; events: number }>();
  if (sess && sess.visitor_id !== vid) return json(400, { ok: false, error: 'invalid' });
  const stmts: D1PreparedStatement[] = [];
  if (!sess || now - sess.last_at > timeout) {
    // New session (or the old one timed out: continue under a fresh id the browser adopts).
    if (sess) sid = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(36).padStart(2, '0')).join('').slice(0, 24);
    const m = (b.m ?? {}) as Record<string, unknown>;
    let refHost: string | null = null;
    try { const r = typeof m.r === 'string' && m.r ? new URL(m.r) : null; if (r && r.host !== new URL(request.url).host) refHost = r.hostname.toLowerCase().slice(0, 100); } catch { /* ignore */ }
    const u = (m.u ?? {}) as Record<string, unknown>;
    const utm = { source: utmVal(u.source), medium: utmVal(u.medium), campaign: utmVal(u.campaign), content: utmVal(u.content), term: utmVal(u.term) };
    const ch = channelOf(refHost, utm);
    const landing = str(m.l, PATH) ?? events[0].path;
    const visitor = await db.prepare('SELECT id FROM a_visitors WHERE id = ?').bind(vid).first();
    stmts.push(
      visitor
        ? db.prepare('UPDATE a_visitors SET last_seen = ?, sessions = sessions + 1 WHERE id = ?').bind(now, vid)
        : db.prepare('INSERT INTO a_visitors (id, first_seen, last_seen, sessions) VALUES (?, ?, ?, 1)').bind(vid, now, now),
      db.prepare(`INSERT INTO a_sessions (id, visitor_id, started_at, last_at, landing_path, exit_path, referrer_host, channel, source, medium, campaign, content, term, device, locale, is_new)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(sid, vid, Math.min(...events.map((e) => e.ts)), now, landing, landing, refHost, ch.channel, ch.source, utm.medium ?? null, utm.campaign ?? null, utm.content ?? null, utm.term ?? null,
          device, landing === '/ar' || landing.startsWith('/ar/') ? 'ar' : 'en', visitor ? 0 : 1),
    );
    sess = { id: sid, visitor_id: vid, last_at: now, events: 0 };
  }
  if (sess.events + events.length > MAX_EVENTS_PER_SESSION) return json(200, { ok: true, s: sid, capped: true }, headers);

  let pageviews = 0, engaged = 0, cta = 0, formView = 0, formStart = 0, stored = 0;
  let exit: string | null = null, lastType = 'pageview';
  for (const e of events) {
    lastType = e.type;
    if (e.type === 'pageview') { pageviews++; exit = e.path; }
    if (e.type === 'leave' || e.type === 'ping') engaged += e.dur ?? 0;
    if (e.type === 'click' && e.label && CTA.has(e.label)) cta++;
    if (e.type === 'track' && e.label === 'form_view') formView = 1;
    if (e.type === 'track' && e.label === 'form_start') formStart = 1;
    if (e.type === 'ping') continue; // heartbeat: updates the session only
    stored++;
    stmts.push(db.prepare('INSERT INTO a_events (session_id, ts, type, path, label, item, el, ex, ey, x, y, page_h, vw, scroll, dur, device) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(sid, e.ts, e.type, e.path, e.label, e.item, e.el, e.ex, e.ey, e.x, e.y, e.h, e.vw, e.scroll, e.dur, device));
  }
  stmts.push(db.prepare(`UPDATE a_sessions SET last_at = ?, last_type = ?, exit_path = COALESCE(?, exit_path), pageviews = pageviews + ?, events = events + ?,
      engaged_ms = engaged_ms + ?, cta_clicks = cta_clicks + ?, form_viewed = MAX(form_viewed, ?), form_started = MAX(form_started, ?) WHERE id = ?`)
    .bind(now, lastType, exit, pageviews, stored, engaged, cta, formView, formStart, sid));
  await db.batch(stmts);
  return json(200, { ok: true, s: sid }, headers);
}

/** Links a stored enquiry to the visitor's session (if they allowed analytics) and returns its attribution. */
export async function linkEnquiry(db: D1Database, ids: unknown, kind: string): Promise<{ sessionId: string; visitorId: string; source: string; medium: string | null; campaign: string | null; landing: string; referrer: string | null } | null> {
  if (!ids || typeof ids !== 'object') return null;
  const o = ids as Record<string, unknown>;
  const sid = str(o.s, ID), vid = str(o.v, ID);
  if (!sid || !vid) return null;
  const s = await db.prepare('SELECT id, visitor_id, channel, source, medium, campaign, landing_path, referrer_host FROM a_sessions WHERE id = ? AND visitor_id = ?').bind(sid, vid)
    .first<{ id: string; visitor_id: string; channel: string; source: string | null; medium: string | null; campaign: string | null; landing_path: string; referrer_host: string | null }>();
  if (!s) return null;
  void kind;
  return { sessionId: s.id, visitorId: s.visitor_id, source: s.source ? `${s.channel} · ${s.source}` : s.channel, medium: s.medium, campaign: s.campaign, landing: s.landing_path, referrer: s.referrer_host };
}

export async function markConverted(db: D1Database, sessionId: string, enquiryId: number, kind: string, path: string) {
  try {
    await db.batch([
      db.prepare('UPDATE a_sessions SET converted = 1, enquiry_id = COALESCE(enquiry_id, ?), last_at = ? WHERE id = ?').bind(enquiryId, Date.now(), sessionId),
      db.prepare("INSERT INTO a_events (session_id, ts, type, path, label, device) SELECT id, ?, 'conversion', ?, ?, device FROM a_sessions WHERE id = ?").bind(Date.now(), path, kind === 'contact' ? 'contact_enquiry' : 'reservation_enquiry', sessionId),
    ]);
  } catch (e) { log('warn', 'analytics_link_failed', { msg: e instanceof Error ? e.message.slice(0, 80) : '' }); }
}
