# Shark's Bay Oasis — Content Inventory & Verification Report

Audit of the old website **www.sharksbayoasis.com** (Laravel site by Prosmart-it, © 2023), carried out 31 October 2026, plus a design/UX review of the reference site (Sunrise Arabian Beach Resort).

- Raw HTML of every reachable page is archived in `raw/old-site/html/` and parsed into `raw/old-site/extracted.json` (`node scripts/extract-old-site.mjs`).
- Original images were downloaded at full resolution (not the `/thumbs/WxH/` thumbnails) into `raw/old-site/images/`, then curated into `src/assets/photos/` (`node scripts/import-photos.mjs`). A contact sheet is in `raw/old-site/contact-sheet.jpg`.
- The old server is very slow (≈45 s per page) and timed out under parallel load. Pages that never returned are listed under [Could not retrieve](#could-not-retrieve).

Verification status legend: **✅ Verified** (stated consistently by the old site), **⚠️ Needs confirmation** (contradictory, garbled or third-party-sourced), **❌ Missing** (needed for a premium site, not found anywhere).

---

## 1. Page-by-page migration map

| Old page | Content extracted | Media | New destination | Status |
|---|---|---|---|---|
| `/` (Home) | Tagline "Discover your dream beach vacation!", "Welcome to Shark's Bay Oasis", "host of several diving centers including White Night", "most legendary place at the Red Sea", Family paragraph, 3 rooms at "0 EGP", services list, gallery tiles, counters (Events served / Qualified staff / International guests / Served breakfast — **no numbers**), contact block, Google Map embed | 7 slider banners (1400×500), gallery tiles | `/` | Content rewritten; counters dropped (no figures) |
| `/about`, `/about/about-us` | Welcome, Family, Resort, Facilities (beach restaurants, diving, beauty spa), Beach (walk-in sea, corals, beach volley, racket, football, sea trips, diving, snorkelling), Pools ("4 swimming pools… some directly view the sea"), Residential, Night vibes | `2323000.jpg` (not retrievable) | `/about`, `/experiences/*` | ✅ / ⚠️ (see §3) |
| `/room` | 3 apartment listings at "0 EGP per night"; 2-bed (3 adults) excerpt is copy of a **Hurghada** property listing | 3 thumbnails | `/accommodation` | Prices removed |
| `/room/one-bedroom-apartment/one-bedroom-apartment` | Description (Booking.com-style), facilities icons, 65 m², "1 or 2 adults", check-in 2 pm / out 12 pm, smoking permitted, children policy, parking | 20 photos `uploads/476A*` (mostly exteriors/beach) | `/accommodation/one-bedroom-apartment` | ⚠️ size, smoking, child policy |
| `/room/two-bedroom-apartment/two-bedroom-apartment-3-adults` | **EN page timed out repeatedly**; AR page retrieved: 101 m², bedroom 1: 1 single, bedroom 2: 3 singles + 1 large double, no smoking | 20 photos `uploads/476A*-1` (duplicates of 1-bed set) | `/accommodation/two-bedroom-apartment-3-adults` | ⚠️ size, beds |
| `/room/two-bedroom-apartment/two-bedroom-apartment-4-adults` | 94 m² (EN = AR), bed config "Bedroom 1: 4 full beds and 4 bunk beds and 4 sofa beds; Bedroom 2: 1 queen bed", mosquito net, no smoking | 20 photos `uploads/DSC_*` (exteriors, beach, 2 interiors) | `/accommodation/two-bedroom-apartment-4-adults` | ✅ size, ⚠️ beds |
| `/service` | 4 services; every excerpt is the About text (no unique copy) | 4 portrait tiles (384×470) | `/experiences` | ❌ unique service copy |
| `/service/diving` | No unique text (About copy repeated) | 15 underwater photos (1280 px) | `/experiences/diving` | ❌ copy |
| `/service/water-sports` | No unique text | banner | `/experiences/water-sports` | ❌ copy |
| `/service/safari` | No unique text | 1 small quad-bike photo (384×470) | `/experiences/safari` | ❌ copy + photos |
| `/service/basata-cafe-sharm-el-sheikh` | No unique text | banner + small tile | `/dining#basata-cafe` | ❌ copy, ⚠️ ownership |
| `/gallery` + 6 categories (`roomes`, `diving`, `our-beach`, `swimming-pools`, `water-sports`, `sharks-bay-oasis`) | Category names only | Category covers (900×600) | `/gallery`, `/gallery/<category>` | ✅ |
| `/video` | 5 YouTube videos: `_RaaGpKfyJU` diving; `cGkU2H_S-S4`, `WTsVDOR6pfo`, `9EKB28qxt7o` water sports; `tLhecBT8NnE` Basata Café | YouTube posters | `/gallery/videos`, experience pages, `/dining` | ✅ |
| `/contact` | Address, 2 phones, email, map | — | `/contact` | ✅ |
| `/page/cancellation-policy` | 48 h cancellation rule; no-show = 1 night | stock "cancelled" stamp image (not migrated) | `/policies/cancellation` | ⚠️ wording garbled |
| `/ar/*` (Arabic mirror) | Full Arabic versions of home, about, rooms, services; AR meta keywords mention "تيم شير" (timeshare) and "شاليهات" | same | `/ar/*` | Used to cross-check facts |
| `robots.txt` | `Disallow:` (allow all) | — | new `robots.txt` | — |
| `sitemap.xml` | Only the homepage listed | — | new `sitemap.xml` (52 URLs, hreflang) | — |

All old URLs above are 301-redirected — see `public/_redirects`.

## 2. Hotel identity

| Item | Value | Status | Where used |
|---|---|---|---|
| Name | Shark's Bay Oasis (AR: منتجع شاركس باى / شاركس باي أواسيس) | ✅ | everywhere |
| Description | "A fully integrated tourism landmark… a beautiful residential resort by the red sea" | ✅ (rewritten) | Home, About |
| Address | Airport Rd., Shark's Bay, Sharm El Sheikh | ✅ | Footer, Contact, schema |
| Map pin | 27°57'15.8"N 34°23'05.8"E (27.954389, 34.384944) from the Google Maps embed | ✅ (verify pin is on the property) | Map, schema |
| Phone | (002) 0693600450 → +20 69 360 0450 | ✅ | |
| Mobile | 00201098884955 → +20 109 888 4955 | ✅ | |
| WhatsApp | Not stated | ❌ | Disabled; set `site.contact.whatsapp` when confirmed |
| Email | reservation@sharksbayoasis.com | ✅ | |
| YouTube | channel UC89IyVJDjcMXsgE3Ai5jSng | ✅ | Footer |
| Facebook / Instagram | Footer icon linked to `#` | ❌ | Omitted |
| Logo | `logo.png` 250×238 transparent (retrieved 2026-11-01) / `logo2.png` 336×264 on white: shark + orange ring + blue wave | ⚠️ low-res, no vector | `logo.png` is the site master (`src/assets/brand/`), used in header, footer and icons — see docs/sharks-bay-oasis-brand-guidelines.md |
| Payment logos | `payment-method.png` in footer | ⚠️ no payment integration exists | Not migrated |
| Analytics | None found in old HTML | — | GA4 optional via env var |
| Booking engine | None. Old "Book Your Room" widget calculated 0 × nights; no provider | — | Replaced by enquiry flow |

## 3. Accommodation — verification detail

| Field | 1-Bedroom | 2-Bedroom (3 adults) | 2-Bedroom (4 adults) | Published? |
|---|---|---|---|---|
| Price | "0 EGP" | "0 EGP" | "0 EGP" | ❌ Never shown. "Rates on request" + enquiry |
| Size | EN **65 m²** / AR **95 m²** | AR **101 m²** (EN unavailable) | **94 m²** (EN = AR) | Only 94 m² shown |
| Adults | EN "1 or 2" / AR "3" / widget "2" | 3 (name) | 4 (name, widget) | 2 / 3 / 4 shown — confirm 1-bed |
| Bedrooms | 1 | 2 | 2 | ✅ |
| Beds | not stated | AR: 1 single + (3 singles + 1 large double) | "4 full + 4 bunk + 4 sofa beds" + 1 queen | ❌ Not shown (clearly erroneous) |
| Smoking | permitted | not permitted | not permitted | ⚠️ Not shown |
| Breakfast | icon shown | icon shown | icon shown | ⚠️ Not shown — conflicts with "self-catering" |
| Wi-Fi | text: free in all areas | icon | icon | ✅ shown |
| Children | "6 years and older are considered adults" **and** "first child 0–11.99 free; second child 0–4.99 free, 5–11.99 pays 50%" | same | same | ⚠️ Not shown; form asks for ages |
| Check-in/out | 2 pm / 12 pm | same | same | ✅ |
| Amenities | A/C, balcony/terrace with pool & sea views, living + dining, flat-screen TV, kitchenette with minibar & kitchenware, shower, free toiletries, towels | same | + mosquito net | ✅ |
| Photos | 20, but mostly resort/beach exteriors | duplicates of 1-bed set | 20 incl. 2 interiors | ⚠️ type-specific interiors missing |

## 4. Facilities & services

| Facility | Source | Status | New location |
|---|---|---|---|
| Private beach, shaded loungers | Rooms text, About | ✅ | `/experiences/beach` |
| Walk-in sea, abundant coral | About | ✅ | Beach, Home "Why" |
| Beach volley, racket, football, sea trips, snorkelling | About | ✅ | Beach |
| Pools — **6** (confirmed by the owner, 2026-11-02; old pages said 4 or 8) | ✅ "6" on Home | `/experiences/pools` |
| Gardens, night relaxation by pools | About | ✅ | Pools & Gardens, About |
| Beach restaurant & mocktail bar | Rooms text | ✅ | `/dining` |
| Basata Café | Service page, video, banner (café lit under "Shark's Bay Oasis" sign) | ⚠️ operated by resort or third party? | `/dining` (no ownership claim) |
| Diving — "host of several diving centers including White Night" | Home | ✅ (third-party centres, labelled as such) | `/experiences/diving` |
| Water sports, safari | Service list, videos | ✅ existence only; no details | Experience pages with "on request" notes |
| Beauty spa | About ("beauty SPA") | ⚠️ single mention | **Not published** until confirmed |
| Shops, grocery delivery, laundry (on request) | Home, rooms text | ✅ | Experiences → Guest services, Dining |
| Children's playground | Rooms text | ✅ (single source) | Guest services, About |
| Free private parking | Rooms text | ✅ | Amenities |
| ~5 km / 3.1 mi from Sharm El Sheikh International Airport | Rooms text (EN + AR) | ✅ source, ⚠️ third-party wording | Home "Why", Location |
| "5-minute drive from Ghibli Raceway" | Rooms text | ⚠️ not used | — |
| "We speak your language!" | Rooms text | ⚠️ which languages? | — |

## 5. Visual assets

58 photos imported (see `src/content/photos.ts` for source path, alt text EN/AR, focal point and category per image).

| Set | Count | Max size | Notes |
|---|---|---|---|
| Resort, pools, gardens (`uploads/476A*`, `photos/shares/DSC_*`, banners) | 26 | 1400×500 banners, 900×600 others | Strong, authentic; no originals above 1400 px exist on the server |
| Apartment interiors | 3 | 900×600 | Only living/kitchenette, double bedroom, twin bedroom |
| Beach | 12 | 900×600 | |
| Dining | 2 | 1400×500 | Basata Café night shot; terrace restaurant |
| Diving | 13 | 1280×1083 | Best resolution on the site |
| Activities | 2 | 1400×500 / **384×470** | Water-sports banner has baked-in text; safari image is tiny |
| Not migrated | — | — | Duplicates (`bb1`, `bb155` thin crops, `DSC_5988-1`, `424245757`), stock cancellation stamp, collage banners `baner002`, `baner6-01` (multi-photo collages with text) |

## Could not retrieve

After repeated attempts (timeouts at 90–400 s):
- `/room/two-bedroom-apartment/two-bedroom-apartment-3-adults` (English) — Arabic version used.
- `/gallery/water-sports` page HTML (images obtained elsewhere).
- `/images/header/logo.png` (retrieved later, 2026-11-01), `photos/shares/2323000.jpg` (About image), `slider/baner5.jpg`, `slider/85555.jpg`, `DSC_8086.jpg`, `uploads/476A3317.JPG`, `476A3592b.jpg`, `DSC_5809-3.jpg`, `DSC_5976.jpg`.

Re-run `scripts/download-old-images.sh raw/old-site/urls2.txt` and `scripts/archive-old-pages.sh raw/old-site/pages2.txt` to retry.

## 6. Missing information (needed from the resort)

1. **Rates** or a booking engine / channel manager (none exists). Until then the site uses an enquiry flow.
2. Confirmed **apartment sizes** for the 1-bedroom (65 vs 95 m²) and 2-bedroom/3 adults (101 m²?).
3. **Bed configurations** for each apartment.
4. **Child policy** (two contradictory versions), **smoking policy**, **breakfast** (offered or not?).
5. ~~**Number of pools**~~ — confirmed: 6 (2026-11-02).
6. Whether **Basata Café** and the **beauty spa** are run by the resort; café opening hours/menu.
7. Details for **diving, water sports, safari** (operators, schedules, prices) — old pages had no text.
8. **Type-specific interior photography** for each apartment, a better **safari** photo, and any photo wider than 1400 px for the homepage hero (current hero is 1400×500).
9. **Vector logo** (SVG/AI/PDF).
10. Social media URLs (Facebook/Instagram), and whether the mobile number is on **WhatsApp**.
11. Official star classification / licence (not shown anywhere — intentionally not claimed).
12. Legal review of the Privacy Policy and the restated Cancellation Policy.

## 7. Reference site review (Sunrise Arabian Beach Resort)

What makes it feel premium, and what we adopted:

| Pattern on reference | Adopted? | Our version |
|---|---|---|
| Centered wordmark, hamburger + persistent "Book Now" | ✅ | Split navigation around a centered wordmark on desktop; hamburger + "Enquire" on mobile |
| Full-screen photographic hero with booking bar overlaid | ✅ | Hero + availability bar that hands dates/guests to the enquiry form (no fake inventory search) |
| Slow, consistent fade-on-scroll reveals | ✅ | One easing curve; masked image reveals, line-by-line headings; disabled under reduced motion |
| Rooms slider with categories | Adapted | Only 3 apartment types → cards + comparison table (sliders hide content) |
| Dining slider with overlay text | Adapted | Alternating editorial venue sections |
| Tiles-with-overlay for activities | ✅ | Editorial grid (desktop) / swipe rail (mobile) |
| Offers carousel, loyalty club, awards, "Best price" chat widget | ❌ | No verified offers, awards or loyalty programme |
| Promotional pop-ups on load (two stacked modals) | ❌ | Deliberately avoided — hurts UX, CLS and conversion |
| Multi-property mega menu | ❌ | Single property: compact dropdowns for Apartments and Experiences |
