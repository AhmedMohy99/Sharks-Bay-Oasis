# Heritage story: "A story by the Red Sea"

The homepage section sits after the gallery and before Location and the final call to action. Its parts:
- **Component:** `src/components/HeritageStory.astro`
- **Content:** `heritage` in `src/content/pages.ts`
- **Photos:** `src/assets/photos/archive/`

## Photographs

The 8 photographs are the owner's files from `WhatsApp Unknown 2026-11-02 at 10.21.07 PM.zip`. They are used **untouched**:
- no sharpening, filters or re-encoding of the master
- the earlier sharpened copies are kept in `photo-originals/previous-site/archive/`

All 8 are scanned prints at about 1,450–1,576 × 1,000–1,090 px, roughly 3:2. They keep their own aspect ratio and are never cropped in the chapters.

| Archive file | Shows | Used as |
|---|---|---|
| `bay-sign` (1446×1087) | Beach and huts below desert hills, "SHARK BAY" on the slope, mountains behind | Chapter 1 main photo |
| `beach-from-sea` (1576×998) | The beach from the water: huts, white arches and steps on the hillside | Chapter 1 side photo; then/today pair 2 |
| `beach-umbrellas-sign` (1515×1038) | Palm-thatch umbrellas on the beach, reed structures, the hillside sign | Chapter 2 main photo; then/today pair 1 |
| `beach-camp` (1501×1047) | A long Bedouin tent on the sand, reed shelters, a minibus and cars | Chapter 2 side photo |
| `thatched-restaurant` (1572×1001) | Diners at wooden tables under a reed-and-palm roof with woven lampshades | Chapter 3 main photo; then/today pair 3 |
| `evening-gathering` (1536×1024) | Three people at night in traditional dress | Chapter 3 side photo |
| `bedouin-dress` (1536×1024) | Two people in embroidered Bedouin dress | Chapter 4 main photo |
| `coral-rocks` (1536×1024) | Limestone rocks in clear water, with the coast behind | Chapter 4 side photo |

## Historical accuracy: to confirm with the owner

The text describes only what the photographs show. Nothing below has been published, and none of it should be until the owner confirms it:
- **Dates:** the date or decade of each photograph. Every chapter shows "Undated archive photograph" until then.
- **The sequence:** chapters are grouped by subject (coast, beach, dining, people), not by time.
- **People:** who is in the photographs, and whether they agree to be shown. No names are given.
- **Venues:** whether the thatched restaurant and the tent camp were run by the resort or by an earlier camp on the bay.
- **Firsts:** any founding date, founder, or "first" or "oldest" claims. None are made.
- **Then/today pairs:** these are matched by subject only. The page says so, and no pair claims to show the same viewpoint.

## Editing in the admin (Website editor)

The build tags the section automatically, so an editor can do all of the following without code changes:

| Task | How |
|---|---|
| Publish or unpublish the section | Hide or show the section (the whole `<section>`), or move it |
| Edit text | The eyebrow, heading, lead, archive note, each chapter's period, title and text, the then/today heading and the tab labels are all editable |
| Add a verified date | Replace "Undated archive photograph" with the period, for example "1990s" |
| Replace a photo | Any chapter or comparison photo can be swapped for a Media library upload |
| Add, remove or reorder chapters | Chapters are list items: duplicate one to add a chapter, hide one to remove it, drag to reorder. The numbers (01, 02…) follow the order automatically. |

These changes are made per language (EN and AR).

## Interaction and accessibility

- **Slider:** the then/today slider is a native range input, so it works with mouse, touch (dragging across the photo) and keyboard (arrow keys). The tabs switch between the three pairs.
- **Animation:** on first view the slider sweeps once from "then" towards "today". This is skipped for visitors who prefer reduced motion.
- **Lightbox:** clicking a chapter photo opens it full size, with Previous and Next for the section's photos.
- **Tested:** desktop at 1440 px, phone at 390 px, and Arabic on the phone. Nothing overflows sideways, there are no script errors, and the slider, tabs and lightbox all work.
