# Aurelia Bay: reference analysis

**Reference:** https://aureliabay.pages.dev/

**Inspected:** 5 November 2026 in a live browser at 1024×768 desktop and 375×812 mobile, including its HTML, CSS (60 KB) and JavaScript (34 KB main bundle, plus a WebGL worker and a booking chunk). Every point below was observed, not assumed.

## What it does

| Area | How it works (observed) |
|---|---|
| **Opening** | A full-screen preloader (`#preloader`, `position: fixed`, `z-index: 9600`), painted in **WebGL inside a Web Worker** (`OffscreenCanvas`, `sunrise.worker-*.js`). A CSS fallback (`.pl-css`) layers a sky, a dawn gradient, a sun disc, the sea, glitter and a horizon line, all driven by CSS variables `--hz`, `--sx`, `--sy` and `--sun-r`. |
| **Clock** | Rolling digit strips (`data-roll`) count **05:45 → 05:52**. This is a scripted time, not a live clock. The label swaps "Before dawn" → "Sunrise". It also shows a location line ("Southern Bali") and coordinates (8°47′ S · 115°07′ E). |
| **Sun → photo** | The sun rises, then the hero photo is revealed through an **iris**: a radial `mask-image` hole centred on the sun grows (`--iris`, `--hole`). Phases are fixed in code: `sunrise 0.42 · uiOut 0.9 · reveal 0.9 · unlock 1.8`. |
| **Returning visitors** | `sessionStorage['ab:visited']` adds a `returning` class, which gives a shorter intro. Reduced motion gets the `reduced` class and no timeline. |
| **Hero** | A full-bleed photo with an art-directed portrait crop and AVIF/WebP, a 2D-canvas "firefly" particle layer, and a per-character split headline ("Where the day begins *slowly*"). The prompt reads "Scroll to begin your day". |
| **Day structure** | The sections are named for times of day: `#dawn` 01 → `#sunrise` 02 → `#villas` 03 Morning → `#noon` 04 → `#hours` 05 Afternoon → `#guests` 06 → `#midnight` 07. Each has a `data-time` and a `data-label`. |
| **Day indicator** | Fixed in the bottom corners: chapter number and name at bottom-left, and at bottom-right a clock that updates with scroll plus a small sun moving along a horizon arc. |
| **Interactions** | Lenis smooth scroll, GSAP ScrollTrigger scrubbing, and a horizontal pinned villa gallery. Also a manifesto paragraph with inline image "pills", a marquee, a pinned "hours" timeline with a giant clock, a review carousel (drag and keys), magnetic buttons and scramble-on-hover links. |
| **Colour** | The background moves warm ivory → peach → amber for the afternoon → navy with stars and a moon for the finale. |
| **Type** | Zodiak (display serif, with italics as accents) and Switzer (sans). Tiny uppercase labels with wide tracking and numbered eyebrows ("02 —— SUNRISE 06:20"). |
| **Booking** | A "Reserve" button in the nav opens a booking panel (a separate chunk). No form appears on arrival. |
| **Mobile** | The same sequence with a portrait sunrise, the clock moved to the bottom, and a "Menu" overlay. The hero is a portrait crop. |

## What we keep, what we change

**Kept as ideas, rebuilt our own way:**
- The day as the organising principle.
- Numbered chapter labels.
- A discreet sun-on-an-arc progress indicator.
- A cinematic opening that never blocks.
- A shorter intro for returning visitors.
- Colour moving with the day.
- Editorial rather than card layouts.
- Booking held in the nav until the visitor is ready.

**Deliberately different, for Shark's Bay Oasis:**
1. **No synthetic sunrise.** Aurelia paints a generic sea in WebGL and only then reveals a photo. Ours **relights one real photograph**: the sun rising beside Tiran Island, taken from the resort at 05:35 on 30 Sep 2019 (EXIF). It goes from night to morning, and the light front travels from the real sun across the real sea to the real pools.
2. **A truthful clock.** Aurelia's 05:45 → 05:52 is staged. Ours shows the **live local time in Sharm El Sheikh** (Africa/Cairo, labelled "Now in Sharm El Sheikh"). The only "05:35" on the page is the photograph's capture time, and it is stated as such.
3. **Times you can trust.** Every chapter time and photo time stamp is the photo's EXIF capture time, so the "day" really happened.
4. **No scroll hijacking.** Native scrolling only: no Lenis, no pinned sections, no horizontal scroll-jacking. That keeps the existing site's performance budget, about 10 KB of JS per page.
5. **No overlay preloader.** The opening *is* the hero section, so the page is readable and scrollable from the first frame.
6. **The brand stays.** Coral Blue (`#10aceb`) is used for accents and the sun-arc progress, plus the official logo, Cormorant Garamond and Manrope. We do not use Aurelia's gold-on-ivory palette.

## Reproduced vs not

**Reproduced in spirit:**
- A staged opening.
- Chapter structure and labels.
- A progress arc.
- Colour transitions between chapters.
- Editorial image layouts.
- An invitation under a night sky at the finale.

**Not reproduced:**
- Smooth-scroll libraries and GSAP.
- The fake clock.
- The magnetic and scramble micro-interactions.
- The pinned horizontal gallery, which hurts touch usability and INP.
- The sound toggle and the currency switcher (the resort has no prices online).
