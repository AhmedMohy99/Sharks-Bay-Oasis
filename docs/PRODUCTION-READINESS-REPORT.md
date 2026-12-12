# Production readiness report

**Project:** Shark's Bay Oasis website (Astro 5.18.2 static site + Cloudflare Pages Functions, D1, KV)
**Audit date:** 6 November 2026
**Final status:** **READY AFTER SPECIFIC ACTIONS** (see §9)

In this report:
- **Implemented**: changed in code and committed.
- **Tested**: passed automated or browser tests locally on the Cloudflare Pages runtime (`wrangler pages dev`, with a throwaway local D1 database).
- **Staging**: deployed to a preview branch.
- **Production**: verified on the live production deployment.

**Update, 6 Nov 2026:** with the owner's approval, the checkbox fix (commit `227ba9c`) was deployed to production as deployment **`c1ae9a3d`**.
- **Verified on production** in Chrome:
  - Returning visitor: the checkbox stays in the form (`position: static`).
  - First visit: the banner and the checkbox are both present.
- The remote security checks were re-run against production: 25/25 passed.
- Rollback point: `e55cf500`.

Production data was not read or changed.

---

## 1. Project structure and repositories

| Location | Role | State after the audit |
|---|---|---|
| `D:\sharks-bay-redesign` | **Source of the live site** ("A day by the Red Sea" homepage with the sunrise opening) | Branch `day-redesign`. `66789a0` is a recovery snapshot of the live code, which had been deployed from uncommitted files. `227ba9c` holds the audit fixes. `master` is unchanged at `479bafc`. |
| `D:\SharksBay\site` | Earlier version: journey homepage, BookingSearch, "Our Story"/"Beach" menu links and the new Beach page | Branch `beach-2026-photos`. `43eacd9` is the Beach page (staging only) and `8eaf594` is the same checkbox fix. Remote `redesign` points at the live-source repo, so the two histories can be compared and merged. `master` is unchanged. |

**Layout of the live source:**
- `src/`: pages, components, content, i18n, styles, client scripts, `admin/` (admin SPA) and `server/` (Functions logic)
- `functions/`: the Pages Functions entry points (`_middleware`, `api/enquiry`, `api/collect`, `api/csp-report`, `api/admin/*`, `media/*`)
- `migrations/`: D1 migrations `0001`, `0002`
- `scripts/`: build, security headers, import and QA tools
- `docs/`: documentation

The structure is coherent. No restructuring was needed.

**Not changed, and why:**
- Two divergent versions of the site exist. Production runs the redesign. The other version has the BookingSearch homepage, the "Our Story"/"Beach" menu links and the new Beach page. Merging them is a product decision: you previously said "leave everything as it was". **Needs your decision.**
- `raw/`, `reports/` and `photo-originals/` are git-ignored working folders. They were kept.
- `docs/booking-search-progress.md` in the other repo is stale. It was left untracked, not deleted.

## 2. Issues found

| # | Issue | Severity | Where |
|---|---|---|---|
| 1 | **Booking form privacy checkbox broken by the analytics banner.** The form's checkbox block used the same `.consent` class as the analytics consent banner. On a **first visit**, the banner script ran `document.querySelector('.consent')?.remove()` and deleted the required checkbox, so the enquiry could not be sent: the server answered `consent`, and there was nothing left to tick. On **later visits**, the banner CSS (`position: fixed`, dark panel) pinned the checkbox over the page at the bottom-right. | **Critical** (blocks reservations) | `src/components/EnquiryForm.astro`, `src/scripts/tracker.ts`. **Verified on production** in Chrome: the block is `position: fixed` and floats over the reservations page. |
| 2 | **Enquiry email notifications are off in production.** Neither the production nor the preview environment has any secret set: no `RESEND_API_KEY` and no `TURNSTILE_SECRET` (checked by name only with `wrangler pages secret list`). Enquiries are stored in D1 and visible in Admin → Reservations, and their email status is recorded honestly as `not_configured`. No email reaches reservations@. | High (operational) | Cloudflare Pages settings |
| 3 | **The custom domain is not connected to the new site.** `sharksbayoasis.com` is still served by the old IIS / PHP 7.4.3 server, and `www.sharksbayoasis.com` timed out. The new site is reachable only at `sharks-bay-oasis-website.pages.dev`. Canonicals and the sitemap already point at `www.sharksbayoasis.com`. | High (launch blocker) | DNS / Cloudflare custom domains |
| 4 | **The live code was not in git.** Production had been deployed from uncommitted working files. | High (recoverability) | `D:\sharks-bay-redesign` |
| 5 | **No GitHub remote.** Neither repo has a remote, and `gh` is not installed. The live-source repo's `origin` points at a missing C: path. There is no off-machine backup. | High (recoverability) | Both repos |
| 6 | **Dependency advisories** (`npm audit`): 1 critical, 3 high, plus moderates. Details are in §5. | Medium (build-time only; see §5) | `astro`, `sharp`, `lighthouse` |
| 7 | The root `tsconfig.json` re-checked `src/server` without the Workers types, which produced 91 false type errors and hid any real ones. There was no type-check script. | Medium | `tsconfig.json`, `package.json` |
| 8 | `qa-journeys.mjs` was out of date: it expected the old 502 behaviour without D1 and a homepage quick-enquiry form that the redesign removed. It also clicked the checkbox while the page was still smooth-scrolling. | Medium (test reliability) | `scripts/qa-journeys.mjs` |
| 9 | No automated admin test was in the repo. | Medium | — |
| 10 | Homepage mobile Lighthouse performance is 52. Total blocking time is 1.27 s, and LCP is 5.8 s, which is mostly render delay. Both come from the approved sunrise intro (WebGL, with the headline revealed at about 8 s). | Medium | `SunriseOpening.astro`, `dawn.ts` |
| 11 | Accommodation hero on phones: the browser loads a 683 KB, 2400 px AVIF. A 3:2 photo cropped to cover a tall screen needs that width to stay sharp, and most of it is cropped away. LCP is 7.4 s on simulated mobile. | Medium | Hero images (`ArtPhoto`) |
| 12 | The shared staff password signs in as **super_admin**, so anyone with that password has full rights, including user management and deleting reservations. Individual accounts with four roles exist and work. | Medium (policy) | `scripts/admin-create-user.mjs --shared`, `auth.ts` |
| 13 | Production and preview share the same `RATE_LIMIT` KV namespace, so staging tests count against production rate limits. No data is mixed (D1 and MEDIA are separate). | Low | `wrangler.toml` |
| 14 | Three unused imports/variables (`astro check` hints). | Low | `SunriseOpening.astro`, `admin/views/enquiries.ts` |

## 3. Fixes applied (implemented → tested → staging)

| # | Fix | Commit | Tested | Staging |
|---|---|---|---|---|
| 1 | The form block is renamed `privacy-agree`. The banner now removes only `section.consent[role=dialog]`. A regression check was added to `qa-journeys`. The same fix was applied to the other repo. | `227ba9c`, `8eaf594` | ✅ Journeys 32/32 (4 consecutive runs). ✅ Real Chrome on the local Pages runtime: first visit shows the banner **and** the checkbox; after "Allow" the checkbox stays in the form (`position: static`). | ✅ Deployed to `audit-stage` (see §8) |
| 4 | Recovery commits for both repos on new branches. Nothing was force-pushed or deleted. | `66789a0`, `43eacd9` | — | — |
| 7 | `src/server` excluded from the root tsconfig; it is still fully checked by `functions/tsconfig.json`. New scripts: `typecheck` and `check` (`astro check` + typecheck). Added `@astrojs/check@0.9.4` and `typescript@5.9.3` (pinned dev dependencies). | `227ba9c` | ✅ `typecheck` 0 errors. ✅ `astro check`: 0 errors, 0 warnings. | — |
| 8 | `qa-journeys` updated to the current design. The delivery-failure path is simulated. The real function is checked to store a valid enquiry (200 + reference). The checkbox is ticked by DOM click. | `227ba9c` | ✅ 32/32 | — |
| 9 | New `scripts/qa-admin.mjs` (`npm run qa:admin`). It runs **locally only** and refuses other hosts. It creates throwaway accounts per role with random passwords that are never printed or stored. | `227ba9c` | ✅ 45/45 | — |
| 14 | Unused names removed. | `227ba9c` | ✅ build + all suites | — |

## 4. Test results

All local tests ran on the real Pages runtime (`wrangler pages dev`) with **throwaway local D1 copies** in `D:\SharksBay\tmp\qa-state*`. A mock or dummy email provider was used, so no real email was sent and no production or staging data was touched.

| Check | Result |
|---|---|
| Clean build (`npm run build`, after deleting `dist/`) | ✅ 0 errors |
| `check-build.mjs`: 56 pages, 7,145 internal links/assets, 43 redirects, 54 sitemap URLs, security headers, secret patterns | ✅ All passed |
| `npm run typecheck` (site + Functions) | ✅ 0 errors |
| `astro check` (71 files) | ✅ 0 errors, 0 warnings (5 deprecation hints about `execCommand` in the admin rich-text editor) |
| `qa-security.mjs local`: validation, delivery, rate limits, Turnstile, headers, origin checks | ✅ 66/66 |
| `qa-security.mjs remote` against **production** (safe checks; sends no valid enquiry) | ✅ 25/25 |
| `qa-journeys.mjs`: prefill, steppers, validation, duplicate-click guard, honest failure + email fallback, draft restore, success only after server confirmation, server-side validation, stored enquiry with reference, homepage → reservations, mobile menu, gallery filter and lightbox, no JS errors | ✅ 32/32 |
| `qa-admin.mjs`: sign-in, wrong password, cross-origin sign-in refused, cookie flags (`__Host-`, HttpOnly, Secure, SameSite=Strict), 16 super-admin endpoints, role matrix (13 checks), CSRF and origin refusal on writes, note on test enquiry, audit log, sign-out | ✅ 45/45 |
| `qa-browser.mjs`: 40 paths (EN + AR) × 4 widths (360, 390, 768, 1440); console errors, failed requests, broken images, horizontal overflow, CLS | ✅ None found |
| `qa-reveals.mjs`: 20 paths × 2 widths, 804 scroll-reveal elements | ✅ All became visible |
| Lighthouse mobile, **production**, one run each | See §6 |

**Not tested:**
- Real email delivery: no provider key is configured.
- Turnstile in production: not configured.
- Admin on staging or production: needs real accounts.
- The admin UI was not clicked through in a browser during this audit. Its API was tested.

## 5. Security

**Confirmed in code and by tests:**
- The admin uses individual accounts with PBKDF2 (100k iterations, the Workers maximum), server-side sessions in D1, a 30-minute idle and 12-hour absolute timeout, lockout (5 per account / 20 per IP per 15 min), CSRF tokens plus same-origin checks on every write, server-side role checks, and an audit log.
- The enquiry API checks origin, content type, body size and a honeypot, enforces a minimum fill time, applies IP and email rate limits (KV), detects duplicates, runs server-side validation, and supports optional Turnstile.
- Analytics are collected only after consent, with no form values or keystrokes. Withdrawing consent deletes the visitor's data. Logs carry no personal data and IPs are only stored hashed.
- CSP with script hashes, HSTS, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy` are present on production.
- No secrets in either repo or its history. The only `-----BEGIN` match is a detection pattern in `check-build.mjs`. `.env` / `.dev.vars` are not tracked.

**Dependency advisories:**
- **astro 5.18.2** (critical/high, fixed only in 6.x–7.x): XSS, SSRF and server-island issues affect Astro's *server runtime*. This site is static (`output` default), so no Astro server code runs in production; the Functions are this project's own code. The AVIF-optimisation RCE applies at **build time** to untrusted images. All images are the owner's own photos.
  - **Risk now:** low.
  - **Action:** upgrade to Astro 7 as a planned task with full regression testing. It's a major version, so it was not done silently.
- **sharp 0.34.5** (high, libvips/libheif/librsvg): build-time only, on trusted images. Upgrade to 0.35 together with Astro.
- **lighthouse 12.8.2** chain (high, puppeteer/zod/basic-ftp): QA tool only, never deployed. Upgrade to 13.x when convenient.

**Open items:**
- The shared password has super-admin rights (§2 #12). Recommend giving staff individual accounts with the narrowest role, and restricting or removing the shared login.
- Turnstile is not enabled. Rate limits and the honeypot are active.
- Preview and production share `RATE_LIMIT` KV (§2 #13).
- The old server on `sharksbayoasis.com` runs PHP 7.4.3, which is end-of-life. It is retired when the domain moves.

This audit is an engineering review and test run. It is **not** a security certification or a penetration test.

## 6. Performance and SEO

Lighthouse 12.8.2, mobile preset (simulated throttling), **one run per page** against production `pages.dev`. Single runs vary. They were taken on the audit machine while local test servers were also running.

| Page | Perf | A11y | Best practices | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| `/` | 52 | 100 | 100 | 100 | 5.8 s | 0 | 1,270 ms |
| `/reservations` | 99 | 100 | 100 | 100 | 1.8 s | 0 | 0 ms |
| `/accommodation` | 74 | 100 | 100 | 100 | 7.4 s | 0.006 | 0 ms |

- **Homepage:** LCP is 0.8 s TTFB plus about 5 s render delay. The headline is deliberately revealed late by the approved sunrise, and the WebGL work dominates blocking time on a throttled CPU. Options, for your decision because they touch the approved design:
  - (a) Show the headline from the first frame and animate only the light.
  - (b) Skip WebGL on low-end or Save-Data devices and use the existing CSS path.
  - (c) Accept the score for the experience.
- **Accommodation / full-bleed heroes on phones:** a dedicated portrait crop per hero (as `dawn-tiran-tall` already does) would cut the phone download from about 680 KB to about 150–250 KB. This is asset work with art direction.
- **SEO:**
  - Canonicals and the sitemap use `https://www.sharksbayoasis.com`.
  - `robots.txt` allows the site and blocks `/api/` and `/admin`.
  - Admin draft previews send `noindex`.
  - Hreflang EN/AR pages exist.
  - Until the domain points at Pages, search engines index the **old** site.

## 7. Responsive and cross-browser

- **Tested:**
  - Headless Chrome at 360, 390, 768 and 1440 px across 40 EN/AR paths, with no overflow, broken images or console errors.
  - Mobile emulation (390×844, touch) in the journey tests.
  - Real Chrome on Windows at 1280 px.
- **Not tested:** Safari (macOS or iOS), Firefox and Samsung Internet. No real phones were used. Cross-browser support is therefore **not verified**. Before launch, test the homepage sunrise, reservations form and admin on at least iOS Safari and Android Chrome on real devices.

## 8. GitHub and deployment status

- **GitHub:** not connected. No remote, and `gh` is not installed. **Action:** create a private GitHub repository and give me its URL, or push it yourself:
  - `day-redesign` and `master` from `D:\sharks-bay-redesign`
  - `beach-2026-photos` and `master` from `D:\SharksBay\site`
- **Production** (Cloudflare Pages project `sharks-bay-oasis-website`, branch `main`): deployment `c1ae9a3d` (commit `227ba9c`), which is the redesign plus the checkbox fix.
  - Rollback points: `e55cf500` (before the fix), `355b1983` and `d13f430f`.
- **Staging:** `https://audit-stage.sharks-bay-oasis-website.pages.dev` (deployment `4ba39e0a`, commit `227ba9c`). It uses the preview environment (D1 `sbo-site-staging`).
  - It is behind **Cloudflare Access**, so the browser check on staging is **pending your sign-in**.
  - The identical `dist/` build was verified in real Chrome on the local Pages runtime.
- Other staging aliases from earlier work: `beach-stage` (Beach page) and `sunrise-stage`.

## 9. Outstanding requirements before launch

| # | Action | Who | Risk if skipped |
|---|---|---|---|
| A | ~~Deploy `227ba9c` to production~~ **Done:** deployment `c1ae9a3d`, verified on production | — | — |
| B | Sign in to Cloudflare Access and check `audit-stage` (or let me check it in your Chrome after you sign in) | You | Staging not verified in a real browser |
| C | Set `RESEND_API_KEY` (and verify the sending domain) in Pages → Settings → Variables for production and preview. Steps are in `docs/production-security-checklist.md`. | You (account and secret) | Enquiries are stored, but nobody is emailed. Staff must check Admin → Reservations |
| D | Connect `www.sharksbayoasis.com` and `sharksbayoasis.com` to the Pages project, with a redirect from the apex to `www` | You (approval, DNS) | The new site is not on the real domain |
| E | Create a GitHub repository and push the branches | You (account) | No off-machine backup |
| F | Decide which homepage/menu version is the final one, and whether the Beach page (staging) goes live | You | Two divergent versions |
| G | Give staff individual admin accounts; restrict the shared super-admin password | You | Shared full-rights credential |
| H | Real-device test on iOS Safari and Android Chrome | You or me with devices | Cross-browser behaviour unverified |
| I | Planned upgrade to Astro 7 and sharp 0.35 with full regression testing | Me, with approval | Build-time advisories remain |
| J | Optional: enable Turnstile; give preview its own `RATE_LIMIT` KV; add portrait hero crops; decide on sunrise performance options | — | Lower |

## 10. Final status

**READY AFTER SPECIFIC ACTIONS.**

The code builds cleanly and passes every automated suite. The security model is sound, and the critical booking-form bug is fixed and verified on production.

The site should not be announced as launched until these are done:
- **C**: enquiry emails.
- **D**: the domain.
- **E**: GitHub backup.
- **B**: staging browser check.

## Change record

| Repo | Branch | Commit | Contents |
|---|---|---|---|
| sharks-bay-redesign | `day-redesign` | `66789a0` | Snapshot of the live redesign (recovery point) |
| sharks-bay-redesign | `day-redesign` | `227ba9c` | Checkbox fix, type-check setup, QA updates, `qa-admin` |
| sharks-bay-redesign | `day-redesign` | (this report) | `docs/PRODUCTION-READINESS-REPORT.md` |
| SharksBay/site | `beach-2026-photos` | `43eacd9` | Beach page (staging only) |
| SharksBay/site | `beach-2026-photos` | `8eaf594` | Same checkbox fix |

Every change is an ordinary commit on a new branch. `master` in both repos is untouched, so any change can be reviewed with `git show <commit>` or undone with `git revert <commit>`.
