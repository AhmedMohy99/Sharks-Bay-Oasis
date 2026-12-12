# Client feedback, November 2026: rejected photos and mobile map

Status: **Phases 1–4 are on staging. One slot (the Dining header) is still waiting for an approved photo.**
Branch: `day-redesign`. Nothing in this change is in production.

## Phase 1: rejected photos

The client's references (WhatsApp, 6 Nov 2026) were matched by eye against every photo in `src/assets/photos`.

| Rejected photo | Source (from `src/content/photos.ts`) | What it shows | How identified |
|---|---|---|---|
| `beach/aerial` | Owner's Drive `sharksbay/DSC_6245.jpg` | The bay from the sea, with the resort, beach and Sinai mountains. It was the **Beach / "Blue Hours" background**. | The client's screenshot of the Blue Hours section (14:20) |
| `beach/umbrellas` | Owner's Drive `sharksbay/476A3728.JPG` | Palm-thatched umbrellas on the sand, with a boat behind | Screenshot "05:59 Palm-thatched umbrellas on the sand", plus the gallery grid |
| `beach/loungers` | Owner's Drive `sharksbay/476A3753.JPG` | Wide-angle close-up of thatched umbrellas with blue poles and wooden loungers | Gallery grid photo (bottom middle) |
| `beach/shore` | Owner's Drive `sharksbay/476A3668.JPG` | Wide-angle close-up of thatched umbrellas and loungers | Gallery grid photo (bottom right) |
| `resort/poolside-drink` | Owner's Drive `sharksbay/476A3712.JPG` | Bedouin-style tent with floor cushions (homepage Sunrise 05:56, Dining header) | In the client's zip; removal confirmed by the client on 8 Nov |

**Origin:**
- All four are recorded as the owner's own Google Drive camera files (`476A…` = Canon file names, `DSC_…` = Nikon/Sony).
- Nothing indicates they are AI-generated or stock. The heavy, painterly look in the client's screenshot of `beach/aerial` comes from strong processing of the original file.
- We have no evidence about who took them.

**Kept, pending the client's confirmation:**
- `archive/beach-umbrellas-sign`: an archive print of the beach with thatched umbrellas, used in the heritage story.
- `beach/shoreline`: a second photo of the same view as `beach/aerial`, taken from the sea. It is marked hidden, so it appears in no layout and no gallery.
- `resort/pool-terrace` and `day/balcony-chairs`: they contain white pool umbrellas, not beach umbrellas.

**Where they were used, and what is there now:**

| Place | Before | Now (until the approved photos arrive) |
|---|---|---|
| Homepage, Blue Hours background (EN + AR) | `beach/aerial` (wide), `beach/umbrellas` (portrait) | Sea-gradient panel `data-photo-pending="home-blue-hours"`. The 14:20 capture time was removed. |
| Homepage, Sunrise chapter figure | `beach/umbrellas` (05:59) | Removed. On phones the remaining portrait photo keeps its offset column. |
| Homepage, "Below the surface" Beach thumbnail | `beach/loungers` | Sea-gradient thumbnail `home-exp-beach` |
| Homepage, "The day in pictures" filmstrip | `beach/umbrellas`, `beach/shore` | Removed from the strip (10 photos remain) |
| Experiences page, Beach band | `beach/aerial`, `beach/umbrellas` | Sea-gradient panel `experiences-beach` |
| Experiences page, three-photo strip | `beach/umbrellas`, `beach/jetty-boats`, `beach/shore` | `beach/jetty-boats` only |
| Experiences page, social share image | `beach/aerial` | `resort/sunset-tiran` (the page's own hero) |
| Beach experience page, hero | `beach/aerial`, `beach/umbrellas` | Dark hero kept, with sea-gradient panel `experience-beach`. The share image falls back to the site default. |
| Beach experience page, gallery and Gallery → Beach | The three umbrella photos | Removed (they were listed automatically by category) |
| Heritage story, Then/Now | "Shade on the beach" pair (`now: beach/umbrellas`) | Pair removed (two pairs remain) |
| Location map placeholder (homepage and Contact) | `beach/aerial` | Sea gradient with the pin (see Phase 2) |
| Homepage, Sunrise chapter portrait | `resort/poolside-drink` (05:56) | Removed (later filled; see Phase 4) |
| Dining page header | `resort/poolside-drink` | Dark header with sea-gradient panel `dining-hero` (**still pending**) |
| Admin media library (built-in photos) | All five | Gone (the list is generated from the photo folder) |

**Files:**
- The five JPGs were deleted from `src/assets/photos/beach/`. Copies are kept outside the site in `D:\SharksBay\rejected-2026-11-08\`, and the originals remain in git history.
- `scripts/import-drive-photos.mjs` no longer lists them, so re-running it cannot bring them back.
- Because the files no longer exist, the build fails if any page still references them.
- The clean build also confirmed that no image derived from them remains in `dist/`.

**Not checked:** content published through Admin → Website content is stored in the production database, which was not read. If an editor had placed one of these photos through the CMS, it would need removing there.

## Phase 2: mobile map

**What was found:** tested in headless Chrome as an Android phone, an iPhone (user agent only), a tablet and a desktop, on the homepage and Contact page, using real touch events.
- The map **did load** on every device. There were no script or CSP errors and no overflow.
- On a phone the experience was poor:
  1. The map box was 4:3, about 355 × 266 px. Google's own controls took much of it.
  2. The embed searched bare coordinates, so the pin had **no name or information**.
  3. In Google's embed on touch screens, **one finger does not move the map**: the page scrolls, and Google shows "use two fingers". Pinch-zoom and two-finger panning worked in testing. On iPhone, Safari cannot make an iframe full-screen, so there is no larger view.
  4. The iframe was created with `loading="lazy"` inside a clip-path reveal container, which can stop it starting on some mobile browsers.
  5. The placeholder before loading was the rejected aerial photo.

**Fix** (`src/components/MapEmbed.astro`, `src/content/site.ts`):
- The embed now searches Google's listing "Sharks Bay Oasis". The pin is labelled with the resort's name, and Google adds **Open in Maps**, which on a phone opens the Maps app with full one-finger gestures.
- The map is taller on phones (4:5, at most 72 % of the screen height, at least 360 px), and 4:3 on small tablets. The desktop size is unchanged.
- The iframe loads eagerly once requested, and focusing it no longer scrolls the page.
- The placeholder is a sea gradient with the pin, the "Show interactive map" button, the cookie notice and the directions link. Nothing loads from Google before the visitor asks.

**To confirm with the client:** Google's "Sharks Bay Oasis" listing is at 27.95256, 34.38561. The site's own coordinates (from the old website's pin) are 27.95439, 34.38494, about **215 m** apart. "Get directions" still uses the site's coordinates. Which point is the entrance?

**Tested:**
- Headless Chrome emulating Android, an iPhone user agent, a tablet and a desktop.
- Pinch and two-finger pan change the map. One-finger drag does not (Google's behaviour).
- Page layouts at 360, 390, 768 and 1440 px: no overflow, console errors or broken images (40 paths).
- Journeys 32/32. Scroll reveals: 792 elements, all visible.

**Not tested:** real iPhone/Safari and real Android devices. Staging is behind Cloudflare Access.

## Phase 4: approved photos (8 Nov 2026)

The client sent two drone raws and pasted two phone photos into the chat.

| Approved file | What it shows | New key | Size on site |
|---|---|---|---|
| `DJI_0266.DNG` (DJI FC3411 drone raw) | The bay from the air: resort, beach, jetties, boats | `beach/bay-aerial` | 3840 × 2560 |
| `DJI_0258.DNG` (DJI FC3411 drone raw) | The pools, bridge and sun terrace from above | `day/pools-aerial` (file replaced) | 3200 × 2133 |
| `DJI_20261103071853_0878_D.JPG` (phone, 3 Nov 07:18) | Thatched shades on the beach below the Shark's Bay Oasis sign | `beach/sign-beach` | 3840 × 2160 |
| `DJI_20261018161028_0224_D.JPG` (phone, 18 Oct 16:10) | Garden steps, flowering tree and palms, sea glimpse | `resort/garden-steps` | 3200 × 1800 |

**Raw development:**
- The DNGs' embedded previews are only 960 px wide, so the raws were developed instead (`rawpy`/LibRaw).
  - Settings: camera white balance, AHD demosaic, linear sRGB, 16-bit.
- **The DNG's own vignetting correction (GainMap, OpcodeList3) was applied.**
  - Without it, the corners were up to 4× too dark.
- Tone and saturation were matched to DJI's own embedded rendering, so the result looks like the camera's JPEG at full resolution.
- The DNG's distortion opcode is essentially identity (about 0.1 % chromatic correction) and was not applied.
- **No retouching, sky replacement or generative edits.**
- **Capture times:**
  - The drone EXIF clock reads 22:12 and 22:20 for daylight photos, so it is wrong, and no time is shown for these two.
  - The phone photos' times are real.

**Where they went:**

| Place | Now |
|---|---|
| Homepage, Blue Hours background | `beach/bay-aerial` (phones crop to the beach and jetties) |
| Homepage, Sunrise portrait | `resort/garden-steps` (no time: it was taken at 16:10, not at sunrise) |
| Homepage, "Below the surface" Beach thumbnail | `beach/sign-beach` |
| Homepage, Blue Hours pools figure, and filmstrip | `day/pools-aerial` now really shows the pools from above. The old file was a lobby photo filed under that name. Its 12:47 time belonged to the lobby frame and was removed. |
| Experiences page, Beach band | `beach/bay-aerial`. The sign photo was tried here first, but its large lettering sat behind the heading and text. |
| Experiences page, photo strip | `beach/sign-beach`, `beach/jetty-boats` |
| Beach experience page, header and share image | `beach/sign-beach` |
| Galleries | The three new beach and resort photos join their categories automatically. |

**Still pending:** the **Dining page header** (`data-photo-pending="dining-hero"`). None of the approved photos shows dining, and no stand-in was used.

**Not used:** the Downloads folder also had `DJI_20261018134211_0133` / `…0134` (a close-up of the sign over the thatched terraces, plus edited copies). The client did not include them in the approved message.

**Files:**
- **Originals:**
  - The DNGs, phone JPEGs and full-size developed JPEGs are in `photo-originals/approved-2026-11-08/` (git-ignored).
  - The previous `day/pools-aerial` file is in `photo-originals/previous-site/day/pools-aerial.before-2026-11-08.jpg` and in git history.
- **Export script:** `scripts/import-approved-2026-11.mjs`.
