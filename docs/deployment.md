# Deployment — Cloudflare Pages

## Why this architecture

| Need | Solution | Why |
|---|---|---|
| Fast pages worldwide | Static HTML on Cloudflare's CDN | No server to render pages, so TTFB is just the edge cache |
| Enquiry delivery | Pages Functions + D1 + Resend email API | Enquiries are stored in D1 for the staff reservations dashboard and optionally emailed |
| Spam protection | Honeypot + minimum fill time + per-IP rate limit + optional Turnstile | Invisible to guests by default |
| Content updates | Typed content files in Git plus D1-backed admin CMS | Staff edits are stored in D1 and applied by the Pages middleware |

## 1. Existing Pages project and domain

The existing Cloudflare Pages project is **`sharks-bay-oasis-website`**. GitHub Actions builds the repository and uploads `dist/` with Wrangler; do not create a second Pages project or connect this project to a separate Git build pipeline.

The intended public domain is **`https://sharksbayoasis.com/`** (apex). Add both `sharksbayoasis.com` and `www.sharksbayoasis.com` under **Workers & Pages → sharks-bay-oasis-website → Custom domains**. Configure `www` to redirect permanently to the apex domain. Keep the separate old-site domain **`sharkbayoasis.com`** untouched; it is not the new site's canonical domain.

The canonical URL is configured in `astro.config.mjs`. Cloudflare must have the custom domains attached in the Pages dashboard before relying on DNS records. Preserve existing mail-related DNS records when changing DNS. Turn on **Always Use HTTPS**.

The repository workflow requires GitHub Actions secrets `CLOUDFLARE_API_TOKEN` (Account → Cloudflare Pages → Edit and D1 → Edit) and `CLOUDFLARE_ACCOUNT_ID`. Pull requests run build and QA only; pushes to `main` apply pending production D1 migrations and then publish. The weekly schedule refreshes the build cache but does not publish.

`wrangler.toml` already declares `pages_build_output_dir`, the non-secret vars, and the optional KV binding.

## 2. Configure email delivery (required for enquiries)

Until this is done, the form shows an honest "could not be sent". It offers a one-click **"Send it by email instead"** button, which opens the guest's email app with the full enquiry addressed to reservations, plus both phone numbers. It never shows a false confirmation.

The current Pages project is **`sharks-bay-oasis-website`** (https://sharks-bay-oasis-website.pages.dev). The separate `sharks-bay-oasis` project is the restaurant's digital menu, so never deploy the website to it.

1. Create a [Resend](https://resend.com) account and add **sharksbayoasis.com** as a sending domain. Add the DNS records it gives (SPF/DKIM, usually TXT and CNAME) wherever the domain's DNS is hosted. Add the SPF/DKIM records supplied by Resend at the active DNS provider. Do not remove or overwrite existing MX, SPF, DKIM or DMARC records used by the reservations mailbox.
2. Pages project → **Settings → Variables and Secrets** (Production *and* Preview):

| Name | Type | Value |
|---|---|---|
| `RESEND_API_KEY` | Secret | `re_…` |
| `ENQUIRY_TO` | Variable | `reservation@sharksbayoasis.com` (comma-separate several) |
| `ENQUIRY_FROM` | Variable | `Shark's Bay Oasis Website <website@sharksbayoasis.com>` (must be on the verified domain) |

Guests' addresses are set as **Reply-To**, so the team simply replies to the email.

Another provider can be swapped in by changing the `fetch` call in `functions/api/enquiry.ts`.

## 3. Optional hardening

- **Turnstile:** create a widget (Cloudflare → Turnstile). Set `PUBLIC_TURNSTILE_SITE_KEY` as a build variable and `TURNSTILE_SECRET` as a secret. The widget appears only when a check is needed.
- **Durable rate limiting:** `npx wrangler kv namespace create RATE_LIMIT`, then paste the id into `wrangler.toml`. Without KV, limiting is per edge isolate (best effort).
- **Analytics:** set `PUBLIC_GA4_ID` (see `analytics.md`). The CSP in `public/_headers` already allows Google Analytics.

## 4. Caching

- `/_astro/*` (hashed CSS/JS/images/fonts): `max-age=31536000, immutable`.
- HTML: Cloudflare Pages default (revalidated at the edge on every deploy).
- `/api/*`: `no-store`.

## 5. Launch checklist

- [ ] Resend domain verified; send a real test enquiry from `/reservations` and `/ar/reservations`, and confirm it arrives at reservations@
- [ ] The resort confirms items in `content-inventory.md` §6 (sizes, policies, pools, spa, Basata Café)
- [ ] Privacy and cancellation policy wording approved
- [ ] DNS cut-over, then spot-check redirects: `/room`, `/service/diving`, `/gallery/roomes`, `/video`, one Arabic `/ar/service/…` URL
- [ ] Submit `https://sharksbayoasis.com/sitemap.xml` in Google Search Console (Domain property); request indexing of `/` and `/ar`
- [ ] Validate one apartment page and the homepage in Google's Rich Results Test
- [ ] If GA4 is enabled: check events in DebugView (`analytics.md`)
- [ ] After 28 days, review Core Web Vitals field data in Search Console

## Backup & recovery

Code and static content live in Git. Admin accounts, enquiries, analytics and CMS edits live in Cloudflare D1; media bytes and rate-limit counters live in KV. Back up the production D1 database and the reservations mailbox as part of normal operations. A Pages rollback restores application code but does not roll back database migrations; migrations must remain backward-compatible with the previous deployed code.
