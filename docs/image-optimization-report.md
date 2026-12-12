# Image optimization report (2026-11-02)

> **Superseded** by [final-image-quality-report.md](final-image-quality-report.md). This file covers the first pass and is kept for history.

The full mapping, with every photo, its source file and the reason for each decision, is in [image-replacement-map.md](image-replacement-map.md).

## Summary

| | |
|---|---|
| Images in the Google Drive folder | **92** (no subfolders, 672 MB): 72 clean camera photos, 20 designed covers or brochure pages |
| Website images audited | **66** distinct photos, rendered **1,634** times across **55** pages (EN + AR) |
| Images replaced with camera originals | **21**: 12 the exact same frame, 9 a different frame of the same subject |
| Upscaled "HD" copies removed | **21** (`src/assets/photos/hd/*` for the replaced photos) |
| Images optimized | All 66: every photo is served as AVIF + WebP (JPEG fallback) in responsive sizes; the 20 replaced ones now have real sizes up to 3200 px |
| Still needing a better source | 46 photos, the worst being `balcony-view`, `bougainvillea`, `boats` and `sunset-tiran` (see the map) |
| Could not confidently match | `poolside-drink` (the Drive frame has no drink), `gardens` (an alternative was tried and rejected); see the map |

## Why the site looked pixelated

Almost every photo came from the old website as a 900×600 file; the panoramas were 1400×500. An earlier step (`scripts/enhance-photos.mjs`) enlarged those to 1800–2100 px and sharpened them, so the site *offered* large sizes, but they held no more detail than the 900 px originals. On a 1920 px screen a 52 %-wide row, or any full-width banner, stretches them 1.1–2.4×, and on 2× (Retina) screens 2.2–4.8×. That is what showed as blur and JPEG blocks.

## What was done

1. **Inventory:** `node scripts/photo-inventory.mjs photo-originals/drive-sharksbay <out>` records dimensions, format, size and a perceptual hash for duplicates, and builds contact sheets. Duplicates found: `Brochure (21&22)` = `Brochure (21&22)2` (both built on DSC_6168), `cover 2` ≈ `cover 3`, and `9.jpg` is built on DSC_6167.
2. **Matching:** each site photo was compared visually with its candidates on side-by-side sheets. The old site's original camera file numbers (kept in `src/content/photos.ts`) were used only as leads.
3. **Replacement:** `node scripts/import-drive-photos.mjs`.
   - **Same frame:** the script finds where the current crop sits inside the original and cuts exactly that area at full resolution, so composition, focal point and aspect ratio are unchanged.
   - **Alternatives:** cropped to the current aspect ratio, then checked by eye.
   - **Output:** masters at up to 3200 px on the long edge, q90 with 4:4:4 colour; nothing is upscaled.
   - **Untouched copies:** the originals stay in `photo-originals/drive-sharksbay/` (git-ignored), and the previous site files in `photo-originals/previous-site/`.
4. **Provenance and captions:** `src/content/photos.ts` records `owner: Drive sharksbay/<file>` for each replaced photo; `scripts/import-photos.mjs` skips those, so an old-site re-import can't overwrite them. Captions (EN and AR) were updated where an alternative shows something different.
5. **Delivery** (unchanged pipeline, now fed real pixels):
   - Astro generates AVIF and WebP in responsive widths, with `srcset`/`sizes`, correct `width`/`height` (no layout shift), `loading="lazy"` below the fold, and an eager, high-priority, preloaded hero.
   - Full-bleed photos (`ArtPhoto`) offer 640–2400 px plus the master width; content photos offer 480–1920 px plus the master width.
   - Hashed files under `/_astro/` are already served with `Cache-Control: public, max-age=31536000, immutable` (`public/_headers`).
6. **Robustness:** `getPhoto("hd/<key>")` now falls back to the photo itself when no upscaled copy exists, so templates that ask for `hd/…` keep working.
7. **CMS:** keys and file names are unchanged, so the editor still finds all 1,634 image slots, and staff can still replace any of these photos with a Media library upload.

## The 15 worst images before this work, and what happened

Ranked by how much each source was stretched on a 1920 px screen (largest displayed size ÷ real source width).

| # | Photo | Where | Real source before | Why it looked bad | Result |
|---|---|---|---|---|---|
| 1 | `resort/pool-bridge-sea` | Homepage hero (full screen) | 1400×500 | Stretched 2.2× at 1920×1080 (cover), 4.3× on 2× screens | **Replaced**, same frame, 3200×1140 |
| 2 | `beach/jetty` | Beach banner, 404 (full width) | 900×600 | Stretched 2.1× | **Replaced** (alternative), 3200×2133 |
| 3 | `beach/boats` | Experiences / Beach / Water sports banner | 900×600 | Stretched 2.1× | **Not in Drive**, needs a new photo |
| 4 | `resort/sunset-tiran` | About hero | 1400×500 | Stretched ≈1.4×, ≈2.7× on 2× screens | **Not in Drive**, needs a new photo |
| 5 | `resort/pool-panorama` | Homepage panorama, Experiences | 1400×500 | Stretched 0.9–1.4×, blocky | **Replaced** (alternative), 3200×1143 |
| 6 | `resort/balcony-view` | Homepage phone hero, Accommodation rows | 900×600 | Stretched 1.1×; 2.2× on 2× screens | **Not in Drive** (476A3445 is a different portrait shot) |
| 7 | `interiors/living-kitchenette` | Accommodation rows (52 % width) | 900×600 | Stretched 1.1× | **Replaced** (alternative), 3200×2133 |
| 8 | `resort/pool-apartments` | Accommodation rows | 900×600 | Stretched 1.1× | **Replaced** (alternative), 3200×2133 |
| 9 | `resort/pool-bridge` | About (50 % width) | 900×600 | Stretched 1.07× | **Replaced**, same frame, 3200×2136 |
| 10 | `resort/pool-evening` | About, homepage final banner | 900×600 | Stretched 1.07–2.1× | **Replaced**, same frame, 3200×2133 |
| 11 | `resort/bougainvillea` | About (50 % width), phone hero | 900×600 | Stretched 1.07× | **Not in Drive** |
| 12 | `resort/pools-overview` | Accommodation hero (full width) | 900×600 | Stretched 2.1× | **Replaced**, same frame, 3200×2133 |
| 13 | `resort/pool-sea-view` | Homepage, apartment pages, Pools hero (phone) | 900×600 | Stretched 0.85–1.6× | **Replaced**, same frame, 3200×2133 |
| 14 | `beach/aerial` | Homepage beach banner, Contact | 900×600 | Stretched 1.2–2.1× | **Replaced** (alternative, 476A3822; added after the QA run below), 3200×2133 |
| 15 | `interiors/bedroom` | Accommodation, every apartment page | 900×600 | 2.2× on 2× screens | **Replaced**, same frame, 3200×2131 |

11 of the 15 are replaced. The other 4 have no matching photograph in the folder.

## Before and after

- [Homepage hero at 1920×1080 with a 100% crop](img/image-optimization/hero-before-after.jpg): same composition; the railings, paving and water texture are now resolved instead of soft and blocky.
- [12 photos as rendered on a 1440 px, 2× screen, 100% crops](img/image-optimization/before-after-closeups.jpg).

## Visual QA

`node scripts/image-qa.mjs <dist> <out>` was run on the previous build and on this one. It serves each build locally in headless Chrome and opens 31 pages (all EN pages, plus `/ar`, `/ar/accommodation` and `/ar/experiences/pools`) at six views. On each page it scrolls through so lazy images load, then measures every photo.

| | Before | After |
|---|---|---|
| Page views / photo renders checked | 186 / 1,509 | 186 / 1,500 |
| Broken images | 0 | 0 |
| Distorted (stretched) images | 0 | 0 |
| Worst layout shift (CLS) | 0.081 | 0.081 (unchanged; not caused by images) |

**Photos whose largest real source is under 90 % of the pixels needed** (renders, with the photos involved):

| View | Before | After | Still short after |
|---|---|---|---|
| Desktop 1920 | 21 | 6 | sunset-tiran, poolside-drink, basata-night, safari 01, boats |
| Desktop 1440 | 4 | 1 | basata-night |
| Desktop 1366 | 3 | 0 | none |
| 1440 at 2× (Retina) | 25 | 16 | the 5 above, plus pool-bridge-sea and pool-panorama |
| Tablet 820 at 2× | 18 | 14 | bougainvillea, balcony-view, umbrellas, poolside-drink, basata-night, sunset, safari 01, boats |
| Phone 390 at 3× | 20 | 15 | same as tablet |

Notes:
- The "before" numbers flatter the old site. The test counts the largest file offered, and the old `hd/` upscales were offered at 1800–2100 px without holding that much detail. The real gain shows in the [close-ups](img/image-optimization/before-after-closeups.jpg).
- `pool-bridge-sea` and `pool-panorama` are 2.8:1 bands. On a 2× screen, a full-screen hero shown with `cover` would need about 5,000 px. They now have 3,200 real pixels, against 1,400 before. The originals cannot give more without upscaling, which was not done.
- `umbrellas` on tablets and phones is shown in a tall crop, which needs more height than the 2,133 px master has. It is still far sharper than the 900 px it replaced.

## Performance impact

Total image transfer across the 31 pages, per view, with every lazy image loaded by scrolling to the bottom:

| View | Before | After |
|---|---|---|
| Desktop 1920 | 10.1 MB | 14.3 MB |
| Desktop 1440 | 9.1 MB | 11.0 MB |
| Desktop 1366 | 7.1 MB | 9.1 MB |
| 1440 at 2× | 11.4 MB | 21.8 MB |
| Tablet 820 at 2× | 15.8 MB | 34.7 MB |
| Phone 390 at 3× | 25.2 MB | 40.2 MB |

Image weight goes up, and that is expected. Real camera photos carry fine detail (water, foliage, tiles), and the old upscales did not. Compressing that detail as hard as before would bring the blur back, which the brief rules out. In practice:
- These are totals for 31 pages fully scrolled. Per page, that is about 0.3–0.5 MB on desktop and 1.1–1.3 MB on high-density tablets and phones.
- Images below the fold still load only as the visitor scrolls (`loading="lazy"`). The first screen's cost is mostly the hero, which is preloaded.
- Browsers that support AVIF get AVIF; everyone else gets WebP. Each device downloads only the size its `srcset`/`sizes` picks.
- `/_astro/*` files are cached for a year (`immutable`), so repeat visits and other pages reuse them.
- Layout shift is unchanged, because every image keeps its `width`/`height`.

If page weight on phones becomes a concern, the safe lever is to cap the 3× phone candidates (for example, serve 2× density at most). That would not mean lower JPEG/AVIF quality.

**Live check:** this build was deployed to the preview `admin-stage1.sharks-bay-oasis-website.pages.dev` (deployment 88f2ee4e, behind Cloudflare Access). The homepage hero was confirmed sharp there. Production has not been deployed.

## Pages updated

Every page that shows one of the 20 photos (EN and AR):
- Home
- About
- Accommodation, and all three apartment pages
- Experiences, and the Pools and Beach pages
- Dining
- Contact (unchanged photo, rebuilt)
- Gallery, and all 8 gallery category pages
- 404

No layout, typography, colour, animation, navigation, admin or reservation code changed. The only code change is the `hd/` fallback in `src/lib/photos.ts`.

## Still needed from the owner

- **New photos** (ideally landscape, 3000 px or larger):
  - a balcony with a sea view
  - bougainvillea and apartments
  - boats in the bay
  - a sunset towards Tiran
  - the beach seen from above
  - the Basata café and the beach restaurant
  - diving and the safari, without logos or watermarks
- **Interior style:** the folder has two interior styles:
  - DSC_60xx: tiled floors and striped sofas, as on the site today
  - 476A39xx–40xx: wood floors and grey sofas

  Please confirm which matches the apartments guests book now, so the apartment pages can use the right set.
- **Captions:** confirm the alternatives (lobby, living room, jetty, pool with apartments, panorama, entrance, twin bedroom, garden path) and the captions written for them.
