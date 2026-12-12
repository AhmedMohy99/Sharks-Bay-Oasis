# Deployment — Cloudflare Pages

## Why this architecture

| Need | Solution | Why |
|---|---|---|
| Fast pages worldwide | Static HTML on Cloudflare's CDN | No server to render pages, so TTFB is just the edge cache |
| Enquiry delivery | One Pages Function (`/api/enquiry`) + Resend email API | The only dynamic need; no database to secure or back up |
| Spam protection | Honeypot + minimum fill time + per-IP rate limit + optional Turnstile | Invisible to guests by default |
| Content updates | Typed content files in Git (see `content-editing.md`) | No CMS attack surface, no runtime cost |

## 1. Create the Pages project

1. Push this repository to GitHub/GitLab.
2. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git**.
3. Build settings:
   - Framework preset: **Astro**
   - Build command: `npm run build`
   - Output directory: `dist`
   - Environment variable `NODE_VERSION` = `22`
4. Add the custom domain `www.sharksbayoasis.com`. Also add the apex `sharksbayoasis.com` with a **Redirect Rule** (apex → `https://www.sharksbayoasis.com/$1`, 301). Turn on **Always Use HTTPS**.

`wrangler.toml` already declares `pages_build_output_dir`, the non-secret vars, and the optional KV binding.

## 2. Configure email delivery (required for enquiries)

Until this is done, the form shows an honest "could not be sent". It offers a one-click **"Send it by email instead"** button, which opens the guest's email app with the full enquiry addressed to reservations, plus both phone numbers. It never shows a false confirmation.

The current Pages project is **`sharks-bay-oasis-website`** (https://sharks-bay-oasis-website.pages.dev). The separate `sharks-bay-oasis` project is the restaurant's digital menu, so never deploy the website to it.

1. Create a [Resend](https://resend.com) account and add **sharksbayoasis.com** as a sending domain. Add the DNS records it gives (SPF/DKIM, usually TXT and CNAME) wherever the domain's DNS is hosted. As of Oct 2026 that is **prosmart-it.net** (nameservers `ns3`/`ns4.prosmart-it.net`), not Cloudflare. The existing MX records (`mail.sharksbayoasis.com`) stay untouched.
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
- [ ] Submit `https://www.sharksbayoasis.com/sitemap.xml` in Google Search Console (Domain property); request indexing of `/` and `/ar`
- [ ] Validate one apartment page and the homepage in Google's Rich Results Test
- [ ] If GA4 is enabled: check events in DebugView (`analytics.md`)
- [ ] After 28 days, review Core Web Vitals field data in Search Console

## Backup & recovery

All content and code live in Git, so every Cloudflare deployment is immutable and can be rolled back in one click (Pages → Deployments → *Rollback*). There is no database. Enquiries live in the reservations mailbox; back that mailbox up as part of normal email retention.
