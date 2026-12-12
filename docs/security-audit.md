# Shark's Bay Oasis website — security audit

**Date:** 2026-11-01
**Scope:** the website project `sharks-bay-oasis-website`: its source, Git history, build output, Cloudflare Pages configuration and the deployed site at `https://sharks-bay-oasis-website.pages.dev`. The separate restaurant-menu project (`sharks-bay-oasis`) is out of scope and was not touched.
**References:** OWASP Top 10 (2021) and OWASP ASVS 4.0.3 (Level 1, with Level 2 controls where relevant).
**Method:**
- Manual code review of every server-side and client-side file.
- Secret scanning of the working tree, all 7 Git commits and the build output.
- `npm audit`.
- Read-only inspection of the Cloudflare account through Wrangler.
- Automated, non-destructive tests, run locally against the real Pages runtime with a mock email API, then against a preview deployment, then against production. No load or denial-of-service testing was done, no destructive payloads were sent to production, and no real enquiry was delivered.

> This audit makes the site significantly more resistant to common attacks. It does **not** make it "secure" in any absolute sense. Several protections need the Cloudflare account owner, as listed in §5.

**Status labels used below**

| Label | Meaning |
|---|---|
| **Fixed — verified live** | Implemented in code, tested locally, and confirmed on the deployed production site |
| **Fixed — verified locally** | Implemented and tested, but it can only be exercised end-to-end where production lacks the needed configuration (for example, email delivery) |
| **Partially fixed** | Code mitigations are in place; the durable control needs the owner |
| **Accepted** | Not fixed, with the reason and a mitigation given |
| **Owner action** | Needs Cloudflare account or domain access; exact steps are in `production-security-checklist.md` |

---

## 1. Inventory: what actually exists

| Component | Finding |
|---|---|
| Frontend | Static Astro 5.18.2 site, 53 pre-rendered pages (English and Arabic). No server-side rendering, `_worker.js` or image endpoint (verified in `dist/`). |
| Server-side code | Two Cloudflare Pages Functions: `functions/api/enquiry.ts` (reservation and contact enquiries) and `functions/api/csp-report.ts` (new: CSP violation logging). Neither has third-party runtime dependencies; they import only `src/lib/enquiry.ts`. |
| API endpoints | `POST /api/enquiry`, `POST /api/csp-report`. Every other method returns 405. |
| Database | **None.** Enquiries are not stored; each is validated and emailed. |
| Authentication / admin | **None.** No admin panel, CMS, login or privileged route exists, so nothing was added. |
| Email | Resend HTTP API, called server-side only. **Not configured in production** (no `RESEND_API_KEY` secret; verified with `wrangler pages secret list`). The form tells the guest honestly and offers an email/phone fallback. |
| Third-party services | Google Maps iframe (loaded on click), YouTube-nocookie iframes (loaded on click) and `i.ytimg.com` thumbnails. Google Analytics and Cloudflare Turnstile are supported but **not configured**. |
| Environment variables | `wrangler.toml`: `ENQUIRY_TO` and `ENQUIRY_FROM` (not secret). Secrets, all to be set in Cloudflare and none present today: `RESEND_API_KEY`, optional `TURNSTILE_SECRET`. Public build variables (optional): `PUBLIC_GA4_ID`, `PUBLIC_TURNSTILE_SITE_KEY`. |
| Cloudflare | Pages project `sharks-bay-oasis-website`, direct upload with no Git integration. Only `*.pages.dev` hostnames, no custom domain and no Cloudflare zone. That means **WAF, rate-limiting rules and bot management cannot be applied yet** (§5). |
| Repository / CI | Local Git repository, 7 commits, no remote and no CI/CD. Dependabot and GitHub secret scanning are therefore not applicable yet. |
| Dependencies | 5 runtime packages (Astro plus 4 font packages) and 4 development packages (Wrangler, Workers types, Lighthouse, sharp). |

---

## 2. Findings summary

| Severity | Count | Fixed | Partially fixed | Accepted | Owner action / informational |
|---|---|---|---|---|---|
| Critical | 0 | – | – | – | – |
| High | 1 | – | 1 | – | – |
| Medium | 8 | 7 | – | 1 | – |
| Low | 12 | 10 | – | 2 | – |
| Informational | 9 | – | – | – | 9 |
| **Total** | **30** | **17** | **1** | **3** | **9** |

No critical vulnerability was found in the site's own code. The one **High** finding is abuse of the enquiry form, which is fully solvable only with owner-level Cloudflare features.

---

## 3. Findings

### HIGH

#### H1 — Enquiry endpoint could be abused to flood the reservations inbox
- **Location:** `functions/api/enquiry.ts`; Cloudflare project configuration.
- **Issue:**
  - Rate limiting fell back to an in-memory counter, and Cloudflare runs many isolates, so in production it limited almost nothing.
  - No KV namespace is bound, Turnstile is not enabled, and there is no WAF because there is no zone.
  - Anti-bot controls were only a honeypot and a timing check.
- **Exploit:** a script posts thousands of well-formed enquiries.
- **Impact, once email is enabled:**
  - The reservations inbox is flooded and real guests' enquiries get lost.
  - The Resend quota is exhausted, so genuine enquiries fail.
  - The sending domain's reputation is damaged.
- **Fix in code:**
  - A per-IP limit (5 per hour) plus a new per-guest-email limit (3 per hour), with `Retry-After`.
  - The honeypot was hardened, and the timing check now gives an honest error.
  - Duplicate suppression (M5).
  - Bounded request sizes (M2).
  - Turnstile verified server-side, failing closed, with a hostname check (L4).
  - Every rejection is logged as a security event.
- **Done after the audit (2026-11-01):** KV namespace `sbo-rate-limit` bound as `RATE_LIMIT`. The limits and duplicate detection are now durable and shared by every deployment. Verified live: the 6th request got 429 on the preview, and production then answered 429 straight away from the same counter.
- **Still needed (owner):**
  - Enable Turnstile.
  - After moving the domain to Cloudflare, add a WAF rate-limiting rule on `/api/enquiry`.
- **Status:** **Partially fixed.**
- **Tested:**
  - The per-IP limit returns 429 on the 6th request with `Retry-After: 3600`.
  - The per-email limit returns 429 on the 4th request.
  - Rate-limited requests were never delivered (mock email count).
  - Turnstile rejects a missing token and a forged token (Cloudflare's always-fail test secret).

### MEDIUM

#### M1 — Unhandled exceptions: a crafted header crashed the endpoint (HTTP 500)
- **Location:** `functions/api/enquiry.ts` (Origin parsing, Turnstile call, no outer error handler).
- **Issue:** `new URL(origin)` threw on `Origin: null` (sent by sandboxed iframes and some privacy tools). The Turnstile `fetch` and outbound calls had no try/catch and no timeout.
- **Exploit:** send `Origin: null` and production answered **HTTP 500** (confirmed on the live site before the fix).
- **Impact:** availability problems, noisy errors, and possible disclosure of platform error pages.
- **Fix:**
  - A safe origin check that also uses `Sec-Fetch-Site`.
  - An outer try/catch returning a generic JSON `server_error`.
  - Timeouts on outbound calls: 5 s for Turnstile and 10 s for email.
  - No internals in any response.
- **Status:** **Fixed — verified live** (`Origin: null` returns 403; error responses contain no stack or paths).

#### M2 — Unbounded request body buffering (resource consumption)
- **Location:** `functions/api/enquiry.ts`, body parsing.
- **Issue:** only the `Content-Length` header was checked. A chunked request without it was read fully into memory before its size was checked.
- **Impact:** memory and CPU exhaustion of the function (OWASP API4: unrestricted resource consumption).
- **Fix:** the body is read as a stream and reading stops at 16 KB, returning HTTP 413. Strict UTF-8 decoding is applied.
- **Status:** **Fixed — verified locally** (a 40 KB chunked body returns 413). The `Content-Length` path is verified live.

#### M3 — Spam timing trap showed a fake "success" to possibly real guests
- **Location:** `functions/api/enquiry.ts`, spam traps.
- **Issue:** a submission sent within 2.5 s of the page loading was silently dropped but answered `200 {ok:true}`. A fast real guest (for example, using browser autofill) would see "sent" while nothing was delivered. That loses a reservation and contradicts the site's "no fake success" rule.
- **Fix:**
  - Too-fast or missing `startedAt` now returns `400 too_fast`. The form shows its failure panel with email and phone alternatives, and the guest can simply send again.
  - Only the honeypot still answers silently, because it can only be filled by a bot.
  - The honeypot was renamed to `sbo_hp`, a name browser autofill won't target (the old `website` name is still honoured for cached pages).
  - A bug the new tests caught: `sbo_hp ?? website` let an empty new field mask a filled old one. Fixed.
- **Status:** **Fixed — verified live** (production returned `200 ok:true` before the fix and `400 too_fast` after).

#### M4 — Silent clamping, truncation and weak date validation
- **Location:** `src/lib/enquiry.ts`.
- **Issues:**
  - Out-of-range values were silently changed: 999 adults became 12, and an over-long message was cut off.
  - `"3abc"` was parsed as 3.
  - Impossible dates such as `2026-02-31` passed.
  - There was no limit on how far ahead an arrival could be, or how long a stay.
- **Impact:** staff receive an altered request (for example, a different party size than the guest typed), and data integrity is lost (ASVS V5.1).
- **Fix:** a new strict `parse()` used by the server:
  - **Exact formats:** whole numbers only and real calendar dates only.
  - **Ranges:** adults 1–12, children 0–10, arrival from today to 2 years ahead, stay 1–90 nights.
  - **Lengths:** name ≤ 120, email ≤ 254, phone ≤ 32, message ≤ 2,000 characters.
  - **Plain-text names:** no `< > { } \`, no URLs.
  - **Apartment:** must be one of the three real slugs.
  - **Outcome:** a problem returns 422 with the field names; the visitor sees a message for each field, in English and Arabic.
- **Status:** **Fixed — verified live** (`adults: 999` returned 422 `["email"]` before, so it was accepted, and 422 `["email","adults"]` after). 25 invalid-input cases pass locally.

#### M5 — No server-side protection against duplicate enquiries
- **Issue:** only a client-side double-click guard existed. A network retry or a resubmission after a lost response produced duplicate reservation emails.
- **Fix:**
  - The form creates one random `submissionId` (UUID v4) per enquiry. It's kept across retries and page reloads (in the session draft) and renewed after success.
  - The server ignores an ID it has already delivered (`200 {ok:true, duplicate:true}`).
  - The ID is forwarded to Resend as an `Idempotency-Key`.
  - Separate enquiries always carry different IDs, so a genuine second request is never discarded.
- **Durability:** the "seen" set is in the KV namespace bound on 2026-11-01, so it is shared by all isolates. The Resend idempotency key also deduplicates at the provider.
- **Status:** **Fixed — verified locally** (the same ID is delivered once; a new ID is delivered again; the key is forwarded).

#### M6 — Content-Security-Policy allowed inline scripts and unused third-party hosts
- **Location:** `public/_headers`.
- **Issue:** `script-src 'unsafe-inline'` cancels most of CSP's protection against XSS. The policy also allowed Google Tag Manager, Google Analytics and Turnstile even though none of them is used.
- **Fix:**
  - `scripts/security-headers.mjs` runs after every build and generates the policy:
    - each of the 9 inline scripts is allowed by its **SHA-256 hash**, and `'unsafe-inline'` is gone;
    - third-party hosts are added **only when the build uses them**;
    - added: `frame-ancestors 'none'`, `object-src 'none'`, `worker-src 'none'`, `form-action 'self'`, `base-uri 'self'`, `upgrade-insecure-requests`, and `report-uri /api/csp-report`.
  - The build check fails if the placeholder ships or if `'unsafe-inline'` reappears in `script-src`.
  - `style-src 'unsafe-inline'` remains (inline style attributes are part of the design system). This is low risk, because style injection cannot run script.
- **Status:** **Fixed — verified live** (the deployed policy checked on 5 pages).
  - Zero CSP violations in a 40-page × 8-width sweep.
  - The map iframe, both video players and the lightbox work in local, preview and production.

#### M7 — Deployment tool with a known command-injection advisory
- **Location:** `devDependencies`, `wrangler@4.45.0`.
- **Issue:** the GitHub advisory "OS Command Injection in `wrangler pages deploy`" covers the exact command used to deploy this site, along with `undici` and `ws` advisories in its local runtime.
- **Fix:** upgraded to `wrangler@4.156.0` (same major version) with `@cloudflare/workers-types@5.20261023.1`. The functions type-check, and all deployments in this audit used the new version.
- **Status:** **Fixed — verified** (`npm audit` count went from 38 to 34; no remaining Wrangler advisory).

#### M8 — Astro framework advisories (including one rated critical)
- **Location:** `dependencies`, `astro@5.18.2`, the latest 5.x release.
- **Issue:** `npm audit` lists 11 Astro advisories. The critical one is "Remote code execution through AVIF image optimization". The others are XSS and SSRF in server-side rendering, server islands, `define:vars` and base-path handling.
- **Exploitability here:** none found.
  - The site is pre-rendered static HTML, with no SSR adapter, `/_image` endpoint or server islands (verified in `dist/`).
  - All rendered content is authored in the repository.
  - Image optimisation runs only at build time, on the project's own JPEG and PNG files; no AVIF input is processed.
- **Why not fixed:** the patched releases are Astro 7.x, two major versions ahead, which is too much regression risk to apply blind.
- **Mitigation:** keep the site static; never accept user-supplied images into the build.
- **Plan:** upgrade on a branch, then run the full QA suite (`qa:browser`, `qa:journeys`, `qa:reveals`, `qa:security`).
- **Status:** **Accepted (documented risk)**, with the upgrade planned.

### LOW

| ID | Finding | Location | Fix | Status |
|---|---|---|---|---|
| L1 | API responses lacked security headers (`_headers` rules don't apply to Functions) | `functions/api/*.ts` | Every API response now sets `nosniff`, `no-store`, `CSP default-src 'none'; frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, `CORP: same-origin`; 405 responses include `Allow: POST` | Fixed — verified live |
| L2 | Unknown fields silently ignored; no type checks (mass-assignment surface) | `src/lib/enquiry.ts` | Strict allowlist: any unknown field (including `__proto__`) or wrong type returns 400 `unexpected_field` | Fixed — verified locally |
| L3 | Content-Type matched by substring, so `text/plain; application/json` was accepted | `functions/api/enquiry.ts` | The media type must be exactly `application/json` | Fixed — verified live |
| L4 | Turnstile verification had no timeout and no hostname check | `functions/api/enquiry.ts` | 5 s timeout; fails closed (503 when Cloudflare is unreachable); token hostname must match the site; token length capped | Fixed — verified locally (always-fail test secret) |
| L5 | HSTS `includeSubDomains` was sent before the production domain's subdomains were known to be HTTPS-only | `public/_headers` | Removed until verified; `max-age=31536000` kept (see checklist) | Fixed — verified live |
| L6 | Framing allowed for same-origin; no Cross-Origin-Opener-Policy | `public/_headers` | `frame-ancestors 'none'` + `X-Frame-Options: DENY` (consistent); `Cross-Origin-Opener-Policy: same-origin`; broader Permissions-Policy (only YouTube may autoplay or go fullscreen) | Fixed — verified live |
| L7 | Honeypot field named `website` could be filled by browser or password-manager autofill | `EnquiryForm.astro` | Renamed `sbo_hp`, labelled "Leave this field empty" (see M3) | Fixed — verified locally |
| L8 | JSON-LD data was not escaped for `</script>` (content is trusted; defence in depth) | `src/layouts/Base.astro` | `<` escaped as `<` | Fixed — build check validates JSON-LD |
| L9 | Little security visibility: no CSP reporting; events only for delivery | functions | Structured events with no personal data: `enquiry_rejected_origin`, `_rejected_timing`, `_rate_limited` (scope), `_challenge_failed/_unavailable`, `_unexpected_fields`, `_invalid` (field names only), `_duplicate_ignored`, `_spam_dropped`, `_delivery_failed`, `_unhandled`, and `csp_violation` (directive, blocked origin, page path) | Fixed — verified locally |
| L10 | `sharp@0.34.5` (build-time image processing) inherits libvips advisories | devDependency | Not fixed: the fix is a major version, and sharp only processes the project's own trusted images on the developer's machine. Never run it on untrusted images | Accepted |
| L11 | Preview deployments (`<branch>.sharks-bay-oasis-website.pages.dev`) are public and run the enquiry function | Cloudflare | Cloudflare Access enabled for previews on 2026-11-01 (Settings → General → Preview access). Verified: preview URLs redirect (302) to the Access login; production unaffected (200) | Fixed — verified live |
| L12 | The form keeps an unsent draft (including name, email, phone and message) in `sessionStorage` | `EnquiryForm.astro` | Kept: it prevents lost enquiries after a reload or failure. The draft is cleared on success and when the tab closes, never leaves the device, and is never sent to analytics | Accepted |

### INFORMATIONAL

| ID | Observation |
|---|---|
| I1 | **Secret scan clean.** No credentials in the working tree, the 7 commits of Git history or the build output. The pattern set covers Resend, Stripe, AWS, GitHub, Slack and Turnstile keys, private keys and generic `key/secret/token` assignments; a positive control with planted fakes matched 3 of 3. `.gitignore` excludes `.env*` (except `.env.example`), `.dev.vars`, `.wrangler/` and `dist/`. No source maps are published. The build check now fails if a secret-shaped string or a source map ever appears in `dist/`. |
| I2 | **No authentication or administration surface** exists. If one is ever added, put it behind Cloudflare Access rather than building custom login. |
| I3 | **Email delivery is not configured**, so enquiries currently end in an honest failure with email and phone alternatives. The hotel must complete Resend setup (`deployment.md`). |
| I4 | **No Cloudflare zone.** The site runs only on `pages.dev`, so WAF managed rules, rate-limiting rules, Bot Fight Mode and custom firewall rules cannot be configured. Platform DDoS protection and TLS for `pages.dev` are provided by Cloudflare automatically. |
| I5 | **No hosted repository or CI.** When the code moves to GitHub, enable Dependabot alerts and security updates, secret scanning with push protection, and branch protection. Deploy with a scoped API token (*Cloudflare Pages: Edit* only). |
| I6 | 29 of the 34 remaining `npm audit` entries come from **Lighthouse**, a local development QA tool that is not part of the website or its build output. |
| I7 | KV-based counters are read-modify-write and not atomic; under a burst, a few requests beyond the limit may get through. That's acceptable for this traffic; a WAF rate-limiting rule is exact. |
| I8 | Guest messages are untrusted plain text: escaped in the HTML email and never interpreted. Staff should still treat links in messages with caution (`security-incident-response.md`). |
| I9 | Analytics sends only event names and non-personal context (apartment slug, page locale), never form values. It is currently disabled. If it is enabled, the CSP is extended automatically at build time. |

---

## 4. Test results

All tests are automated and repeatable:
- `scripts/qa-security.mjs` (new)
- `scripts/qa-journeys.mjs`
- `scripts/qa-browser.mjs`
- `scripts/qa-reveals.mjs`
- `scripts/check-build.mjs`

### 4.1 Security suite, local: 66 / 66 passed
Run against `wrangler pages dev` (the real Pages runtime) with a mock email API on `127.0.0.1:8799`, so delivery could be observed without sending real email.

| # | Test case | Expected | Actual | Result |
|---|---|---|---|---|
| 1–5 | Security headers on `/`, `/ar`, `/reservations`, an apartment page and a 404 | CSP without `'unsafe-inline'` scripts, `frame-ancestors 'none'`, `object-src 'none'`, HSTS, nosniff, XFO DENY, Referrer-Policy, Permissions-Policy, COOP | All 10 present on each | Pass |
| 6–10 | GET / PUT / DELETE / PATCH / OPTIONS on `/api/enquiry` from a foreign origin | 405, `Allow: POST`, no `Access-Control-Allow-Origin` | As expected | Pass |
| 11 | Cross-site POST (`Origin: https://evil.example`) | 403, no CORS grant | 403 | Pass |
| 12 | `Origin: null` | 403 (was 500) | 403 | Pass |
| 13 | `Sec-Fetch-Site: cross-site` | 403 | 403 | Pass |
| 14–15 | `text/plain`, and `text/plain; application/json` | 415 | 415 | Pass |
| 16 | 20 KB body with Content-Length | 413 | 413 | Pass |
| 17–18 | Malformed JSON; JSON array | 400 | 400 | Pass |
| 19 | Honeypot filled | 200 (silent), not delivered | 200, 0 emails | Pass |
| 20–21 | Submitted in < 2.5 s; `startedAt` missing | 400 `too_fast` (no fake success) | 400 | Pass |
| 22 | Error-response hygiene | JSON, no-store, nosniff, CSP none, no stack or paths | As expected | Pass |
| 23 | Secrets in served HTML/JS; `/.env`, `/.dev.vars`, `/wrangler.toml`, `/package.json`, `/.git/config` and source files fetchable | None | None found; none served | Pass |
| 24–48 | 25 invalid inputs: email without `@`, **CRLF/Bcc header injection**, markup in email, email > 254; `<script>` in name, URL in name, name > 120, **name as `{"$gt":""}` (NoSQL operator)**; message > 2,000; letters in phone; 2026-02-31; past date; > 2 years ahead; departure before arrival; > 90 nights; adults 0 / 999 / −1 / 2.5 / "3abc"; children 11; missing child age; child age 25; unknown apartment; no consent | 422 naming the right field | All 25 as expected | Pass |
| 49 | Mass assignment (`isAdmin: true`) | 400 `unexpected_field` | 400 | Pass |
| 50 | Unknown `kind: "admin"` | 400 | 400 | Pass |
| 51 | `__proto__` key (prototype pollution) | 400 | 400 | Pass |
| 52 | Invalid UTF-8 body | 400 | 400 | Pass |
| 53 | 40 KB chunked body without Content-Length | 413 | 413 | Pass |
| 54 | Valid enquiry | 200, exactly one email | 200, +1 | Pass |
| 55 | `<img src=x onerror=…>` in the message | Escaped in the HTML email | `&lt;img …&gt;` | Pass |
| 56 | `'; DROP TABLE …;--`, `{"$ne":null}`, `$(rm -rf /)`, `` `id` `` | Inert plain text (there is no database or shell) | Carried verbatim in the text part | Pass |
| 57 | Email headers | Single-line subject; `reply_to` = guest | As expected | Pass |
| 58 | API key handling | Sent only to the email API as a Bearer token | As expected | Pass |
| 59 | Same `submissionId` sent twice, then a new one | Delivered, ignored (`duplicate:true`), delivered | 2 emails | Pass |
| 60 | Idempotency key forwarded | Header present | Present | Pass |
| 61 | Honeypot under both field names | Never delivered | 0 emails | Pass |
| 62 | Per-email limit | 200, 200, 200, 429 | As expected | Pass |
| 63 | Per-IP limit | 6th request 429, `Retry-After: 3600` | As expected | Pass |
| 64 | Rate-limited requests | Not delivered | Exactly 4 emails | Pass |
| 65–66 | Turnstile on: no token; forged token | 400 `challenge_failed` (server-side siteverify) | 400 | Pass |

### 4.2 Security suite, remote: preview 25/25 · production 25/25
These are safe checks only: no valid enquiry is sent, so nothing can be delivered.
- Headers on 5 pages.
- Methods and CORS, and origin and content-type checks.
- Body size, malformed JSON and spam traps.
- Error hygiene and the secret and sensitive-path scan.
- One invalid enquiry (422), and HTTP → HTTPS (301).

**Production before the fix scored 7/25.** The failures confirmed:
- M1 (`Origin: null` → 500), M3 (fake success), M4 (999 adults accepted), M6 (`'unsafe-inline'`), L1 (no API headers) and L3 (content-type trick).

Some valid test payloads reached the old code's "email not configured" stop (503). No email could be sent, because production has no email key (checked before testing). With email configured, the old code would have delivered them.

### 4.3 Regression results
| Suite | Result |
|---|---|
| Production build + `check-build` (links, SEO, JSON-LD, redirects, CSP placeholder, `'unsafe-inline'`, secrets, source maps) | All passed |
| Function type-check (`tsc`) | Passed |
| Reservation and gallery journeys (real browser and real function: validation, steppers, duplicate-click guard, honest failure with mailto, draft restore, lightbox, mobile menu) | 31/31 |
| Browser sweep under the enforced CSP: 40 English/Arabic pages × 8 widths (360–1440) | No console errors (so no CSP violations), failed requests, broken images, overflow or CLS > 0.1 |
| Scroll reveals, 20 pages × 2 widths | 544/544 visible |
| Embeds under the CSP (map, 2 video players, lightbox), local, preview and production | All load, 0 violations |
| Lighthouse on production (`/`, `/ar`, `/reservations`, `/contact`) | Accessibility, Best Practices and SEO all 100 |

---

## 5. Dependency audit (`npm audit`, after changes)

34 advisories remain (1 critical, 12 high, 20 moderate, 1 low), down from 38. None is in code served to visitors. The enquiry function has no third-party runtime dependencies.

| Origin | Advisories | Exposure | Decision |
|---|---|---|---|
| `lighthouse` (development QA tool) | 29 (9 high, 20 moderate) | Developer machine only; not part of the build | Accepted; update with the next tooling refresh |
| `astro` + `esbuild` + `zod` + `zod-to-ts` | 4 (1 critical, 2 high, 1 low) | Build-time only for this static site (M8) | Accepted with mitigation; Astro 7 upgrade planned |
| `sharp` | 1 high | Build-time only, trusted images (L10) | Accepted |
| `wrangler` + `miniflare` + `undici` + `ws` | 4 → **0** | Developer machine / deploys | **Fixed** (M7) |

`package-lock.json` is committed and was regenerated by npm. All direct dependencies are pinned to exact versions.

---

## 6. Remaining actions that require the owner
See `production-security-checklist.md` for step-by-step instructions:
1. Set up email delivery: Resend account, domain DNS at prosmart-it.net, and the `RESEND_API_KEY` secret.
2. ~~Create and bind the KV namespace `RATE_LIMIT`~~: done on 2026-11-01 and verified live (H1, M5).
3. Enable Turnstile: site key at build time, secret in Cloudflare (H1).
4. ~~Protect preview deployments with Cloudflare Access~~: done on 2026-11-01 and verified (L11).
5. When moving `sharksbayoasis.com` to Cloudflare:
   - WAF managed rules and a rate-limiting rule for `/api/enquiry`;
   - Bot Fight Mode;
   - "Always Use HTTPS" and minimum TLS 1.2;
   - then consider HSTS `includeSubDomains` (L5, I4).
6. When the code is hosted on GitHub: Dependabot, secret scanning with push protection, branch protection and a scoped deploy token (I5).
