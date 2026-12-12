# Analytics & conversion tracking

The site has its own **first-party analytics**, stored in the site's D1 database and shown in the admin (Visitor analytics, User journeys, Heatmaps, Sessions & live visitors, Reports). No third party receives the data. GA4 remains optional (below) and is off unless `PUBLIC_GA4_ID` is set.

## Consent and privacy

- Nothing is recorded until the visitor presses **Allow** in the banner (EN/AR). "No thanks" and the browser's Global Privacy Control signal both mean no tracking and no banner.
- Visitors can change their mind at any time with **Privacy settings** in the footer. Withdrawing deletes that browser's visitor record and its sessions on the server.
- Recorded: page paths, referrer/UTM tags, device class and screen width, language, scroll depth, which element was clicked (its CMS key and relative position), form *steps* (viewed / started / submitted / error). Never recorded: anything typed into a form, keystrokes, IP addresses (only used transiently for rate limiting), names or contact details.
- Tracking is disabled inside frames (the admin's heatmap and editor previews never create visits).
- Retention (Admin → Settings): raw events 90 days, sessions and visitor profiles 13 months; sessions linked to an enquiry are kept with the enquiry. The privacy policy states 90 days — update `/privacy` if `retention.eventsDays` is changed.

## Definitions

| Term | Definition |
|---|---|
| Visitor | One browser that gave consent (random id in `localStorage`, no fingerprinting). New = first session in the period is its first session ever. |
| Session | Consecutive activity from one visitor. It ends after **30 minutes** without activity (`analytics.sessionTimeoutMin`), on a new day is *not* split. All timestamps are taken on the server. |
| End type | **Exit** – the visitor left the page (tab closed / navigated away) on the last event; **Timeout** – no activity for longer than the timeout; **Active** – still within the timeout. |
| Engaged time | Time the page was visible and in use (sum of the tracker's heartbeat and leave measurements). |
| Bounce | Session with ≤ 1 page view **and** < 10 s engaged **and** no CTA click **and** no enquiry. |
| Conversion | A session in which an enquiry was successfully stored (linked on the server, never from the browser's word). |
| Abandoned form | Form started but not submitted in the same session. |
| Channel | UTM first: `utm_medium` cpc/ppc/paid → **Paid**, email → **Email**, social → **Social**, organic → **Organic**, other UTM → **Campaign**. Without UTM: search-engine referrer → Organic, social-network referrer → Social, other site → **Referral**, none → **Direct**. |
| Device | Viewport width < 768 px **mobile**, < 1024 px **tablet**, otherwise **desktop**. |
| Time zone | Reports and charts use Cairo time. |

## Attribution chain

Visit → session (landing page, channel, source, campaign) → enquiry. The enquiry form sends only the anonymous session/visitor ids (when consent was given); the server links the stored enquiry to the session. Staff with reservation access see "View the visitor's journey" on the enquiry; the Reports page and CSV exports show conversions per channel, campaign and landing page. Exports contain no guest names or contact details.

## Events

All site events go through `track()` in `src/scripts/analytics.ts` (GA4, if configured) and the first-party tracker in `src/scripts/tracker.ts`. Neither ever receives form field values.

| Event | When | Parameters |
|---|---|---|
| `booking_cta` | Any "Check availability / Enquire / Request your stay" button | `location`, `item` (apartment slug) |
| `availability_check` | Hero availability bar submitted | `location` |
| `reservation_form_start` / `contact_form_start` | First focus inside the form | — |
| `reservation_form_submit` / `contact_form_submit` | **Server confirmed** delivery | `item` |
| `enquiry_form_error` | Delivery failed | `item` |
| `phone_click` / `email_click` / `whatsapp_click` | Contact links | `location` |
| `directions_click` / `map_load` | Directions link / interactive map opened | — |
| `gallery_open` / `gallery_interaction` | Lightbox opened / tile clicked | `item` |
| `video_play`, `view_apartment`, `language_switch` | As named | `item` |

The first-party tracker additionally records page views, scroll milestones (25/50/75/100 %), clicks with element position (for heatmaps), form views, and leave/heartbeat timings.

## Optional: GA4

1. Create a GA4 property and a web data stream for `https://www.sharksbayoasis.com`.
2. In Cloudflare Pages, add build variable `PUBLIC_GA4_ID=G-XXXXXXXXXX` and redeploy. The CSP step allows Google's hosts only when this is set.
3. Before enabling it, extend the consent banner to cover GA4 (it currently only covers the first-party analytics).

## Testing

- Locally, `npm run dev` logs every `track()` event to the console as `[track] …`.
- The admin shows "No data recorded yet" until consenting visitors arrive; nothing is pre-filled or simulated.
