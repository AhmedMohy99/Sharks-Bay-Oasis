// POST /api/csp-report — receives Content-Security-Policy violation reports from
// browsers and writes one sanitised log line per report (visible in Cloudflare →
// Pages → Functions → Logs). Only the directive, the blocked origin and the page
// path are kept — never full URLs, query strings or anything a visitor typed.

const MAX_BODY = 8_192;
const noContent = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

const originOnly = (u: unknown) => {
  if (typeof u !== 'string' || !u) return undefined;
  if (!u.includes(':')) return u.slice(0, 40); // keywords such as "inline" or "eval"
  try { return new URL(u).origin.slice(0, 120); } catch { return 'invalid'; }
};
const pathOnly = (u: unknown) => {
  try { return typeof u === 'string' ? new URL(u).pathname.slice(0, 120) : undefined; } catch { return undefined; }
};

export const onRequestPost: PagesFunction = async ({ request }) => {
  try {
    const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (!['application/csp-report', 'application/json', 'application/reports+json'].includes(type)) return noContent();
    if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return noContent();
    const text = await request.text();
    if (text.length > MAX_BODY) return noContent();
    const body = JSON.parse(text) as unknown;
    // Legacy format: { "csp-report": {...} }; Reporting API: [{ type, body: {...} }]
    const reports = Array.isArray(body) ? body.map((r) => (r as { body?: unknown }).body) : [(body as Record<string, unknown>)['csp-report']];
    for (const r of reports.slice(0, 10)) {
      if (!r || typeof r !== 'object') continue;
      const v = r as Record<string, unknown>;
      console.warn(JSON.stringify({
        event: 'csp_violation',
        directive: String(v['effective-directive'] ?? v.effectiveDirective ?? v['violated-directive'] ?? '').slice(0, 40),
        blocked: originOnly(v['blocked-uri'] ?? v.blockedURL),
        page: pathOnly(v['document-uri'] ?? v.documentURL),
      }));
    }
  } catch {
    // Malformed reports are ignored.
  }
  return noContent();
};

export const onRequest: PagesFunction = async () =>
  new Response(null, { status: 405, headers: { allow: 'POST', 'cache-control': 'no-store' } });
