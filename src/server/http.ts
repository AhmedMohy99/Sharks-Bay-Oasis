// Shared helpers for the Pages Functions: JSON responses with API security
// headers, bounded body reading, same-origin checks and hashing.

export class HttpError extends Error {
  constructor(public status: number, public code: string, public extra: Record<string, unknown> = {}) {
    super(code);
  }
}

const API_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
};

/** JSON response that is never cached, rendered or framed. */
export function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...API_HEADERS, ...extra } });
}

/** Structured log line. Never pass personal data, passwords or tokens here. */
export const log = (level: 'log' | 'warn' | 'error', event: string, detail: Record<string, unknown> = {}) =>
  console[level](JSON.stringify({ event, ...detail }));

/** Reads the body as UTF-8 text, refusing to buffer more than `limit` bytes. */
export async function readLimited(request: Request, limit: number): Promise<string | null> {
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

/** Parses a JSON object body (application/json, at most `limit` bytes). */
export async function readJson(request: Request, limit = 32_768): Promise<Record<string, unknown>> {
  const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'unsupported');
  const text = await readLimited(request, limit).catch(() => { throw new HttpError(400, 'bad_request'); });
  if (text === null) throw new HttpError(413, 'too_large');
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new HttpError(400, 'bad_request'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new HttpError(400, 'bad_request');
  return parsed as Record<string, unknown>;
}

/** Same-origin browser requests only (Sec-Fetch-Site and Origin). Non-browser clients send neither. */
export function sameOrigin(request: Request, requireOrigin = false): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const origin = request.headers.get('origin');
  if (origin === null) return !requireOrigin;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false; // includes the opaque origin "null"
  }
}

export async function sha256Hex(s: string, bytes = 32): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].slice(0, bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomToken(bytes = 32): string {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const clientIp = (request: Request) => request.headers.get('cf-connecting-ip') ?? 'unknown';

/** Hash of the client IP with a salt, for logs and lockout keys; the raw IP is never stored. */
export const ipHash = (request: Request) => sha256Hex('sbo-ip:' + clientIp(request), 12);

// ---- small validators -------------------------------------------------------

/** Strips control characters (keeps tab/newline when multiline) and trims. */
export function cleanText(v: unknown, max: number, multiline = false): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string') throw new HttpError(400, 'bad_request');
  const out = [...v].filter((ch) => {
    const c = ch.codePointAt(0)!;
    if (multiline && (c === 9 || c === 10 || c === 13)) return true;
    return c >= 32 && c !== 127 && !(c >= 0x80 && c < 0xa0) && c !== 0x2028 && c !== 0x2029;
  }).join('').trim();
  if (out.length > max) throw new HttpError(422, 'too_long');
  return out;
}

export function intParam(v: string | null, min: number, max: number, fallback: number): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

export const isDate = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
