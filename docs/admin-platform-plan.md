# Admin platform: audit, architecture and build plan

Status: **proposal, awaiting approval** (2026-11-02). Nothing in this document has been built yet.

## 1. Audit: what exists today

| Area | Today | What it means for the admin platform |
|---|---|---|
| Public site | Astro 5, fully static: 55 pre-rendered pages (EN + AR), on Cloudflare Pages project `sharks-bay-oasis-website`. | It's fast, but every word and photo is compiled in at build time. |
| Content | 825 lines of TypeScript in `src/content/` (`site`, `pages`, `accommodation`, `experiences`, `gallery`, `photos`). Photos are optimised at build time into AVIF/WebP size sets. | This is a clean, structured model that maps directly onto database records. |
| Backend | Two Pages Functions: `POST /api/enquiry` (validation, rate limits, email via Resend) and `/api/csp-report`. | It's a good base: the enquiry endpoint's security layer is reused as is. |
| Storage | One KV namespace (`RATE_LIMIT`). **No database.** | We need to create a D1 database. |
| Enquiries | **Not stored anywhere.** They're emailed only, and Resend isn't configured, so today the form honestly shows "couldn't send" with the phone and email. | Storing enquiries in the database makes them work **without** an email provider. Email then becomes an optional notification. |
| Analytics | Google Analytics 4 can be switched on but is off. There are 43 `data-track` hooks on CTAs (booking 14, phone 11, email 6, directions 4, WhatsApp, gallery, video, map). | The new tracker reuses these hooks, so most event points are already in place. |
| Cloudflare account | Wrangler permissions include D1, KV, Pages, Turnstile, Queues and Workers. **R2 is not enabled.** There's no domain zone (`*.pages.dev` only). Access already protects previews. | D1 and Turnstile can be set up directly. R2, used for video uploads, needs the owner to enable it. |
| Reference projects | `Desktop/sharks-bay-menu`: D1, PBKDF2 password login, sessions, login lockout, browser-resized photos stored in D1, a separate staging database. `Desktop/WeWave Website`: D1 analytics (`a_event`, `a_session`), a 30-minute session gap and a heatmap API. | Proven patterns from the owner's own projects. I adapt them rather than invent new ones. |

## 2. Architecture

```
Public site (static, unchanged speed)          /admin (private, noindex)
  ├─ consent banner (new)                         ├─ login → httpOnly session cookie
  ├─ tracker.js (~4 KB, only after consent) ─┐    └─ dashboard app ──► /api/admin/*  (auth + role check on every call)
  └─ enquiry form ──► /api/enquiry ──┐       │                               │
                                     ▼       ▼                               ▼
                         D1 "sbo-site" (prod) / "sbo-site-staging" (previews)
                         content · revisions · media · enquiries · notes · history
                         users · sessions · audit · a_visitor · a_session · a_event · rollups
```

### 2.1 Admin access and security
- **Login:** a named account per staff member (email and password), hashed with PBKDF2-SHA256 using a per-user salt (the menu's pattern). Lockout after repeated failures, per account and per IP.
- **Session:** a random token in a `__Host-` cookie (HttpOnly, Secure, SameSite=Strict). It expires after 30 minutes idle and 12 hours at most. Logging out revokes it on the server.
- **CSRF:** every state-changing request needs a matching `X-CSRF` header (double submit) **and** a same-origin `Origin`.
- **Roles, enforced on the server for every endpoint:**

| Role | CMS and media | Reservations (personal data) | Analytics | Users and settings |
|---|---|---|---|---|
| Super Admin | ✓ | ✓ | ✓ | ✓ |
| Website Manager | ✓ | – | ✓ (no personal data) | – |
| Reservation Manager | – | ✓ | Linked journey only | – |
| Analytics Viewer | – | – | ✓ (no personal data, no exports of personal data) | – |

- **Audit log:** every login, failed login, edit, publish, status change, export, user change and deletion is recorded with who, what, when and the IP hash.
- **Recommended second layer:** Cloudflare Access in front of `/admin*`. It's free for up to 50 users and uses the same login screen that already protects previews. The app's own login still applies behind it.
- **First Super Admin:** created with a one-time command-line script that you run. There are no default or hard-coded credentials.

### 2.2 Website CMS
- **Content model:** one structured record per editable unit, seeded with the **exact current text and photos** so nothing changes on day one. Units: site settings (contacts, social, WhatsApp, address, map), navigation, footer, each homepage section (with order and on/off), About, Dining, each apartment, each experience, FAQs, legal pages, SEO per page and announcements. Every field is bilingual (EN and AR).
- **Workflow:** *Save draft → Preview → Publish*, plus *Discard draft*. Every publish stores a revision, and any revision can be restored. Edits are version-checked so two people can't silently overwrite each other (the menu's pattern).
- **Media library:** photos are resized in the browser to 2400 px WebP before upload, then stored in D1 (the menu's approach, so no R2 is needed). It has folders, search, replace, and "used on" tracking; deleting an asset that's in use is blocked. Videos need R2 (or YouTube links).
- **Publishing (decision needed, see section 4).** **Recommended: automatic rebuild.** *Publish* triggers a build that reads the published content from D1, runs the same Astro build (with the same image optimisation, SEO and new pages for new apartments), and deploys it. It goes live in about 3–6 minutes, with no code edits or commits by staff. *Preview* deploys the draft to an Access-protected preview link.
  The alternative is **instant edge editing.** A Pages Function rewrites text, links and images in the static HTML at request time. Changes are live in seconds, but new pages (for example a new apartment) would need a second, simplified template, and uploaded photos wouldn't get the full AVIF size sets.

### 2.3 Reservations
- `/api/enquiry` keeps every current check, then **stores** the enquiry in D1 with a reference number (`SBO-2026-000123`). The guest only sees success once it's stored. Email notification is sent if Resend is configured.
- **Statuses:** New → Contacted → Pending confirmation → Confirmed → Completed, plus Cancelled and Rejected. Each change is recorded in a history with who, when and a note. It's always labelled an **enquiry** until staff confirm it; there's no availability or payment logic.
- **Dashboard:** KPIs, a searchable and filterable table (dates, status, apartment, source), a detail page (notes, assignment, follow-ups, tap-to-call/WhatsApp/email, linked visitor journey), month/week/day calendar views by stay dates, and CSV export (Super Admin and Reservation Manager only, audit-logged).
- **Notifications:** an in-dashboard inbox with an unread badge for new enquiries and status changes, which works now. Email alerts work once the Resend key exists; I won't pretend otherwise until it does.

### 2.4 Analytics, journeys, sessions and heatmaps
- **Consent first:** a bilingual banner with *Accept analytics* / *Essential only*, which can be reopened from the footer ("Privacy settings"). Before consent, no tracker loads and no identifier is stored. Each choice is recorded with a timestamp and policy version, but no IP.
- **Tracker:** about 4 KB, loaded after `load`, with no effect on LCP or CLS. It batches events every 5 s or 20 events and sends them with `sendBeacon` / `fetch keepalive` on `visibilitychange` (hidden). It retries once and drops quietly on failure, and never throws into the page.
- **Identifiers:** a random visitor ID (first-party, 13 months, only with consent) and a session ID. No fingerprinting and no cross-site identifiers.
- **Events:**
  - page view (with entry and referrer)
  - scroll milestones (25/50/75/90/100)
  - engaged time (visible and active only)
  - clicks (element key, plus page-relative and element-relative coordinates)
  - `data-track` CTAs (booking, phone, email, WhatsApp, directions)
  - gallery, apartment and experience views
  - form events: opened, first interaction, validation error (field **name** only), submitted, failed
  - Core Web Vitals (LCP, INP, CLS)
  - session start and hidden/visible changes
  - **No keystrokes, typed values, form contents or text from inputs.**
- **Server side:** validated against an allowlist, rate-limited, deduplicated by event ID, timestamped by the server, and country taken from Cloudflare's request metadata. Bot user agents are flagged out.
- **Sessions:** a session starts on the first event. It ends with one of three recorded types:
  - **explicit:** a final `pagehide` or hidden beacon followed by no further activity
  - **timeout:** no activity for 30 minutes (configurable), with the end time set to the last activity
  - **estimated:** the tab died mid-session

  The dashboard always shows which type applies.
- **Heatmaps:** clicks are stored relative to the clicked **section** (`data-hm` anchors on the hero, apartment cards, galleries, forms and so on) as fractions of its size, plus whole-page coordinates as a fallback. Because the layout reflows between devices, this keeps desktop, tablet and mobile maps accurate. The admin view loads the **real page** in a sized frame at the chosen device width and paints aggregated density over it. Scroll maps show the share of visitors reaching each depth and section. Below a minimum sample (for example 30 sessions), the page shows "Not enough data yet" instead of a map.
- **Dashboards:**
  - overview with previous-period comparison
  - traffic sources and UTM
  - page performance (including Core Web Vitals by device)
  - journeys (a session timeline with filters)
  - session explorer
  - live visitors (active within 5 minutes, refreshed every 15 s)
  - funnel (visit → apartment/experience → CTA → form opened → started → submitted), split by device, source and date
  - visitor profiles (pseudonymous only, plus the linked enquiry for authorised roles)
  - reports and CSV export
  - insights, generated only from real data, showing the sample size, and only when the minimum is met
- **Linking an enquiry to a journey:** the form sends the current session ID (only with consent). Reservation staff can open the journey; analytics-only roles never see names, emails or phone numbers.

### 2.5 Retention defaults (editable in Settings)
| Data | Default |
|---|---|
| Raw events | 90 days (then only daily totals kept) |
| Sessions and visitors | 13 months |
| Enquiries | 24 months after the stay, then deleted (with a manual delete on request) |
| Audit log | 2 years |

Cleanup runs once a day. Pages has no scheduler, so it runs from a tiny cron Worker or opportunistically on admin load.

### 2.6 Capacity (Cloudflare free plan)
| Resource | Free limit | Expected use |
|---|---|---|
| Pages Functions requests | 100,000/day (shared with enquiries) | Batching means about 3–6 tracker requests per session, so roughly 15,000 sessions/day before limits. That's far above a single resort's traffic. |
| D1 writes | 100,000 rows/day | Fine at that scale |
| D1 storage | 5 GB | Photos plus a year of events fit comfortably |

If traffic grows, the Workers Paid plan ($5/month) lifts all of these limits.

## 3. Build stages (each deployed to an Access-protected preview first, verified, then promoted)
1. **Foundation:** D1 databases (production and staging), migrations, auth, roles, sessions, CSRF, audit log, the admin shell (sidebar, responsive, brand-consistent), Users & Permissions, Settings.
2. **Reservations:** enquiry storage, dashboard, detail, workflow, calendar, notes, CSV, in-app notifications. Do this first for real value: enquiries stop being lost.
3. **Consent and tracking:** banner, privacy-policy update, tracker, collect endpoint, sessions and end types, deduplication, rate limits.
4. **Analytics UI:** overview, sources, pages, journeys, session explorer, live, funnel, profiles, reports, insights.
5. **Heatmaps:** `data-hm` anchors, click, scroll and interaction maps, the device and date selectors, the real-page overlay.
6. **CMS:** content records seeded from today's content, editors for every unit, media library, draft/preview/publish, revisions, and the publish pipeline.
7. **Hardening and acceptance:** the full test list from the brief (CMS, reservations, analytics, security, performance), Lighthouse before and after, operator documentation.

## 4. Decisions and owner actions needed
1. **Publishing method:** automatic rebuild (recommended) or instant edge editing. Automatic rebuild needs the code in a **private GitHub repository** with a build token; I can do the setup once you create the repository.
2. **First Super Admin:** whose name and email. You then set the password yourself with the setup script.
3. **R2** (optional, only for uploading videos): enable it in the Cloudflare dashboard → R2. It's free up to 10 GB but needs a payment method on file.
4. **Email alerts** (optional): the Resend key from checklist B1–B5. Everything else works without it.
5. **Cloudflare Access on `/admin`** (recommended): I set up the policy, and you confirm which emails may pass.
6. **Privacy policy:** I'll update `/privacy` to describe the analytics, consent and retention above. The hotel should confirm the retention periods.

---

## Build status — Stages 1 & 2 (2026-11-02)

**Built and tested locally** (wrangler pages dev + throwaway local D1, test data only; 69/69 API checks pass, UI checked in a browser at desktop and phone width):

- `/admin` app: sign-in, forced change of temporary passwords, role-filtered navigation, notifications bell.
- Overview, Reservations (filters, sort, pagination, KPIs, CSV export), reservation/enquiry detail (workflow, notes, assignment, contact log, follow-ups, edit with change history, erase for Super Admins), calendar (month/week/day), Customer enquiries.
- Admin users & permissions, Activity & audit log, Settings (retention off by default), Your account.
- Website enquiries are now stored in D1 first; the email copy is optional and its status is shown per enquiry.

**Security checks covered by the tests:** 401 without a session; foreign-Origin login refused; generic error for unknown emails; `__Host-` cookie (HttpOnly, Secure, SameSite=Strict); CSRF header required; temporary-password users blocked until they change it; weak passwords refused; role permissions enforced server-side (reservation manager, analytics viewer); last Super Admin protected; deactivation ends sessions immediately; logout invalidates the session; account lockout after repeated failures; optimistic-locking conflict (409); invalid status transitions refused; CSV formula injection neutralised; guest-supplied HTML rendered as text only; SQL-like input inert; no password hashes or passwords in responses or the audit log.

**Not yet done / not verified:**

- Preview deployment `admin-stage1` is behind Cloudflare Access; the admin itself has not been exercised there yet (needs an admin user on the staging database, see below).
- Production D1 migration has **not** been applied and nothing admin-related is in production.
- Stages 3–7 (consent & analytics, heatmaps, CMS & media, reports) are not built.

## Build status — Stages 3–7 (2026-11-02)

All "Coming in later stages" items are now real modules: Website content, Media library, Visitor analytics, User journeys, Heatmaps, Sessions & live visitors, Reports. Migration `0002_analytics_cms_media.sql` adds their tables.

**Tested locally** (wrangler pages dev, throwaway D1, one test account per role, test data only): 126/126 end-to-end API checks pass — consent gating, collection validation and rate limits, sessions/end types/bounce, attribution through to a stored enquiry, every analytics/report endpoint and CSV export (no PII, formula-safe), role restrictions per module, media upload/sniffing/replace/in-use protection/range requests, CMS draft → preview → publish → revision restore, stale-draft 409, HTML sanitising, hide/reorder/duplicate of sections and cards, adding a page from a template (auto-listed in menus and listings, own canonical, in the sitemap) and archiving one (404, removed from menus, listings and the sitemap). Every admin screen was opened in a browser with no script errors; heatmap overlay, visual editor and the Arabic consent banner at phone width were checked visually.

**Staging:** migration 0002 applied to `sbo-site-staging`; preview `admin-stage1` deployed. The preview is behind Cloudflare Access, so it was not exercised from here.

**Not done / limits:** production migrations (0001, 0002) and a production deploy need your approval; videos over 25 MB need R2; email alerts need the Resend key; analytics show data only once real visitors consent; the site has no FAQ page to edit. See `docs/analytics.md` for metric definitions and `docs/content-editing.md` for the editor.

### First Super Admin

Run once per database (the temporary password is shown once in your terminal and must be changed at first sign-in):

```
node scripts/admin-create-user.mjs --name "Full Name" --email you@example.com --target staging
node scripts/admin-create-user.mjs --name "Full Name" --email you@example.com --target production   # only after the production migration
```

Production migration (before the first production deploy that includes the admin):

```
npx wrangler d1 migrations apply sbo-site --remote
```
