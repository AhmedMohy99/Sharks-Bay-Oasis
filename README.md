# Shark's Bay Oasis — website

Source code for the Shark's Bay Oasis website (Shark's Bay, Sharm El Sheikh): the public site in
English (`/`) and Arabic, right-to-left (`/ar`), plus the staff admin at `/admin`.

- **Public site:** an Astro static site. 54 pages are pre-rendered, images are served as responsive AVIF/WebP, and fonts are self-hosted.
- **Backend:** Cloudflare Pages Functions handle enquiry email, the admin API, first-party analytics, the media library and edge content edits.
- **Data:** one Cloudflare D1 (SQLite) database holds admin accounts, the audit log, settings, stored enquiries, analytics and content edits. Two KV namespaces hold rate-limit counters and media files.
- **No booking engine and no prices.** Visitors send an availability enquiry, and the reservations team replies with a quote.

## Technology stack

| Layer | Technology |
|---|---|
| Framework | [Astro 5](https://astro.build) (static output), TypeScript |
| Styling | Plain CSS (`src/styles/global.css` and component `<style>` blocks); no CSS framework |
| Fonts | `@fontsource` packages: Cormorant Garamond, Manrope, El Messiri, IBM Plex Sans Arabic |
| Images | `astro:assets` + `sharp` (AVIF/WebP/JPEG at build time) |
| Hosting | Cloudflare Pages (published by GitHub Actions using Wrangler; the Pages project is not Git-connected) |
| Server code | Cloudflare Pages Functions (`functions/`, shared code in `src/server/`) |
| Database | Cloudflare D1 (`migrations/`) |
| Storage | Cloudflare KV: `RATE_LIMIT` (enquiry limits) and `MEDIA` (admin media library) |
| Email | [Resend](https://resend.com) HTTP API, used only by `functions/api/enquiry.ts` |
| Spam protection | Cloudflare Turnstile (optional) and a honeypot field |
| QA | Node scripts in `scripts/` using Puppeteer/Chrome, and Lighthouse |

## Requirements

- Node.js **20.3 or newer** (Node 22 LTS recommended) and npm.
- Google Chrome, only for the browser QA scripts (`qa:browser`, `qa:journeys`, `qa:reveals`).
- A Cloudflare account with access to the project, **only** if you deploy. Local development needs no account.

## Install

```bash
git clone https://github.com/<owner>/<repo>.git
cd <repo>
npm ci
```

## Configure your local environment

Copy the examples and fill in **your own** values. Both files are git-ignored. Never commit them.

```bash
cp .env.example .env          # build-time, public values
```

Create `.dev.vars` (runtime secrets for the local Cloudflare runtime):

```
RESEND_API_KEY=your-own-test-key
# TURNSTILE_SECRET=...
```

### Environment variables

| Name | Where | Required | What it is |
|---|---|---|---|
| `PUBLIC_GA4_ID` | `.env` (build) | No | Google Analytics 4 measurement ID. Empty = no GA4. Public by design. |
| `PUBLIC_TURNSTILE_SITE_KEY` | `.env` (build) | No | Cloudflare Turnstile **site** key. Empty = no challenge widget. Public by design. |
| `RESEND_API_KEY` | Cloudflare secret / `.dev.vars` | For enquiry email | Resend API key used to send enquiry emails. **Secret.** |
| `TURNSTILE_SECRET` | Cloudflare secret / `.dev.vars` | Only with Turnstile | Turnstile **secret** key for server-side verification. **Secret.** |
| `ENQUIRY_TO` | `wrangler.toml` `[vars]` | Yes | Address that receives enquiries. |
| `ENQUIRY_FROM` | `wrangler.toml` `[vars]` | Yes | Sender; must be on a domain verified with Resend. |
| `RESEND_API_URL` | `.dev.vars` / CLI binding | No (testing) | Overrides the Resend endpoint. Honoured only for loopback addresses, so tests can capture emails locally. |
| `ENQUIRY_IP_LIMIT`, `ENQUIRY_EMAIL_LIMIT` | `.dev.vars` / CLI binding | No (testing) | Raise the enquiry rate limits for local QA runs. |
| `SBO_ADMIN_PASSWORD` | Your shell only | Only for `admin-create-user.mjs --shared` | Shared staff password; read from the environment, hashed, never stored in plain text. |

Bindings in `wrangler.toml` (`DB`, `RATE_LIMIT`, `MEDIA`) are Cloudflare resource IDs. They are not
credentials and do nothing without access to the Cloudflare account. Production secrets live only in
the Cloudflare dashboard (Pages project → Settings → Variables and Secrets).

## Run locally

**Pages only (fast, hot reload):**

```bash
npm run dev            # http://localhost:4321
```

`astro dev` does not run the Functions, so enquiries, `/admin` and analytics do not work in this mode.

**Full site with the Cloudflare runtime (Functions, D1, KV, redirects, headers):**

```bash
npm run build
npx wrangler d1 migrations apply sbo-site --local          # first time: create the local database
npm run preview                                            # http://127.0.0.1:8788
```

Wrangler keeps local D1/KV data in `.wrangler/` (git-ignored). Nothing touches the production database.

**Admin sign-in locally:** create a user in the *local* database. A temporary password is shown
once in the terminal.

```bash
node scripts/admin-create-user.mjs --name "Your Name" --email you@example.com --target local --persist-to .wrangler/state
```

## Build and checks

```bash
npm run build          # astro build + CMS keys (scripts/cms-annotate.mjs) + CSP/security headers
npm run check          # astro check + TypeScript for src and functions
npm run qa             # build + scripts/check-build.mjs (links, redirects, sitemap, headers, secret patterns)
npm run qa:browser     # needs `npm run preview` running: console errors, broken images, overflow, CLS
npm run qa:journeys    # needs the preview: enquiry, menu, gallery and language journeys
npm run qa:admin       # needs the preview and a local admin: sign-in, roles, CSRF, audit
```

## Deployment

Deployment is **automatic** through GitHub Actions ([.github/workflows/deploy.yml](.github/workflows/deploy.yml))
into the existing Cloudflare Pages project `sharks-bay-oasis-website`:

| You push to | Result |
|---|---|
| Pull requests targeting `main` | Build and QA checks only; no production deployment |
| `main` | **Production**: build, QA, then deploy to `sharks-bay-oasis-website` |
| Other branches | No automatic production deployment |

Pull-request runs install, build and run `scripts/check-build.mjs` without publishing. A push or manual run on `main` applies any pending files in `migrations/` to the production D1 database, then deploys only if the migrations and all build checks pass. The weekly scheduled run rebuilds and refreshes the Astro image cache but does **not** publish. Follow progress in the repository's **Actions** tab.

**Recommended workflow for a change:**

```bash
git checkout -b fix/short-description      # work on a branch (never deploys)
# ...edit, then test locally:
npm run build && node scripts/check-build.mjs
npm run preview                            # full site incl. Functions at http://127.0.0.1:8788
git push -u origin fix/short-description
# open a pull request for review; merging into main deploys to production automatically
```

**Only approved work goes into `main`**, because everything merged there goes live. Branches such as
`wip/booking-search` never deploy.

Settings → Secrets and variables → Actions holds:

- secret `CLOUDFLARE_API_TOKEN`: a Cloudflare API token limited to *Account → Cloudflare Pages → Edit*. Never put it in code.
- secret `CLOUDFLARE_ACCOUNT_ID`

Both secrets are required for a production deployment. If either is missing, the deploy step fails with a clear error; there is no `DEPLOY_ENABLED` variable.

The first build on a fresh runner encodes every photo (about 75 minutes). The encoded images are cached, so later builds take a few minutes. A weekly scheduled build refreshes this cache without deploying.

A preview link can still be made by hand with your own Cloudflare login (it never touches production):

```bash
npx wrangler pages deploy dist --project-name sharks-bay-oasis-website --branch <preview-name>
```

> ⚠️ `npm run deploy` runs `wrangler pages deploy dist` without `--branch`. Wrangler then picks the
> branch from your current Git branch, which can publish to **production**. Use the pipeline instead.

Production migrations are applied automatically by the `main` deployment workflow, after build checks and immediately before publishing. The Cloudflare API token therefore needs D1 edit permissions in addition to Pages edit permissions. To apply migrations to the isolated preview database manually (after confirming the staging database ID in `wrangler.toml`):

```bash
npx wrangler d1 migrations apply sbo-site-staging --remote --env preview
npx wrangler d1 migrations apply sbo-site --remote
```

You need your own Cloudflare login (`npx wrangler login`) with access to the account. Never commit
API tokens. More detail is in [docs/deployment.md](docs/deployment.md) and
[docs/production-security-checklist.md](docs/production-security-checklist.md).

## Project structure

```
├── src/
│   ├── pages/[...locale]/   Every public page; each file renders in English (/) and Arabic (/ar)
│   ├── pages/admin/         The /admin single-page app shell
│   ├── components/          Header, footer, photos, gallery/lightbox, enquiry form, map, day/ sections
│   ├── layouts/Base.astro   HTML shell, SEO tags, preloads
│   ├── content/             ALL editable content: site.ts (contacts), pages.ts, accommodation.ts,
│   │                        experiences.ts, history.ts, gallery.ts, photos.ts (alt text, credits)
│   ├── assets/photos/       Photo masters (resized and converted at build time)
│   ├── assets/brand/        Logo and brand marks
│   ├── i18n/                Locale helpers and interface strings (EN/AR)
│   ├── lib/                 Shared helpers: photo registry, art direction, routes, schema.org, enquiry validation
│   ├── scripts/             Browser scripts: site behaviour, sunrise intro, analytics tracker
│   ├── server/              Server code used by functions/: auth, admin API, CMS, media, analytics, enquiries
│   ├── admin/               Admin app (views, styles)
│   └── styles/global.css    Design tokens and global styles
├── functions/               Cloudflare Pages Functions (routes): api/enquiry, api/admin, api/collect,
│                            api/csp-report, media/, and _middleware.ts (edge content edits, headers)
├── migrations/              D1 schema migrations (schema only, no data)
├── public/                  Static files: _redirects (old-site 301s), _headers, robots, icons, logo, manifest
├── scripts/                 Build steps (cms-annotate, security-headers), QA, photo import, admin setup
├── docs/                    Architecture, security, deployment, content editing, QA reports, photo credits
├── raw/                     Text extracted from the old website (reference only)
├── reports/                 Lighthouse summaries
├── astro.config.mjs         Astro configuration
├── wrangler.toml            Cloudflare Pages project, bindings and non-secret vars
└── .env.example             Public build-time variables (copy to .env)
```

## Editing content

Most text, photos and contact details live in `src/content/*.ts` as `{ en, ar }` pairs. Change them
there, rebuild and deploy. Staff can also edit text and photos live from **/admin → Website editor**.
Those edits are stored in D1 and applied at the edge by `functions/_middleware.ts`; see
[docs/content-editing.md](docs/content-editing.md).

Photos: add the file under `src/assets/photos/<category>/` and an entry in `src/content/photos.ts`.
Third-party photos must carry a `credit` (see [docs/photo-credits.md](docs/photo-credits.md); the
diving photos are CC BY-SA 4.0 and must keep their visible credit).

## Technical notes

- **Arabic/RTL:** layouts use logical CSS properties (`inline-start`/`end`). Check both languages after any layout change.
- **Security:** a strict Content-Security-Policy is generated at build time (`scripts/security-headers.mjs`). Inline scripts must be static so their hashes match. The build check fails if a secret-shaped string appears in `dist/`. See [docs/security-architecture.md](docs/security-architecture.md).
- **CMS keys:** `scripts/cms-annotate.mjs` tags editable elements after the build. Elements marked `data-no-cms` (e.g. licence credits) cannot be edited in the admin.
- **Windows:** `astro.config.mjs` sets `vite.resolve.preserveSymlinks: true` to work around redirected `AppData` paths. It is harmless elsewhere.
- **Never test against production data.** Use `--local` or the staging database (`--env preview`).

## Documentation index

- [docs/deployment.md](docs/deployment.md): Cloudflare setup, email, launch checklist, backup and recovery
- [docs/admin-platform-plan.md](docs/admin-platform-plan.md): admin roles, sessions, CMS design
- [docs/security-architecture.md](docs/security-architecture.md), [docs/security-audit.md](docs/security-audit.md), [docs/security-incident-response.md](docs/security-incident-response.md)
- [docs/content-editing.md](docs/content-editing.md), [docs/analytics.md](docs/analytics.md)
- [docs/photo-credits.md](docs/photo-credits.md), [docs/sharks-bay-oasis-master-image-map.md](docs/sharks-bay-oasis-master-image-map.md)
- [docs/our-history.md](docs/our-history.md), [docs/heritage-story.md](docs/heritage-story.md)
- [docs/final-website-qa-report.md](docs/final-website-qa-report.md), [docs/PRODUCTION-READINESS-REPORT.md](docs/PRODUCTION-READINESS-REPORT.md)
