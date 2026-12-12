# Final image quality report (2026-11-02)

Every placement is listed in [sharks-bay-oasis-master-image-map.md](sharks-bay-oasis-master-image-map.md).

## Result

| | |
|---|---|
| Drive library inspected | **92 files**, no subfolders, 672 MB. All of them were checked on contact sheets: 72 clean camera photos, 10 designed covers and 10 brochure spreads (logos and text, so not usable as photos). |
| Website photos | **66** keys rendered in **1,634** image slots on 55 pages (EN + AR) |
| Now cut from Drive originals | **37 of 66**: 12 are the exact frame, 25 are the best frame of the same subject |
| Kept, with no matching original in Drive | 21: diving 01–13, the safari and water-sports banners, the beach restaurant, `jetty-boats`, `lawn`, `steps`, `flowers-sea` and `hillside` |
| Kept on purpose | 8 heritage archive prints (scanned at about 1,500 px) |
| Upscaled "HD" files | **All 66 removed** (`src/assets/photos/hd/`). Nothing on the site is an enlarged copy any more. |

## What changed

**Photography (second pass)**

These 16 photos now come from Drive originals:

| Area | Photos |
|---|---|
| Resort | `sunset-tiran`, `balcony-view`, `bougainvillea`, `gardens`, `pool-terrace`, `pool-gardens` |
| Beach | `sunset`, `bay-panorama`, `shoreline`, `boats`, `gazebo`, `loungers`, `shore`, `arch` |
| Dining | `poolside-drink`, used as the Dining hero, and `basata-night` |

`beach/aerial`, the homepage beach banner the owner flagged, is now DSC_6245: a 3,689 px view of the bay from the sea, showing the reef, the jetty, the beach and the resort.

**Art direction and layout**

- **Homepage hero:** this was a 1,400×500 band (2.8:1) stretched to fill a 16:9 screen. It is now a 16:9 crop from the same original (476A3374) at 3,840 px, so a full screen shows the whole crop without cutting the sides or enlarging it.
- **Portrait photos stay portrait:**
  - `balcony-view` (476A3445) is 2,133×3,200. On phones it is the homepage hero, where it now fills the screen without a deep crop.
  - `arch` (476A3582) is 4:5.

  Film strips show both upright, and fixed boxes crop them with focal points.
- **Full-screen photos use 3,840 px masters,** enough for a 2× screen at 1,920 px. This covers the hero, `pools-overview`, `pool-evening`, `jetty`, `aerial`, `boats`, `sunset-tiran`, the Dining hero and `basata-night`. The panorama band is 4,500 px.
- **Focal points** were set per photo, for example: the aerial is anchored on the reef and beach, and the water-sports banner is cropped to the bay and boats instead of the tower.
- **Less repetition:** the About page's Night chapter now uses a real night photograph. It used to repeat the dusk pool shot that the About hero already shows.
- **Hero choices:**
  - The Dining hero is the lantern-lit Bedouin tent its text describes. The terrace frame I tried first had a soft, out-of-focus background.
  - The Water Sports hero uses the boats photo, cropped to the bay and boats.

**Delivery**

- **Formats and sizes:** AVIF, then WebP, then JPEG, in responsive widths. New in-between widths (2,400 for content photos; 3,200 and 2,400 for full-bleed) mean 2× screens no longer jump from 1,920 straight to the full master.
- **Correct sizes for parallax photos:** full-bleed photos are scaled to 112 % for parallax, and `sizes` now accounts for that. Before this, 1,920 px screens were picking a 1,920 file for a 2,150 px box.
- **Loading:** the hero is preloaded and loads eagerly at high priority. Everything else loads lazily. Every image has width and height set, so there is no layout shift.

**Library and caching**

- **One master per photo** in `src/assets/photos/<category>/`. The keys are the IDs used in templates and the CMS, so they were kept as they are; renaming would break the 1,634 CMS image slots.
- **Originals** are in `photo-originals/drive-sharksbay/` (git-ignored). `scripts/import-drive-photos.mjs` (`MAP`) records the source, crop, ratio and size for each photo, and rebuilds every master from the originals.
- **Backups:** previous files and the removed upscales are in `photo-originals/previous-site/`.
- **Caching:**
  - The site has no service worker.
  - Built images have content-hashed names under `/_astro/` and are cached as `immutable`. A changed photo therefore gets a new URL, so browsers and Cloudflare can't serve an old copy.
  - HTML is not cached long-term, so new pages point straight to the new files.
  - No cache purge is needed.

## Quality checks

**Automated check on the final build.** `node scripts/image-qa.mjs dist <out>` opens 31 pages in headless Chrome: every EN page, plus `/ar`, `/ar/accommodation` and `/ar/experiences/pools`. It runs at six views, scrolls through each page so lazy images load, and for every photo decodes the file the browser actually chose, then compares its pixels with the rendered box.

| | Result |
|---|---|
| Page views / photo renders | 186 / 1,528 |
| Broken images | 0 |
| Stretched images | 0 |
| Worst layout shift | 0.081 (unchanged; not caused by images) |

Renders where the best available source is still under 90 % of the pixels needed:

| View | Old site (first pass, before) | After first pass | Now | Still short |
|---|---|---|---|---|
| Desktop 1920 | 21 | 6 | **2** | safari `01` |
| Desktop 1440 | 4 | 1 | **2** | safari `01` |
| Desktop 1366 | 3 | 0 | **2** | safari `01` |
| 1440 at 2× | 25 | 16 | **6** | `beach-restaurant`, diving `06`, safari `01` |
| Tablet 820 at 2× | 18 | 14 | **9** | tall phone/tablet crops of `umbrellas` and `basata-night`, plus the old-site photos |
| Phone 390 at 3× | 20 | 15 | **20** | the same tall crops, plus `steps`, `lawn`, `flowers-sea`, `hillside`, `jetty-boats`, `beach-restaurant`, `01` |

The "old site" column flatters the old site: it counted the upscaled `hd/` files as real resolution. The phone figure is not a regression either. More photos are now real originals, and a 3× phone showing a landscape photo full-height needs over 3,000 px of width, which only the 3,840 px masters have.

**Delivered size.** I also checked which file the browser picks. Some `sizes` hints didn't allow for `object-fit: cover` widening a landscape photo inside tall boxes (arches, 4:5 cards, stacked thumbnails), so the browser chose a file one step too small. After correcting them, renders served under 90 % of what is needed (counting old-site photos) fell, for example from 34 to 13 at 1366 px, 29 to 9 at 1440 px, and 33 to 16 at 2×.

**Visual check.** Screenshots were taken at 1920×1080 and on a 390 px phone at 2×. They cover the home hero (desktop and phone), the beach, dining and closing banners, the About, Dining, Experiences, Beach, Water Sports and Accommodation heroes, two apartment pages, the gallery and the contact map. The table shows the file served against the pixels needed:

| Section | Served / needed |
|---|---|
| Home hero (1920) | 2,400 / 2,109 px |
| Home hero (phone) | 1,500 / 1,236 px |
| Every full-bleed banner (1920) | 2,400 / 2,150 px |
| Basata section | 2,400 / 2,150 px |
| Apartment page main photo | 1,200 / 624 px |

**Page weight.** All images on the 31 pages, fully scrolled:

| View | Total | Per page |
|---|---|---|
| 1920 px | 19.5 MB | about 0.6 MB |
| 1440 px | 12.8 MB | about 0.4 MB |
| 2× screens | about 38 MB | about 1.2 MB |
| 3× phones | 48 MB | about 1.6 MB |

That is more than before, because the files now hold real detail. Below-the-fold images load only on scroll, and quality was not lowered to save bytes.

**Functionality.**
- The build checks pass: 56 pages, 6,527 internal links and assets, redirects, sitemap, security headers, and a scan for secrets.
- The CMS still finds all 1,634 image slots and 64 built-in photos.
- No navigation, typography, colour, admin or reservation code changed.

## Remaining source limitations

| Photo(s) | Where | Why it stays | Needed |
|---|---|---|---|
| `diving/01`–`13` | Diving page, homepage, galleries | 1,280 px underwater shots. The Drive diving images are designed covers with logos and text. | Clean underwater originals |
| `safari/01` | Safari page, homepage card | 384×470, the smallest image on the site | Any real safari photo |
| `water-sports/01` | Water sports | A designed banner, 1,400×500 | Real water-sports photos (the Water Sports hero already uses the boats photo) |
| `dining/beach-restaurant` | Dining | No photo of the beach restaurant in Drive | The restaurant and terrace |
| `jetty-boats`, `lawn`, `steps`, `flowers-sea`, `hillside` | Galleries, apartment pages | No frame of these subjects in Drive (the jetty frame is already used) | Optional |
| Archive prints | About | Historical scans, about 1,500 px | Kept as they are |

**For the owner to check:**
- the captions on the alternatives (listed in the map as "Alternative")
- which interior style is current. The Drive folder has both the tiled-floor DSC_60xx set (used on the site) and the wood-floor 476A39xx–40xx set.
