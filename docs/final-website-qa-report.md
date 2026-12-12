# Final website QA report: "A day by the Red Sea"

**Date:** 5 November 2026
**Code:** `D:\sharks-bay-redesign` (a clone of the project). The original project folder is untouched.
**Staging preview (private, Cloudflare Access sign-in):** https://redesign-day.sharks-bay-oasis-website.pages.dev
- This is a Pages *preview* deployment on the branch `redesign-day`. It uses the staging D1 database (`sbo-site-staging`) and the preview KV.
- **Production (`main`) was not touched.**

## How it was checked

| Check | How | Result |
|---|---|---|
| Build | `npm run build` (Astro, CMS annotation, CSP) | ✅ 56 pages, no errors |
| Links, redirects, sitemap, headers, secrets | `node scripts/check-build.mjs` | ✅ All checks passed (7,145 links/assets, 43 redirects, 54 sitemap URLs) |
| CMS annotation | Build output | ✅ 7,791 texts, 1,954 images and 251 sections tagged. The new chapters are editable in Admin → Website editor. |
| CSP | Build output | ✅ Hashes written for 10 inline scripts, including the new head script. No inline handlers. |
| Types | `tsc --noEmit` | ✅ New files clean. The remaining errors pre-date this work (missing Worker types for `D1Database`/`KVNamespace` in `src/server`). |
| Desktop 1024×768, EN | Local preview of the built `dist`, in a browser | ✅ See below |
| Mobile 375×812 (touch emulation), EN | Same | ✅ See below |
| Arabic `/ar`, RTL | Same | ✅ The layout mirrors. The opening and chapter labels are in Arabic, with Arabic-Indic clock digits. |
| Analytics | Beacons intercepted in the browser with consent granted | ✅ `intro_skip`, `chapter_view` (`before-dawn`, `sunrise`), `resort_view` and `chapter_menu_open` were sent to `/api/collect` in the server's accepted format. |
| Console | Browser console | ✅ No script errors. The only errors locally were analytics POSTs refused by the static test server (no API locally). |
| Horizontal overflow on mobile | `scrollWidth` vs viewport | ✅ None (375 = 375) |

## Bugs found and fixed during QA

1. **A bright flash before the night stage (WebGL path):**
   - **Cause:** when WebGL became ready, the photo's night filter was removed at once, but the canvas faded in over 0.4 s, so the bright photo showed through.
   - **Fix:** the swap is now instant. The first GL frame is drawn in the same task.
   - **Verified:** the first frame on mobile is now true night.
2. **Crowded final frame on short desktop screens:**
   - **Cause:** the opening's brand logo duplicated the header logo and pushed the headline down.
   - **Fix:** the brand logo is hidden when the viewport is under 860 px tall (the header logo stays), and the headline size is also capped by viewport height.
3. **Low contrast in "The blue hours" on phones:** the copy covered a busy photo. On narrow screens the shade is now deeper and even.
4. **Type narrowing in `dawn.ts`:** cleaned up (there was no runtime effect).

## Acceptance criteria (brief, Part 14)

| Criterion | Status |
|---|---|
| Cinematic opening, 4–7 s | ✅ 6.2 s first visit, 1.6 s returning (same tab), skip at any time; never blocks scrolling |
| Sunrise from a real photo, not a gradient, no fake architecture | ✅ The resort's own 05:35 sunrise photo, relit in WebGL (CSS fallback). The final frame is the untouched photograph. |
| Truthful clock | ✅ Live Sharm El Sheikh time. 05:35 appears only as the photo's capture time. |
| Brand identity, official logo, Coral Blue | ✅ |
| Chapters 01–07 with a day indicator and chapter menu | ✅ |
| Experience first, booking second; reservation in nav | ✅ No booking form on arrival (QuickEnquiry bar removed from the homepage). Reserve stays in the header and the mobile bar. |
| Sharp photography | ✅ Originals up to 3840 px, AVIF/WebP 640–3200 w, never upscaled. The opening loads about 1920 w on desktop. |
| History, CMS-editable, no invented facts | ✅ "The story of Shark's Bay" uses the existing editable placeholders for unconfirmed facts. |
| Desktop and mobile, Arabic RTL | ✅ Checked at 1024×768 and 375×812, EN and AR |
| No scroll hijacking, touch friendly, reduced motion | ✅ Native scrolling only. Reduced motion shows the final frame instantly. |
| CMS, admin, reservations, enquiry API, analytics backend intact | ✅ No API changes. Admin gains a "Story journey" funnel in Reports. |
| Analytics events | ✅ Wired and sent (see above). Server-side recording should be confirmed on staging after sign-in (see Open items). |
| No console errors | ✅ |

## Open items: honest limits

- **Staging was not browsed by me.** The preview is behind Cloudflare Access, and I don't sign in to accounts on your behalf. Please open the link above, sign in, and check:
  - the opening, on your phone too
  - Admin → Reports → Story journey after a visit (with "Allow" in the cookie banner)
  - one test enquiry (it goes to the staging database)
- **Timing in my browser was throttled.** My test browser pane was hidden, which slows animation frames, so I checked stages visually by snapshots. The real-time feel (6.2 s pacing, header fade) should be judged on a real device.
- **Lighthouse/Core Web Vitals were not measured.** By design the LCP image is preloaded, there's no layout shift, and the opening JS is about 5 KB gzipped. A Lighthouse run on staging will confirm this.
- **No guest testimonials were supplied,** so that block stays hidden until real quotes are added (`src/content/day.ts → testimonials`).
- **The "new collection of photographs" was not available.** The `new-2026-11` folder contained only one empty DJI file. Everything uses the existing professional shoots (2012 and 2019).
- **Scope:** the homepage was redesigned. The other pages keep their current design and get the shared header and footer.
- **Production:** deployed on 5 Nov 2026 after the owner approved it. Deployment `355b1983` on `main`, with the same build that was on staging.
  - **Post-deploy check:**
    - `/`, `/ar`, `/accommodation`, `/about`, `/admin` and `/dawn/mask.png` return 200.
    - CSP header present.
    - The opening runs with WebGL, and the live clock shows.
    - No console errors.
  - **Rollback:** the previous production deployment is `d13f430f`. Cloudflare dashboard → Pages → sharks-bay-oasis-website → Deployments → `d13f430f` → "Rollback to this deployment".
