# Website improvement audit — Shark's Bay Oasis

Audited on 31 Oct 2026 against the live build at https://sharks-bay-oasis-website.pages.dev (commit `1526b5f`), the design reference (sunrise-resorts.com/arabian-beach-resort) and the original site (sharksbayoasis.com).

**How the audit was done**
- Read every component, page, content file, the enquiry API and the Cloudflare configuration.
- Headless-Chrome sweep (`scripts/qa-browser.mjs`) of 40 URLs (EN + AR) at 390 px and 1440 px. It found no console errors, failed requests, broken images, horizontal overflow or CLS above 0.1.
- Lighthouse (mobile) on 8 live pages; the baseline is below.
- Contact sheet of all 58 property photos (`scripts/contact-sheet.mjs`).

**Baseline — Lighthouse mobile, live site, before changes**

| Page | Perf | A11y | Best pr. | SEO | LCP |
|---|---|---|---|---|---|
| Home EN | 98 | 100 | 100 | 100 | 2.4 s |
| Home AR | 86 | 100 | 100 | 100 | 3.8 s |
| Apartments | 98 | 100 | 100 | 100 | 2.2 s |
| Apartment detail | 90 | 100 | 100 | 100 | 2.4 s |
| Experiences | 91 | 100 | 100 | 100 | 3.3 s |
| Dining | 81 | 100 | 100 | 100 | 4.2 s |
| Gallery | 87 | 100 | 100 | 100 | 4.0 s |
| Reservations | 100 | 100 | 100 | 100 | 1.4 s |

**Overall verdict.** The technical foundation is sound: static Astro, bilingual routes, server-validated enquiry API, structured data, redirects and accessibility. The weaknesses are in art direction, conversion details and one hard blocker: email delivery.

## Issues

| # | Area | Current problem | Why it matters | Recommended improvement | Priority | Page / component |
|---|---|---|---|---|---|---|
| 1 | Reservations backend | `/api/enquiry` returns **503 not_configured**: no email provider key is set, so every genuine enquiry fails. The hotel domain's DNS is at prosmart-it.net (not Cloudflare), so Cloudflare Email cannot be used without moving DNS. | The site's main conversion path cannot deliver anything. | Keep the honest failure. Add a one-click "send this enquiry by email" fallback (pre-filled `mailto:` with all details) plus both phone numbers. Document the 10-minute Resend setup. **Needs a Resend account or DNS access from the hotel.** | Critical | `functions/api/enquiry.ts`, `EnquiryForm` |
| 2 | Hero image quality | Hero photos are at most 1400×500 or 900×600. A portrait phone crops a narrow slice of the panorama, upscaled about 5× on device pixels, so it looks soft. | First impression on most visitors' devices. | Art-direct the hero: a portrait-friendly photo for phones (the arched balcony framing pool and sea), the panorama for desktop. Create 2× Lanczos-upscaled, lightly sharpened masters for full-bleed use. Add a subtle grain layer that hides residual softness. | High | Home hero, `PageHero` |
| 3 | Homepage story | The order is hero → intro → apartment cards → experience grid → "why" list → mosaic → map → CTA. The beach, pools & gardens and dining have no section of their own. The page repeats card/grid layouts. | The brief's core selling points (Red Sea, pools, gardens, Basata Café) are under-told. | Rebuild as a 10-chapter journey, each chapter with a distinct composition (see the brief's sequence). | High | `index.astro` |
| 4 | Homepage headline | "Where the desert meets the reef" is good but generic, and the copy doesn't mention apartment-style privacy. | Positioning. | New headline and lead about the Red Sea as everyday life, private apartments, pools and gardens, using no new facts. | Medium | `content/pages.ts` |
| 5 | Mobile availability | The quick availability bar is hidden below 900 px, so phone visitors can't enter dates on the homepage. | Most traffic is mobile. | Show the bar directly under the hero on phones, styled as a booking band. | High | `QuickEnquiry`, home |
| 6 | Apartment listing | Three small equal cards, each repeating the same CTA pair. Amenities aren't shown, and size shows nothing when unverified. | Accommodation is the product; it should feel like one. | Large editorial rows: a photo set, facts (size shown as "on request" when unverified), four key amenities with icons, "View apartment" and "Check availability". Keep the comparison table. | High | `accommodation/index.astro`, `ApartmentCard` |
| 7 | Apartment detail | A single hero image; photos are a small strip far down the page. Amenities are a flat list. Only one phone number in the booking card. The mobile sticky bar doesn't preselect the apartment. | Guests want to see the apartment first. | Gallery-first hero: a desktop mosaic (1 large + 4) and a phone swipe carousel with counter, both opening the lightbox. Group amenities (comfort, living, kitchen, bathroom, arrival). Show both phone numbers. Pass the apartment into the sticky "Check availability" link. | High | `accommodation/[slug].astro`, `MobileBar` |
| 8 | Experiences page | Five identical alternating image/text rows. The beach, the main reason to stay, gets no extra weight. | The brief asks for this to be the most immersive page. | Five distinct compositions: a full-bleed beach band with overlapping photos, a pools collage, an underwater mosaic on dark, a water-sports panorama, and safari as a typographic chapter with a small framed photo (the source is only 384×470). | High | `experiences/index.astro` |
| 9 | Dining page | Three identical alternating rows. | Little personality. | Basata Café as a full-bleed night scene with the video. The beach restaurant as an overlapping pair. The self-catering kitchen on sand. Keep the seasonal note. | Medium | `dining.astro` |
| 10 | Gallery filtering | Each category is a separate page load with no transition. The CSS-column masonry orders photos down columns, so reading and lightbox order differ from the visual order. Wide panoramas get no emphasis. | The brief asks for smooth filtering and a portfolio feel. | In-page filtering with animated transitions (URL updates to the existing category routes, which stay crawlable). A row-ordered editorial grid where panoramas span two columns. Hover captions. The lightbox follows the filtered set. | High | `GalleryView`, `GalleryGrid` |
| 11 | Lightbox | Images swap without direction, and only the next image is preloaded. | Polish; swipe feels abrupt. | Directional slide/fade, preload both neighbours, swipe threshold with vertical-scroll tolerance, reduced-motion respected. | Medium | `Lightbox` |
| 12 | Guest selection | Adults and children use `<select>`s, and children's ages are one free-text field. | Error-prone, so staff must reply asking for ages. | +/− steppers. One age dropdown per child (required when children > 0, validated on client **and** server). Live "N nights" summary. | High | `EnquiryForm`, `lib/enquiry.ts` |
| 13 | Phone field | Free text with no country code. | International guests drop the prefix, so the team can't call back. | Country-code selector (common source markets, default by language) plus number. Combined server-side format. | Medium | `EnquiryForm` |
| 14 | Draft loss | Reloading or navigating away loses the form. | Long forms abandoned on mobile. | Keep a session draft (never personal data in URLs). Restore it on return, clear it on success. | Medium | `EnquiryForm` |
| 15 | Contact consistency | Several places show only the landline: home location, final CTA, apartment card, mobile menu. | The brief requires both reservation numbers everywhere. | Show both numbers with `tel:` links in every contact block, and add them to the mobile menu. | Medium | Home, apartment, `Header` |
| 16 | Image correctness | `water-sports/01` shows green forested hills, not Sinai scenery; it is likely stock from the old site. `safari/01` is only 384×470. Interiors are shared across all apartment types. | Authenticity and trust. | Don't feature `water-sports/01` on the homepage, and flag it for confirmation. Show the safari photo framed, never full-bleed. Keep the "representative interiors" note. | Medium | `content/photos.ts` |
| 17 | Motion | Reveals fire on almost every element, including each grid item, so the same fade repeats everywhere. | Repetition feels templated. | Reveal at section/composition level only. Add mask reveals for feature imagery, a hero entrance sequence, staggered lines for headings, refined hover states and directional gallery transitions. Respect reduced motion throughout. | Medium | `global.css`, pages |
| 18 | Performance (AR, dining, gallery) | Dining LCP 4.2 s, gallery 4.0 s, home AR 3.8 s on mobile. Panorama heroes are served as 1400w on phones and decoded at a large cover size. | Core Web Vitals. | Art-directed phone sources at the right size, `sizes` matching cover crops, and LCP image priority. Re-measure after changes. | Medium | `PageHero`, `Photo` |
| 19 | Homepage gallery preview | Every mosaic tile links to /gallery instead of opening the photo. | An extra click before seeing anything. | Filmstrip preview that opens the lightbox in place, with a "View full gallery" link. | Low | Home |
| 20 | Grain/texture & greenery | The palette lacks the "subtle tropical greenery" from the brief. Large photo areas look flat. | Brand richness. | Add a restrained palm-green token for small accents (gardens chapter, success states). A subtle grain on full-bleed photography. | Low | `global.css` |

## Needs confirmation from hotel management (not published until confirmed)
- **Email delivery.** A Resend account (or similar) and DNS records on `sharksbayoasis.com` so enquiries reach reservation@sharksbayoasis.com.
- **Apartment sizes.** One-bedroom (EN 65 m² vs AR 95 m²) and two-bedroom 3-adult (101 m² on the AR page only).
- **Bed configurations** for each apartment type.
- **Sea vs pool views** per apartment type. All are currently described as "pool, towards the sea".
- **Type-specific interior photography.** All three types currently share the same three interior photos.
- **Water-sports photo** (`water-sports/01`): is it really Shark's Bay? It looks like a different coastline.
- **WhatsApp.** Is +20 109 888 4955 on WhatsApp? It stays hidden until confirmed.
- **Opening hours and menus** for Basata Café and the beach restaurant.
- **Guest reviews.** None with attribution/permission are available, so none are shown.

## Implementation status (31 Oct 2026)

| # | Status | What changed |
|---|---|---|
| 1 | **Partly done; blocked on hotel** | Failures stay honest (HTTP 502/503, no fake success). The failure state now includes a one-click "Send it by email instead" (pre-filled `mailto:` with every field) and both phone numbers. The deployment guide was corrected: DNS is at prosmart-it.net. Real delivery still needs a Resend key and DNS records. |
| 2 | Done | `scripts/enhance-photos.mjs` builds 2× Lanczos masters (`hd/…`). `ArtPhoto` serves a portrait crop on phones and a panorama on wide screens, with `sizes` that match the cover crop. Grain overlay added. |
| 3 | Done | Homepage rebuilt in 10 chapters: hero, availability bar, intro + reasons, pools & gardens panorama/collage, apartment rail, full-bleed beach, experiences index, dining & Basata, filmstrip, location, final CTA. |
| 4 | Done | New headline "Where the Red Sea becomes your *everyday*" (AR: «حيث يصبح البحر الأحمر جزءًا من يومك»). |
| 5 | Done | The availability bar shows on every screen size. Dates are computed in local time (the old code used UTC). |
| 6 | Done | Editorial rows with a 3-photo set, facts (size "On request" when unverified), key amenities and both CTAs. Comparison table kept. |
| 7 | Done | Gallery-first detail page: desktop mosaic, phone swipe carousel with counter, "Show all photos" opens the lightbox. Grouped amenities, rates, both phones. The phone sticky bar preselects the apartment. |
| 8 | Done | Five distinct compositions; the beach leads full-bleed. |
| 9 | Done | Basata full-bleed night scene with video, overlapping beach-restaurant pair, kitchen on sand, a venue index and the seasonal note. |
| 10 | Done | In-page filtering (View Transitions where supported) on the same URLs as the category pages. Back/Forward supported. Row-ordered grid; panoramas span two columns; hover captions. |
| 11 | Done | Directional transitions, both neighbours preloaded, swipe ignores vertical scrolling, Home/End keys, filtered-set aware. |
| 12 | Done | +/− steppers, one age select per child (required, validated client- and server-side), live nights summary. |
| 13 | Done | Country-code selector (36 markets, preselected from browser language), combined into one number for the email. |
| 14 | Done | Session-only draft is restored with a notice and cleared after a confirmed send. |
| 15 | Done | Both numbers appear on home location, final CTA, apartment booking card, mobile menu, reservations, footer and contact. |
| 16 | Done | `water-sports/01` (promotional collage with "WATER SPORTES" caption) is hidden from the gallery. Sea trips are illustrated with the bay's boats. Safari is shown framed only. |
| 17 | Done | Reveals at composition level; mask reveals for imagery; hero line sequence; refined hovers. Everything respects reduced motion. |
| 18 | Done | See Lighthouse after-measurements in the final report. |
| 19 | Done | Filmstrip opens the lightbox in place. |
| 20 | Done | `--palm` / `--palm-soft` used for restored-draft notice and success state. `.grain` utility added. |

Also fixed during the work:
- `aria-labelledby` pointed at nonexistent ids on the homepage; `SectionHead` now takes an `id`.
- The `hidden` attribute was overridden by component `display` rules; it now always wins.
- iOS background scrolling under the open mobile menu.
