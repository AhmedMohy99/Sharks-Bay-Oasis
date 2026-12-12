// POST /api/enquiry — Cloudflare Pages Function.
// Validates the enquiry server-side, applies abuse protection, stores it in D1
// for Admin → Reservations, and (when configured) emails the reservations inbox.
// It reports success only if the enquiry was stored or the email was accepted.
// No personal data is logged.
// See docs/security-architecture.md for the data flow and controls.
//
// Environment (Pages → Settings → Variables and Secrets):
//   DB                  D1      — admin database (stores the enquiry; see migrations/)
//   RESEND_API_KEY      secret  — https://resend.com API key (optional email notification)
//   ENQUIRY_TO          var     — inbox, e.g. reservation@sharksbayoasis.com
//   ENQUIRY_FROM        var     — verified sender, e.g. "Shark's Bay Oasis Website <web@sharksbayoasis.com>"
//   TURNSTILE_SECRET    secret  — optional; enables Cloudflare Turnstile verification
//   RATE_LIMIT          KV      — optional binding; durable rate limiting + duplicate detection
//   ENQUIRY_IP_LIMIT    var     — optional; enquiries per IP per hour (default 5)
//   ENQUIRY_EMAIL_LIMIT var     — optional; enquiries per guest email per hour (default 3)
//   RESEND_API_URL      var     — TESTS ONLY: points delivery at a local mock. Never set in production.
import { parse, nights, type Enquiry } from '../../src/lib/enquiry';
import { storeEnquiry, setEmailStatus } from '../../src/server/enquiries';
import { linkEnquiry, markConverted } from '../../src/server/analytics';

interface Env {
  DB?: D1Database;
  RESEND_API_KEY?: string;
  ENQUIRY_TO?: string;
  ENQUIRY_FROM?: string;
  TURNSTILE_SECRET?: string;
  RATE_LIMIT?: KVNamespace;
  ENQUIRY_IP_LIMIT?: string;
  ENQUIRY_EMAIL_LIMIT?: string;
  RESEND_API_URL?: string;
}

const MAX_BODY = 16_384;          // bytes; a full enquiry is ~3 KB
const MIN_FILL_MS = 2_500;        // humans take longer than this to fill the form
const IP_LIMIT = 5;               // enquiries per IP … (ENQUIRY_IP_LIMIT overrides)
const EMAIL_LIMIT = 3;            // … and per guest email address … (ENQUIRY_EMAIL_LIMIT overrides)
const limit = (v: string | undefined, fallback: number) => (Number(v) > 0 ? Math.floor(Number(v)) : fallback);
const WINDOW_S = 3_600;           // … per hour
const DEDUPE_S = 3_600;           // a submission id is remembered for an hour
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Best-effort, per-isolate fallbacks used only when no KV namespace is bound.
// Cloudflare runs many isolates, so these are NOT a reliable limit on their own.
const memoryHits = new Map<string, number[]>();
const memorySeen = new Map<string, number>();

/** JSON response with headers that suit an API: never cached, never rendered, never framed. */
const json = (status: number, body: Record<string, unknown>, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
      'referrer-policy': 'no-referrer',
      'cross-origin-resource-policy': 'same-origin',
      ...extra,
    },
  });

/** Structured security/operations log line. Never pass personal data here. */
const log = (level: 'log' | 'warn' | 'error', event: string, detail: Record<string, unknown> = {}) =>
  console[level](JSON.stringify({ event, ...detail }));

async function sha256(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Fixed-window counter. Returns true when the key is over its limit. */
async function overLimit(env: Env, key: string, limit: number): Promise<boolean> {
  if (env.RATE_LIMIT) {
    const n = Number((await env.RATE_LIMIT.get(key)) ?? 0);
    if (n >= limit) return true;
    await env.RATE_LIMIT.put(key, String(n + 1), { expirationTtl: WINDOW_S });
    return false;
  }
  const now = Date.now();
  const hits = (memoryHits.get(key) ?? []).filter((t) => now - t < WINDOW_S * 1000);
  hits.push(now);
  memoryHits.set(key, hits);
  if (memoryHits.size > 5_000) memoryHits.clear(); // bound memory
  return hits.length > limit;
}

async function seenBefore(env: Env, id: string): Promise<boolean> {
  if (env.RATE_LIMIT) return (await env.RATE_LIMIT.get(`dup:${id}`)) !== null;
  const t = memorySeen.get(id);
  return t !== undefined && Date.now() - t < DEDUPE_S * 1000;
}
async function remember(env: Env, id: string) {
  if (env.RATE_LIMIT) return env.RATE_LIMIT.put(`dup:${id}`, '1', { expirationTtl: DEDUPE_S });
  memorySeen.set(id, Date.now());
  if (memorySeen.size > 5_000) memorySeen.clear();
}

/** Server-side Turnstile check. Fails closed; a frontend "success" is never trusted. */
async function turnstile(env: Env, token: unknown, ip: string, host: string): Promise<'ok' | 'failed' | 'unavailable'> {
  if (!env.TURNSTILE_SECRET) return 'ok'; // not enabled
  if (typeof token !== 'string' || !token || token.length > 2048) return 'failed';
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(5_000),
    });
    const data = (await res.json()) as { success?: boolean; hostname?: string };
    // The token must have been issued for this site, not replayed from another one.
    return data.success === true && (!data.hostname || data.hostname === host) ? 'ok' : 'failed';
  } catch {
    return 'unavailable';
  }
}

/** Reads the body as text, refusing to buffer more than `limit` bytes (chunked bodies have no Content-Length). */
async function readLimited(request: Request, limit: number): Promise<string | null> {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) { all.set(c, offset); offset += c.byteLength; }
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(all);
}

/** Same-origin requests only. Browsers send Origin on every cross-site POST. */
function sameOrigin(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const origin = request.headers.get('origin');
  if (origin === null) return true; // non-browser client: CSRF does not apply; other controls still do
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false; // includes the opaque origin "null"
  }
}

/** The Resend endpoint. The test override is honoured only for loopback addresses, so a
 *  misconfigured production variable can never send the API key anywhere else. */
function deliveryUrl(env: Env): string {
  try {
    const u = new URL(env.RESEND_API_URL ?? '');
    if (u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) return u.href;
  } catch { /* not set or not a URL */ }
  return 'https://api.resend.com/emails';
}

const esc = (s = '') => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const oneLine = (s: string) => s.replace(/[\r\n\u2028\u2029]+/g, ' ');

function render(e: Enquiry, ref?: string) {
  const rows: [string, string | number | undefined][] = [
    ['Reference', ref],
    ['Type', e.kind === 'booking' ? 'Reservation enquiry' : 'General enquiry'],
    ['Name', e.name],
    ['Email', e.email],
    ['Phone', e.phone],
    ['Arrival', e.checkIn],
    ['Departure', e.checkOut],
    ['Nights', nights(e)],
    ['Adults', e.adults],
    ['Children', e.children],
    ['Children’s ages', e.childrenAges],
    ['Preferred apartment', e.apartment ?? (e.kind === 'booking' ? 'No preference' : undefined)],
    ['Website language', e.locale === 'ar' ? 'Arabic' : 'English'],
    ['Message', e.message],
  ];
  const filled = rows.filter(([, v]) => v !== undefined && v !== '');
  // Guest input is plain text: escaped for the HTML part, never interpreted.
  const text = filled.map(([k, v]) => `${k}: ${v}`).join('\n');
  const html = `<table cellpadding="6" style="font-family:Arial,sans-serif;font-size:14px;border-collapse:collapse">${filled
    .map(([k, v]) => `<tr><th align="left" style="border-bottom:1px solid #eee;color:#555">${esc(k)}</th><td style="border-bottom:1px solid #eee;white-space:pre-wrap">${esc(String(v))}</td></tr>`)
    .join('')}</table><p style="font-family:Arial,sans-serif;font-size:12px;color:#888">Sent from the Shark’s Bay Oasis website enquiry form. Reply directly to respond to the guest. Treat links in guest messages with care.</p>`;
  const subject = e.kind === 'booking'
    ? `Reservation enquiry: ${e.checkIn} → ${e.checkOut}, ${e.adults} adult(s)${e.children ? ` + ${e.children} child(ren)` : ''} — ${e.name}`
    : `Website enquiry — ${e.name}`;
  return { subject: oneLine((ref ? ref + ' · ' : '') + subject).slice(0, 200), text, html };
}

async function handle(request: Request, env: Env): Promise<Response> {
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  const host = new URL(request.url).host;

  if (!sameOrigin(request)) {
    log('warn', 'enquiry_rejected_origin');
    return json(403, { ok: false, error: 'forbidden' });
  }
  const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') return json(415, { ok: false, error: 'unsupported' });
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return json(413, { ok: false, error: 'too_large' });

  let raw: Record<string, unknown>;
  try {
    const text = await readLimited(request, MAX_BODY);
    if (text === null) return json(413, { ok: false, error: 'too_large' });
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    raw = parsed as Record<string, unknown>;
  } catch {
    return json(400, { ok: false, error: 'bad_request' });
  }

  // Honeypot: a bot filled the hidden field. Accept silently so it learns nothing;
  // nothing is delivered. ("website" is the field's former name, kept for cached pages.)
  const filled = (v: unknown) => v !== undefined && v !== null && String(v).trim() !== '';
  if (filled(raw.sbo_hp) || filled(raw.website)) {
    log('log', 'enquiry_spam_dropped', { reason: 'honeypot' });
    return json(200, { ok: true });
  }
  // Timing: a real person could conceivably be this fast, so they get an honest
  // error and can simply send again — never a fake success.
  const started = Number(raw.startedAt);
  if (!Number.isFinite(started) || Date.now() - started < MIN_FILL_MS || started > Date.now() + 60_000) {
    log('log', 'enquiry_rejected_timing');
    return json(400, { ok: false, error: 'too_fast' });
  }

  const ipKey = `ip:${await sha256(ip)}`;
  if (await overLimit(env, ipKey, limit(env.ENQUIRY_IP_LIMIT, IP_LIMIT))) {
    log('warn', 'enquiry_rate_limited', { scope: 'ip' });
    return json(429, { ok: false, error: 'rate_limited' }, { 'retry-after': String(WINDOW_S) });
  }

  const challenge = await turnstile(env, raw['cf-turnstile-response'], ip, host);
  if (challenge !== 'ok') {
    log('warn', 'enquiry_challenge_' + challenge);
    return challenge === 'failed' ? json(400, { ok: false, error: 'challenge_failed' }) : json(503, { ok: false, error: 'challenge_unavailable' });
  }

  const today = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10); // one day of slack for time zones
  const { enquiry, errors, unexpected } = parse(raw, today);
  if (unexpected.length) {
    log('warn', 'enquiry_unexpected_fields', { count: unexpected.length });
    return json(400, { ok: false, error: 'unexpected_field' });
  }
  if (errors.length) {
    log('log', 'enquiry_invalid', { fields: errors }); // field names only, never values
    return json(422, { ok: false, error: 'invalid', errors });
  }

  if (await overLimit(env, `em:${await sha256(enquiry.email)}`, limit(env.ENQUIRY_EMAIL_LIMIT, EMAIL_LIMIT))) {
    log('warn', 'enquiry_rate_limited', { scope: 'email' });
    return json(429, { ok: false, error: 'rate_limited' }, { 'retry-after': String(WINDOW_S) });
  }

  // Duplicate protection: the form sends one id per enquiry and keeps it across
  // retries, so a resend after a timeout is recognised. Separate enquiries get new ids.
  const submissionId = typeof raw.submissionId === 'string' && UUID.test(raw.submissionId) ? raw.submissionId.toLowerCase() : undefined;
  if (submissionId && (await seenBefore(env, submissionId))) {
    log('log', 'enquiry_duplicate_ignored');
    return json(200, { ok: true, duplicate: true });
  }

  // 1. Store (the source of truth for Admin → Reservations). Idempotent on submissionId.
  let stored: { id: number; ref: string; duplicate: boolean } | undefined;
  if (env.DB) {
    try {
      // Attribution comes from the server's own session record, never from the form.
      const link = await linkEnquiry(env.DB, raw.analytics, enquiry.kind).catch(() => null);
      stored = await storeEnquiry(env.DB, enquiry, submissionId, link ? {
        visitorId: link.visitorId, sessionId: link.sessionId, source: link.source, medium: link.medium ?? undefined,
        campaign: link.campaign ?? undefined, landingPath: link.landing, referrerHost: link.referrer ?? undefined,
      } : {});
      if (link && stored && !stored.duplicate) {
        // The page the form was on (same-origin Referer), for the session timeline.
        let page = '/reservations';
        try { const r = new URL(request.headers.get('referer') ?? ''); if (r.host === new URL(request.url).host) page = r.pathname; } catch { /* keep default */ }
        await markConverted(env.DB, link.sessionId, stored.id, enquiry.kind, page);
      }
    } catch (err) {
      log('error', 'enquiry_store_failed', { type: err instanceof Error ? err.name : typeof err });
    }
    if (stored?.duplicate) {
      log('log', 'enquiry_duplicate_ignored');
      return json(200, { ok: true, duplicate: true, ref: stored.ref });
    }
  }

  // 2. Email notification, when a provider is configured.
  const emailConfigured = Boolean(env.RESEND_API_KEY && env.ENQUIRY_TO && env.ENQUIRY_FROM);
  if (!stored && !emailConfigured) {
    log('error', 'enquiry_not_configured');
    return json(503, { ok: false, error: 'not_configured' });
  }
  let emailed = false;
  if (emailConfigured) {
    const { subject, text, html } = render(enquiry, stored?.ref);
    try {
      const res = await fetch(deliveryUrl(env), {
        method: 'POST',
        headers: {
          authorization: `Bearer ${env.RESEND_API_KEY}`,
          'content-type': 'application/json',
          ...(submissionId ? { 'idempotency-key': submissionId } : {}),
        },
        body: JSON.stringify({ from: env.ENQUIRY_FROM, to: env.ENQUIRY_TO!.split(',').map((s) => s.trim()), reply_to: enquiry.email, subject, text, html }),
        signal: AbortSignal.timeout(10_000),
      });
      emailed = res.ok;
      if (!res.ok) log('error', 'enquiry_delivery_failed', { status: res.status });
    } catch {
      log('error', 'enquiry_delivery_error');
    }
  }
  if (stored && env.DB) {
    await setEmailStatus(env.DB, stored.id, !emailConfigured ? 'not_configured' : emailed ? 'sent' : 'failed').catch(() => {});
  }

  // 3. Success only if the hotel will actually see the enquiry.
  if (!stored && !emailed) return json(502, { ok: false, error: 'delivery_failed' });
  if (submissionId) await remember(env, submissionId);
  log('log', 'enquiry_received', { kind: enquiry.kind, stored: Boolean(stored), emailed });
  return json(200, { ok: true, ...(stored ? { ref: stored.ref } : {}) });
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    return await handle(request, env);
  } catch (err) {
    // Never return internals to the visitor; log only the error class.
    log('error', 'enquiry_unhandled', { type: err instanceof Error ? err.name : typeof err });
    return json(500, { ok: false, error: 'server_error' });
  }
};

export const onRequest: PagesFunction<Env> = async () => json(405, { ok: false, error: 'method_not_allowed' }, { allow: 'POST' });
