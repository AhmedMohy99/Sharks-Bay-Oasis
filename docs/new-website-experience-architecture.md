# A day by the Red Sea: experience architecture

The homepage is now one continuous day at Shark's Bay Oasis, from before dawn to after dark. The visitor's path is **Discover → Experience → Explore → Choose your stay → Reserve**.

There is no booking form on arrival. "Reserve" stays in the header, and the phone bar appears after the first screen. Availability links sit beside each apartment, and the full invitation comes at the end of the day.

## The day is real

The resort's own photographs come from two professional shoots. Their EXIF capture times cover a full day:

| Shoot | Times (camera clock) | What it shows |
|---|---|---|
| 30 Sep 2019 | **05:32–06:00** | The sun rising beside Tiran Island over the pools; the beach, the jetty and the Bedouin tent in first light |
| 30 Sep 2019 | 06:02–07:49 | Pools, the tower walkway and the apartment interiors in morning light |
| 29 Sep 2019 | 12:47–14:35 | Pools from above, the sea views, the bay |
| 28 Dec 2012 / 29 Sep 2019 | 15:00–15:50 | Pools, gardens, balconies, the Bedouin seating and the beach bar |
| 28 Dec 2012 | 16:54–17:08 | Apartments and lawns in the last light (the December sunset in Sharm is about 16:50) |
| 28 Dec 2012 | 21:49–22:53 | Night: the lit pool, lantern paths, the rock garden, the palm avenue and the entrance |

Each chapter uses photographs from its own time of day. The time stamps beside photos (`src/content/day.ts → shotAt`) are those EXIF times.

**Corrected along the way:** three photos were captioned as sunset or evening on the live site. They are sunrise and early-morning frames: the sun is over Tiran Island, which lies **east** of the resort. Their alt text is corrected in `src/content/photos.ts` (`resort/sunset-tiran`, `resort/pool-evening` and `beach/sunset`). The keys are unchanged so admin edits keep working.

## Chapters (homepage)

| # | Chapter | Purpose in the journey | Content | Lead photo (time) |
|---|---|---|---|---|
| 01 | **Before dawn** | Arrival and identity | Sunrise opening: location, coordinates, live Sharm time | `day/dawn-tiran` (05:35) |
| 02 | **Sunrise** | Discover | Statement on how the sun reaches the bay; the welcome copy, the facts (3 apartment types, 6 pools, check-in) and a link to About | `beach/sunset` (05:47), Bedouin tent (05:56), umbrellas (05:59) |
| 03 | **The morning** | Choose your stay | "Mornings of your own": morning interiors, then each apartment as an editorial row with its facts, "View apartment" and "Check availability" | Interiors (07:00–07:37) |
| 04 | **The blue hours** | Experience: beach and Red Sea | Full-screen bay from the sea, walk-in reef copy, the pools from above, and an experience index (beach, pools, diving, water sports, safari) | Bay (14:20), pools (12:47) |
| 05 | **Afternoon** | Experience: pools, gardens, daytime dining | The slow part of the day: gazebo pool, garden path, Bedouin seating, beach bar; Beach Restaurant & Mocktail Bar; "The day in pictures" gallery strip (lightbox) | Pool gazebo (15:25) |
| 06 | **Sunset** | Heritage | **The story of Shark's Bay** (archive chapters plus then/today slider), then "As the light turns", on a sand → coral → violet → night gradient | Apartments in last light (17:06) |
| 07 | **After dark** | Evenings and Reserve | Lantern-lit avenue, the pool at night, Basata Café dining by lantern light, guest testimonials (when supplied), the invitation, then location and contact | Avenue (22:53), pool (22:23), rock garden (22:22) |

The brief's ideal order (opening → resort → beach → pools → experiences → accommodation → dining → history → gallery → reservation → contact) is adapted to the brief's own day sequence. Its chapter 03 is "The Morning = accommodation", so the apartments come third, but they are framed as a morning ("waking up here"), not as booking cards. Booking actions on them are text links, not forms.

## Navigation and orientation

- **Day indicator** (`DayProgress.astro` and `scripts/journey.ts`):
  - A pill fixed at the bottom of the inline-start side shows a sun on a horizon arc, the chapter number and the chapter name. On phones it shows the number only and sits above the reservation bar.
  - The sun moves along the arc chapter by chapter, and a moon replaces it after dark.
  - Tapping the pill opens a chapter list with plain anchor links.
  - It is hidden over the opening.
- **Chapter colour:** each chapter has its own background (peach dawn → ivory morning → deep sea → warm sand → sunset gradient → night navy), so colour carries the time of day. These are static CSS gradients: no scroll-linked repaint and no layout shift.
- **Header:** unchanged (logo, menu, Reserve). On the homepage it fades in at the opening's brand stage, and it stays focusable throughout.
- **No scroll hijacking:** native scrolling, no smooth-scroll library, no pinned or horizontal scroll-jacking. Reveals and parallax reuse the site's existing IntersectionObserver and transform-only code.

## Editing (CMS)

All new text, images, links and sections are plain HTML. The build's `cms-annotate` step therefore tags them automatically, and admins can edit them per language in **Admin → Website editor**:
- Chapter titles and copy
- Photo swaps from the Media library
- Hiding or reordering sections
- The heritage chapters, dates and captions

The history section keeps its editable placeholders for facts that management must confirm (see `docs/heritage-story.md`).

**Testimonials:** `day.testimonials` in `src/content/day.ts` is empty on purpose, because no verified guest reviews were supplied. Add real quotes, with the guest's permission, and the "From our guests" block appears in After dark.

## Analytics (existing first-party system, consent-gated)

| Event | Fired by | Admin |
|---|---|---|
| `intro_start` (`full` / `quick`), `intro_complete`, `intro_skip` (`button` / `scroll` / `touch` / `key` / `focus`) | `scripts/dawn.ts` | Reports → Story journey |
| `hero_cta` (`explore` / `stay`) | click, `data-track` | Calls to action and Story journey |
| `chapter_view` (chapter id), `chapter_menu_open`, `chapter_jump` | `scripts/journey.ts` | Story journey ("Reached 0X …") |
| `accommodation_view` (slug), `experience_view` (slug), `history_view`, `resort_view` | `[data-view]`, 35 % visible, once | Story journey |
| `gallery_interaction` / `gallery_open` | Existing gallery and lightbox | Story journey, heatmaps |
| `booking_cta`, `reservation_form_start` / `_submit` (server-confirmed) | Existing | Funnel, forms, Story journey |

Nothing is sent without the visitor's "Allow" in the existing banner. The server's existing validation (`type: 'track'` with a lowercase label) already accepted these events, so no backend endpoint changed. The only server change is the new **Story journey** aggregate in `admin-analytics.ts → reports()`.

## What else changed

- **Shared header, footer, CMS, admin, reservations, enquiry API, Arabic and other pages:** unchanged in behaviour.
- **QuickEnquiry booking bar:** removed from under the homepage hero. The component file is untouched.
- **`HeritageStory`:**
  - Accepts a `chapter` attribute and now has `id="story"`.
  - Records `history_view`.
  - Its eyebrow is now "The story of Shark's Bay".
