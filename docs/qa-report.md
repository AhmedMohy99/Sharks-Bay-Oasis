# QA report — 31 October 2026

Everything below was measured locally against the production build (`dist/`) served by **Wrangler's Cloudflare Pages runtime** (`npm run preview`). The site has **not been deployed yet**, so there is no field data (CrUX) and no live TTFB.

## Automated build checks — `npm run qa`

`scripts/check-build.mjs` over all 53 generated pages: **all checks passed**.

- 4,241 internal links and image/srcset assets resolve
- 43 redirects in `_redirects` are all 301s, all point at existing pages, and none shadows a real page
- 52 sitemap URLs (26 EN + 26 AR, each with hreflang en/ar/x-default) exist
- Every page has a unique `<title>` and meta description, exactly one `<h1>`, canonical, hreflang, `lang`/`dir`, and valid JSON-LD
- Every `<img>` has alt text (decorative images use `alt=""`)
- No "0 EGP", price, rating or star markup anywhere

## Enquiry backend (Pages Function on the local Cloudflare runtime)

| Case | Result |
|---|---|
| `GET /api/enquiry` | 405 |
| Invalid fields (short name, bad email, past dates, departure before arrival, 0 adults, no consent) | 422, field list returned and shown inline |
| Honeypot filled / submitted < 2.5 s after load | 200 `{ok:true}` silently, **not delivered**, logged as `enquiry_spam_dropped` |
| Cross-origin `Origin` header | 403 |
| Non-JSON body | 415 |
| Valid, email provider **not configured** | 503 `not_configured`; the page shows "could not be sent" plus phone and email; the form keeps its values |
| Valid, provider key **invalid** (real call to Resend → 401) | 502 `delivery_failed`, same honest UI |
| 6th request from one IP within an hour | 429 |
| Logs | Contain only event names and status codes, no personal data |

**Not tested:** real delivery to the inbox. That needs the resort's Resend account and domain verification (see `deployment.md` step 2). The success screen was checked by stubbing the response in the browser: in Arabic it showed the thank-you heading, moved focus to it, and stated "not confirmed until written confirmation".

## Front-end behaviour (checked in the browser)

- Prefill from URL (`?checkIn=…&checkOut=…&adults=…&children=…&apartment=…`) works. The children's-ages field appears when children > 0, and departure auto-advances after arrival.
- Client validation puts a summary in `role="alert"`, sets `aria-invalid` on fields, and focuses the first invalid field.
- Old URLs redirect, e.g. `/room/one-bedroom-apartment/one-bedroom-apartment` → `/accommodation/one-bedroom-apartment` (301) and the encoded Arabic `/ar/service/غوص` → `/ar/experiences/diving` (301). Unknown URLs return the custom 404 (status 404).
- Security headers (CSP, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy) are served.

## Responsive

No horizontal overflow across 28 pages (EN + AR, including forms, gallery, apartment, experience, legal and 404 pages) at **320, 375, 390, 768 and 1024 px**. Screenshots were reviewed at 375 px and 1440 px. Two bugs were found and fixed: the mobile header was too wide, and the RTL honeypot field stretched the page to 10,000 px.

**Not yet done:** screenshots at 1920 px, and testing on physical iOS/Android devices.

## Lighthouse (mobile, simulated Slow 4G, Lighthouse 12.8)

| Page | Perf | A11y | Best pr. | SEO | LCP | CLS | TBT | FCP | Weight |
|---|---|---|---|---|---|---|---|---|---|
| Home (EN) | 94 | 100 | 100 | 100 | 2.9 s | 0 | 0 ms | 1.4 s | 421 KB |
| Home (AR) | 90 | 100 | 100 | 100 | 3.4 s | 0 | 60 ms | 1.9 s | 572 KB |
| Apartments overview | 99 | 100 | 100 | 100 | 2.0 s | 0 | 0 ms | 1.2 s | 319 KB |
| Apartment detail (EN) | 99 | 100 | 100 | 100 | 1.9 s | 0 | 0 ms | 1.2 s | 449 KB |
| Apartment detail (AR) | 96 | 100 | 100 | 100 | 2.5 s | 0.002 | 0 ms | 1.9 s | 533 KB |
| Experience: diving | 99 | 100 | 100 | 100 | 2.0 s | 0 | 0 ms | 1.2 s | 955 KB* |
| Gallery | 92 | 100 | 100 | 100 | 3.2 s | 0 | 0 ms | 1.4 s | 834 KB* |
| Contact | 99 | 100 | 100 | 100 | 1.7 s | 0 | 10 ms | 1.4 s | 172 KB |
| Reservations | 99 | 100 | 100 | 100 | 1.7 s | 0 | 0 ms | 1.4 s | 145 KB |

\* Weight counts lazy images loaded during Lighthouse's full-page pass, not what loads on the first screen.

Rows for the overview, EN apartment, diving, contact and reservations pages were measured *before* the last round of font and CSS optimisations. Those changes only reduce work, but these rows weren't re-run. TTFB isn't shown because local numbers are meaningless for production.

**INP** can't be measured in a lab. The proxy, Total Blocking Time, is 0–60 ms on every page, and each page ships about 10 KB of JavaScript.

### Fixes made because of these runs

- Gallery CLS dropped from 0.164 to 0 after adding metric-matched fallback fonts (computed from Capsize metrics).
- The Arabic display font (Amiri, 99 KB) was replaced by IBM Plex Sans Arabic, which Arabic pages already load. The Arabic apartment page went from 84 to 96.
- CSS is inlined (18 KB brotli HTML), removing a render-blocking request.
- Only the wordmark font is preloaded.
- Accessibility went from 88–95 to 100: the menu button got a name, logo links no longer have mismatched labels, a stray empty link caused by a `<template>` parsing bug was removed, and the coral and stone tokens were darkened to pass AA contrast on sand.
- A tiny inlined font was blocked by CSP; `font-src data:` was allowed.

### Remaining performance notes

- On the homepages, LCP under simulated Slow 4G is 2.9 s (EN) and 3.4 s (AR), so both are over the 2.5 s target. The LCP element is the header wordmark's text: Chrome ignores the low-entropy full-screen hero image as an LCP candidate. That text waits on its web font while the hero image competes for bandwidth. Real devices on 4G or Wi-Fi with Cloudflare's edge cache should do better, but **confirm with field data** (Search Console → Core Web Vitals, 28 days after launch).
- If field LCP is over 2.5 s, the next step is a smaller first-screen hero for mobile (currently a 640 px AVIF), or `font-display: optional` for the wordmark.
- The largest available hero photo is 1400 × 500. On 1920 px+ screens it is upscaled slightly; a higher-resolution original would improve sharpness.

## Not covered

- Real email delivery (needs credentials)
- GA4 events in DebugView (no property configured)
- Turnstile (no site key)
- Cross-browser runs in Safari and Firefox
- A screen reader walkthrough beyond Lighthouse/axe checks
