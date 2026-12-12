# Updating content

There are two layers:

1. **Admin → Website content** (day-to-day edits, no developer needed). Staff with *Website manager* or *Super Admin* open any page in a visual editor and click what they want to change: text, photos/videos (from the Media library), button destinations, cards and sections (hide, move, duplicate), and the page's search-engine title and description. Changes are saved as a **draft**, previewed exactly as guests will see them, and go live with **Publish** (live within ~15 seconds). Every publish is a revision that can be restored. *Add a page* copies an existing page (EN + AR together) and lists it wherever its template is listed; *Archive* takes a page offline (404) and removes it from menus, listings and the sitemap. *Site settings* holds contact details, WhatsApp and a dated promotion bar.
   These edits are stored in D1 and applied at the edge on top of the built pages — the files below are untouched.
2. **The source files below** (structural changes, new page types, redirects). A rebuild re-keys edited elements by their original content, so if a developer rewrites a text in the source, any admin edit of that same text no longer applies and shows up in the editor as the new source text.

## Source files

The base content is stored as **typed content files in Git**:

- **No admin login to attack** and no database to back up. The public site stays 100% static and fast.
- **Every change is reviewed and reversible.** Each edit is a commit, and Cloudflare rebuilds and deploys automatically (about 1–2 minutes).
- **Mistakes are caught before going live.** A missing translation, unknown photo, missing alt text or broken link fails the build (`npm run qa`) instead of reaching guests.

## Where things live

| To change… | Edit | Notes |
|---|---|---|
| Phone, email, address, WhatsApp, social links, check-in/out | `src/content/site.ts` | Setting `whatsapp: '201098884955'` turns on WhatsApp buttons site-wide |
| Apartment names, descriptions, size, guests, amenities, photos | `src/content/accommodation.ts` | `size: null` hides the size until it is confirmed |
| Facilities & experiences, guest services | `src/content/experiences.ts` | |
| Homepage, About, Dining copy | `src/content/pages.ts` | Text inside `<em>…</em>` shows in italic |
| Photo alt text, gallery category | `src/content/photos.ts` | Every photo needs EN + AR alt text |
| Videos | `src/content/gallery.ts` | YouTube IDs |
| Buttons, form labels, error messages | `src/i18n/ui.ts` | |
| Page titles & descriptions (SEO) | Each page's `title`/`description`, or `meta` blocks in `pages.ts` | |
| Old-URL redirects | `public/_redirects` | |

Every text field has an `en` and an `ar` value. Always update both.

## Adding a photo

1. Save the original (largest available, JPEG) as `src/assets/photos/<folder>/<name>.jpg`, e.g. `beach/morning-swim.jpg`.
2. Add an entry to `src/content/photos.ts` with the key `beach/morning-swim`: alt text (EN + AR), category, and optionally `focus: '50% 30%'` to control cropping.
3. Reference the key wherever needed (an apartment's `photos`, an experience `hero`, …). Gallery category pages pick it up automatically.

Astro produces AVIF/WebP in several sizes, so never upload pre-shrunk images.

## Adding prices or offers later

There are deliberately no price fields today. When the resort has confirmed rates or a booking engine:

- **Booking engine:** set the engine URL in `site.ts` and point the `/reservations` CTAs to it. Keep the enquiry form as a fallback.
- **Offers:** add `src/content/offers.ts` and an `/offers` page. Only then add schema.org `Offer` markup, with real prices and validity dates.
