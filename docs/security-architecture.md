# Security architecture

How the Shark's Bay Oasis website is built, where guest data goes, and which control
protects each step. Findings and test evidence are in `security-audit.md`.

## 1. Components

```
 Visitor's browser
   │  HTTPS only (HTTP → 301 → HTTPS; HSTS 1 year)
   ▼
 Cloudflare edge — Pages project "sharks-bay-oasis-website"
   ├── Static files (53 pre-rendered HTML pages, CSS, JS, images, fonts)
   │     headers from dist/_headers: CSP (hash-based), HSTS, nosniff, XFO DENY,
   │     Referrer-Policy, COOP, Permissions-Policy
   │
   ├── Pages Function  POST /api/enquiry ───────────────┐
   │     validation, abuse controls, email rendering     │ HTTPS + Bearer secret
   │                                                     ▼
   │                                          Resend email API  ──►  reservation@sharksbayoasis.com
   │                                          (only when RESEND_API_KEY is set)
   │
   ├── Pages Function  POST /api/csp-report  → sanitised log line
   │
   ├── KV namespace "sbo-rate-limit" bound as RATE_LIMIT (durable rate limits +
   │     duplicate detection; hashed keys only, 1-hour expiry) — active since 2026-11-01
   │
   └── Optional, not yet configured:
         Cloudflare Turnstile siteverify (bot check)

 Third parties loaded in the browser, only after a click:
   Google Maps iframe (www.google.com), YouTube-nocookie iframes, i.ytimg.com thumbnails
```

- **No database, no user accounts, no admin panel, no server-side rendering.** The attack surface is the two Functions and the static files.
- The Functions bundle has **no third-party runtime dependencies**. They import only `src/lib/enquiry.ts`, the same validation module the form uses.
- Deployment is a direct upload with Wrangler from the developer's machine. There is no Git integration or CI.

## 2. Guest data flow (reservation and contact enquiries)

| Step | Where | Data | Controls |
|---|---|---|---|
| 1. Guest fills the form | Browser | Name, email, phone, dates, guests, child ages, apartment, message | Client validation (UX only). The draft is kept in `sessionStorage` for that tab and cleared on success. No personal data goes to analytics or URLs (only dates, guests and apartment can be pre-filled through the URL). |
| 2. Submit | Browser → `/api/enquiry` | JSON, same origin | HTTPS; `submissionId` (random UUID) for duplicate protection; hidden honeypot and `startedAt` |
| 3. Request gate | Function | Headers, size | Same-origin check (`Origin`, `Sec-Fetch-Site`) → 403; `Content-Type` must be `application/json` → 415; streamed body capped at 16 KB → 413; strict UTF-8 JSON object → 400 |
| 4. Abuse controls | Function | – | Honeypot → silent drop; < 2.5 s or missing timestamp → 400 `too_fast`; 5 per hour per IP (key = SHA-256 of the IP, raw IP never stored) → 429; Turnstile siteverify when enabled (fails closed, hostname checked) |
| 5. Strict validation | Function, `parse()` | All fields | Field allowlist (unknown field or wrong type → 400); exact types, ranges, real dates and length limits → 422 with field names only |
| 6. Per-guest limit and duplicates | Function | Email (hashed) | 3 per hour per email address → 429; a previously delivered `submissionId` → `200 duplicate:true` |
| 7. Delivery | Function → Resend | Rendered email | Secret API key only in the `Authorization` header; values HTML-escaped; subject on one line; `reply_to` is the validated email; `Idempotency-Key` = `submissionId`; 10 s timeout |
| 8. Response | Function → browser | `{ok}` or an error code | Success **only** if Resend accepted the message. Errors are generic and never include internals. API headers: `no-store`, `nosniff`, `CSP default-src 'none'` |
| 9. At rest | Hotel's mailbox | Full enquiry | **The only place guest data is stored.** Access is whoever can read `reservation@sharksbayoasis.com`. The website keeps no copy. |

**Logging:** the Functions write structured events (for example `enquiry_rate_limited`,
`enquiry_invalid` with field *names*, and `csp_violation` with the blocked *origin*). No
names, emails, phone numbers, messages, IP addresses, tokens or keys are ever logged.
Logs are visible live in Cloudflare → Workers & Pages → sharks-bay-oasis-website →
Deployments → (the production deployment) → Functions → Real-time Logs. They are not stored
unless Logpush or Workers Logs is configured (see the checklist).

**Retention:** the site keeps no enquiry data. KV entries are an IP or email hash with
a counter (expires after 1 hour) and the submission ID (expires after 1 hour). How long
enquiries stay in the mailbox is the hotel's decision. Set a period, state it in the privacy
policy, and delete older enquiries (see the checklist).

## 3. Trust boundaries and why each control exists

| Boundary | Threat | Control |
|---|---|---|
| Internet → static pages | XSS, clickjacking, mixed content, MIME confusion | Hash-based CSP (no inline-script allowance), `frame-ancestors 'none'` and XFO DENY, `upgrade-insecure-requests`, nosniff |
| Internet → `/api/enquiry` | CSRF, flooding, oversized or malformed input, injection, mass assignment | Same-origin checks, strict content type, 16 KB cap, allowlist, strict types and ranges, rate limits, honeypot, timing, optional Turnstile |
| Function → email | Header or email injection, HTML injection into the hotel's mail client, key leakage | Validated email with no CR/LF; single-line subject; HTML-escaped body; JSON API (no raw SMTP headers); key only as a Bearer token to `api.resend.com` (a test override is honoured only for loopback addresses) |
| Browser → third parties | Tracking, script injection | Iframes load only on click; CSP allows exactly `www.google.com` and `www.youtube-nocookie.com` frames and `i.ytimg.com` images; analytics off and personal-data-free if enabled |
| Developer → production | Leaked or over-privileged credentials, unsafe tooling | Secrets only in Cloudflare (never in Git; the build check scans `dist/` for secret patterns); Wrangler patched; deploy to a preview branch and verify before production |

## 4. Configuration reference (names only, never commit values)

| Name | Type | Required | Purpose |
|---|---|---|---|
| `RESEND_API_KEY` | Secret | Yes, to deliver email | Resend API key with "sending access" for the one domain only |
| `ENQUIRY_TO` | Variable | Yes | Inbox (in `wrangler.toml`) |
| `ENQUIRY_FROM` | Variable | Yes | Verified sender (in `wrangler.toml`) |
| `TURNSTILE_SECRET` | Secret | Recommended | Turnstile secret key |
| `PUBLIC_TURNSTILE_SITE_KEY` | Build variable (public) | With the above | Turnstile site key |
| `RATE_LIMIT` | KV binding | Recommended | Durable rate limits and duplicate detection |
| `ENQUIRY_IP_LIMIT`, `ENQUIRY_EMAIL_LIMIT` | Variables | No | Override the 5/hour and 3/hour defaults |
| `PUBLIC_GA4_ID` | Build variable (public) | No | Enables analytics; the CSP adapts automatically |
| `RESEND_API_URL` | Variable | **Never in production** | Test-only mock endpoint; ignored unless it's a loopback address |

## 5. How the CSP is maintained
`npm run build` runs `astro build` and then `scripts/security-headers.mjs`, which:
- hashes every inline script;
- detects which third-party services the built pages actually use;
- writes the policy into `dist/_headers`.

`npm run check:links` fails if the policy is missing, if `script-src` contains `'unsafe-inline'`, or if any secret-shaped string or source map is in `dist/`.

**Never deploy the output of a bare `astro build`.** Always use `npm run build` (or `npm run deploy`). Violations from real browsers arrive at `/api/csp-report` and appear in the Function logs as `csp_violation`.
