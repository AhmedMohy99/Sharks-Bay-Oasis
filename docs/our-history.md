# Our History page (`/our-history`, `/ar/our-history`)

Status: **live in production** since 2026-11-08: commit ef22b48, Cloudflare Pages deployment 32e74682, at https://sharks-bay-oasis-website.pages.dev/our-history and /ar/our-history. Deployed with the client's approval and verified on production: nav link, 6 chapters, 7 milestones, sliders, EN/AR, desktop, tablet and phone, no console errors (Chromium only). The www.sharksbayoasis.com domain still points to the old site.

Files:
- `src/content/history.ts`: all text (EN and AR) and which photo goes where.
- `src/pages/[...locale]/our-history.astro`: layout, styles and interactions.
- Nav: `src/components/Header.astro` (desktop nav and mobile menu), `src/components/Footer.astro`, `src/lib/routes.ts` (sitemap and admin page list), `src/i18n/ui.ts` (`history` label).
- Test: `scripts/qa-history-cms.mjs` (local CMS round trip: edit, add, hide, reorder, swap photo, publish, then reset).

## Accuracy rules

The page states no fact that the resort has not published or that a photograph does not plainly show.

| Content | Source |
|---|---|
| Address "Airport Road, Shark's Bay, Sharm El Sheikh" | Official website |
| Walk-in sea and abundant coral, "one of the few places in the area" | Official website |
| Four pools on different levels, some facing the sea | Official website |
| Several diving centres in the bay | Official website |
| Residential resort, beach restaurants, gardens | Official website |
| Coordinates 27.954° N, 34.385° E | Site settings (`site.geo`) |
| Sunrise beside Tiran Island | The resort's own sunrise photograph (`resort/sunset-tiran`) |
| Reed huts, palm thatch, Bedouin tent, a name laid out on the hillside | What the archive prints show |
| Sharm was a fishing town and military post; Sinai returned to Egypt in 1982 under the Egypt–Israel peace treaty; "City of Peace"; 3 resorts in 1982 → 91 in 2000 | [Wikipedia: Sharm El Sheikh](https://en.wikipedia.org/wiki/Sharm_El_Sheikh) |
| Umbarak ("Umbi"), a Bedouin fisherman, switched to diving in 1982 with 2 fishing boats and built huts on the beach for Sharm's first divers; "since 1983" | Umbi Sharks Bay's own site: [About Umbi](https://sharksbay.com/about-umbi-mr-umbarak/), [home page](https://sharksbay.com/) |
| Umbi's diving village is on the same bay, below Shark's Bay Oasis on the cliff | [Travel blog, tipstrips.ru](https://tipstrips.ru/en/sharks-bay-sharm-el-sheikh-2/) |
| The bay is a few minutes from the airport | Map distance: about 3 km from the coordinates to the airport |

The page tells the story of the **bay** (public, sourced history) and of the **resort today** (official facts). What it does **not** say, because nothing confirms it:
- no construction, renovation or ownership dates **for the resort**. The only resort date is the opening year, **2005**, confirmed by management on 2026-11-08 (Trip.com also lists 2005). A property site's "due date 2013" for an apartment phase is unconfirmed and not on the page;
- no founders, owners or changes of ownership of the resort;
- no claim about who took the archive prints, when, or in what order. Each print is labelled **"Undated archive print"**;
- no names of the people in the photographs.

Timeline: Before 1982 → 1982 → 1982–1983 → Undated · the archive years → 1982–2000 → 2005 → Today. 2005 (the resort opens) is confirmed by management; every other date is a sourced fact about Sharm or the bay.

### Decisions from management

- **Whose archive is it?** Confirmed by management on 2026-11-08: the archive prints are the resort's own. The page now calls them "Shark's Bay Oasis's own archive".
- **Naming Umbi:** the story names a neighbouring business, Umbi Sharks Bay Diving Village, using its own published history. **Approved by the client on 2026-11-08: keep it.** If that changes, cut it in the admin: edit the Early days text and hide the "1982 – 1983" milestone.

Then/today pairs are matched by place and subject, not by exact viewpoint. The page says this in the Evolution intro.

## Editing in the admin (Website editor → Our History)

Each language is edited separately: switch to Arabic to edit the Arabic page.

| Task | How |
|---|---|
| Edit a chapter title or text | Click the text and type. |
| Publish or unpublish a chapter | Sections panel → hide or show the chapter. Chapter numbers (01, 02…) renumber themselves. |
| Reorder chapters | Sections panel → move up or down. |
| Add a milestone | Milestones list → **Duplicate** an item, then edit its date, title and text. Move it into place. |
| Remove a milestone | Hide it. |
| Edit a date or caption | Click the date or caption and type. |
| Add a then/today pair, an archive print or a "today" card | Duplicate an existing item, then replace its photos and text. |
| Replace a photo | Click the photo → choose from the Media library (upload first) or a built-in photo. |
| Reorder pairs, prints or cards | Move up or down in the list. |
| Publish | **Publish**. The public page updates within about 15 seconds. |

Tested on a local copy with `scripts/qa-history-cms.mjs`: 14 of 14 checks passed. It covers editing a title, date and caption; duplicating a milestone; hiding a chapter; reordering pairs and milestones; replacing a pair photo with an upload; and confirming that Arabic was unaffected. It then resets everything.

## Information needed from management

Nothing below appears on the page until it is confirmed.

1. ~~**Opening year**~~: confirmed as 2005 and added to the timeline.
2. **People:** who founded or ran the early camp, and whether they want to be named.
3. **The archive prints** (confirmed as the resort's own): for each of the 8 prints, the approximate year, if anyone remembers it.
   - In particular, was the thatched restaurant (print 8) and the tent camp (print 1) part of the resort?
4. **Construction and renovation milestones:** for example the first apartments, each pool, the beach restaurants, the diving centre and the jetty. A year for each, or a decade.
5. **People in the photographs:** prints 3 and 5 show guests or staff in Bedouin dress. Do you have their consent to publish, or should we use other photos?
6. **The then/today pairs:** please confirm that each pair shows the same place:
   - bay sign → beach sign;
   - beach from the sea → today's bay panorama;
   - thatched restaurant → today's beach gazebo.
7. **More photographs:** any further historical photographs (you mentioned you will send these). Original scans are best: the current prints are only about 1,450–1,576 px wide.
8. **Print 2 (`archive/beach-umbrellas-sign`):** this print is left off the page until you decide whether to use it.

Related: the About page's archive text ("as its first guests knew it") also implies a date order that nobody has confirmed. It should be checked against the same answers.

## Image quality and loading

- Archive scans are small (1,446–1,576 px wide). They are shown uncropped and are never upscaled or sharpened at build time. On large high-DPI screens the then/today slider shows them at their native resolution, so they look softer than the modern photos. Better scans would fix this.
- Measured on the local build, cache disabled:

  | Screen | First screen | Whole page (scrolled to the end) | LCP |
  |---|---|---|---|
  | Desktop 1440 px, 1× | 696 KB | 3.0 MB, 26 images | 0.6 s |
  | Phone 390 px, 3× | 951 KB | 4.4 MB, 21 images | 0.3 s |

- All images are AVIF or WebP with responsive sizes. Only the opening print loads eagerly.
- The largest download is the closing full-bleed sunset on 3× phones: 1 MB, lazy-loaded at the end of the page. It uses the shared `ArtPhoto` sizing, as the Dining page does. A portrait crop of the sunset would reduce it.
