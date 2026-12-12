# Shark's Bay Oasis — brand guidelines (website)

**The idea:** *the Red Sea seen from the resort.* The signature colour is **Coral Blue**, the exact blue of the
wave in the official logo. It is set against the deep water of the bay, the clear shallows, the logo's
warm coral ring and the resort's whitewashed Sinai stone.

Everything below is implemented as tokens in `src/styles/global.css`. Components use the
**semantic roles**, never raw hex values.

---

## 1. Logo

| File | Use |
|---|---|
| `src/assets/brand/sharks-bay-oasis-logo.png` | **Master.** 670 × 646, transparent. The redrawn logo supplied by the owner on 2026-11-02 (it replaces the earlier 250 × 238 web copy). Only the white ground was removed: the white inside the shark and the waves is kept. Every rendering and icon comes from it. |
| `public/brand/sharks-bay-oasis-logo.png` | Same file at a stable URL, for structured data. |
| `public/brand/sharks-bay-oasis-logo-original.jpg` | Reference: the file as supplied (1000 × 1000 JPEG on white). |

**Rules**
- Use it as supplied. Never recolour, crop, outline, stretch or redraw it. Scale it by height only; the rendered ratio stays 670 : 646.
- Below about 150 px wide the built-in lettering is illegible. The logo then appears as a **lockup** with the name set beside it (`Logo.astro`): Cormorant Garamond for English, El Messiri for Arabic.
- Clear space: at least 0.6 × the mark's height on all sides.
- **Light backgrounds** (ivory, sand, lagoon mist): use it as is. Its orange ring and coral-blue wave are the palette's anchors.
- **Dark backgrounds** (ocean, abyss): use it as is. The white body and the ring carry it.
- **Over photography**: add a 1 px white edge and a soft shadow (`drop-shadow` filters). The artwork itself is unchanged.
- **Sizes:** the header mark is 46 px tall on phones, 60 px on desktop, and settles to 50 px when the bar turns solid. The footer mark is 104 px.
- **Icons:** `npm run brand:icons` generates the favicons (ICO and PNG), the Apple touch icon and the maskable app icons from the master.

---

## 2. Colour

### Palette

| Name | Token | HEX | Role |
|---|---|---|---|
| **Coral Blue** (signature) | `--coral-blue` | `#10ACEB` | The logo's wave. Primary buttons, rules, wave glyphs, highlight fills; text and icons on dark |
| Reef | `--reef` | `#07628F` | Coral blue deepened so it can be **text** on light: highlighted words, eyebrows, links, icons |
| Reef Deep | `--reef-deep` | `#054A6C` | Pressed and hover state of reef |
| Deep Ocean | `--ocean` | `#0D3550` | Dark sections, primary-button hover |
| Ocean 2 | `--ocean-2` | `#124767` | Gradients and placeholders on dark |
| Abyss | `--abyss` | `#0B1F2C` | Body text, footer, text on coral blue |
| Aqua | `--aqua` | `#5FD0E6` | Shallow-water highlight: focus rings and accents on dark |
| Lagoon Mist | `--lagoon-mist` | `#E5F4F7` | Pale aqua section background |
| Lagoon Tint | `--lagoon-tint` | `#CDEAF2` | Icon discs, chips, steppers, info panels |
| Coral Ring | `--coral-ring` | `#F95521` | The logo's ring: decorative only |
| Coral | `--coral-text` | `#A33E18` | The warm note: italic numerals (01, 02…) |
| Coral Soft | `--coral-soft` | `#F7A079` | Warm numerals on dark |
| Ivory | `--ivory` | `#F9F5EE` | Page background |
| Shell | `--shell` | `#FFFDF8` | Cards, panels, inputs |
| Sand | `--sand` | `#EFE5D3` | Warm alternate sections (dining, location) |
| Stone | `--stone` | `#5F574E` | Muted text |

### Contrast (WCAG 2.x, checked)

| Pair | Ratio | Use allowed |
|---|---|---|
| Abyss on Coral Blue (primary button) | 6.5 : 1 | all text |
| Coral Blue on Ocean | 4.95 : 1 | all text |
| Coral Blue on Abyss | 6.5 : 1 | all text |
| Reef on Ivory / Mist / Sand | 6.1 / 5.9 / 5.3 : 1 | all text |
| Coral on Ivory / Sand | 5.9 / 5.2 : 1 | all text |
| Coral Soft on Ocean | 6.3 : 1 | all text |
| Stone on Ivory / Mist / Sand | 6.5 / 6.3 / 5.7 : 1 | all text |
| Coral Blue on Ivory | 2.4 : 1 | **never text**: fills, rules and glyphs only |
| White on Coral Blue | 2.6 : 1 | **never**: always use abyss on coral blue |

### Balance

- **Coral blue is the identity, not the wallpaper.** It appears in every viewport, but as accents: the primary button, highlighted words, eyebrow glyphs, active states, hover rules and icon discs.
- Section rhythm alternates **ivory → lagoon mist → ocean/photography → sand**. Adjacent sections are always separated by a change of background, a wave edge or a full-bleed photograph.
- Warm coral appears **only** in numerals and the logo. Coral blue does the rest.

### Semantic roles (use these in components)

`--accent` (signature blue as text and icons) · `--accent-fill` (signature blue as fills) · `--accent-strong` ·
`--accent-tint` · `--accent-warm` · `--action-bg` / `--action-fg` / `--action-hover-bg` / `--action-hover-fg` ·
`--bg` · `--bg-alt` · `--bg-aqua` · `--bg-inverse` · `--surface` · `--section-bg` · `--text` · `--text-muted` ·
`--text-inverse(-muted|-soft)` · `--line` · `--border` · `--focus` · `--error(-strong|-soft)` · `--shade` (overlay RGB)
· `--ivory-rgb` (translucent bars).

**Section contexts:**
- `.on-dark` remaps the roles for dark sections. For example, `--accent` becomes coral blue and the button hover turns white.
- `.on-dark.deep` uses abyss as the background.
- `.on-aqua`, `.on-sand` and `.on-shell` set the background, and `--section-bg` follows.

A component placed in any of these contexts is correct without extra rules.

---

## 3. Typography

| Role | English | Arabic | Weight |
|---|---|---|---|
| Display (h1–h3, lockup name) | **Cormorant Garamond** | **El Messiri** | 500 / 400 italic · AR 600 |
| Body, UI, buttons | **Manrope** (variable) | **IBM Plex Sans Arabic** | 400–600 · AR 400/600 |

- **The pairing:** a calm, high-contrast serif for headings and a clean grotesque for reading. El Messiri gives Arabic headings the same calligraphic elegance; its Arabic subset is only 12.6 KB.
- **Highlighted words:** `<em>` in headings is set in italic (upright in Arabic) and coloured with `--accent`. Use one highlighted phrase per heading at most.
- **Scale:** `--fs-display` 3–7.5 rem · `--fs-h1` 2.6–5.5 · `--fs-h2` 2.1–3.5 · `--fs-h3` 1.6–2.1 · `--fs-h4` 1.25–1.5 · `--fs-lead` 1.125–1.31 · `--fs-body` 1–1.06 · `--fs-small` 0.875 · `--fs-eyebrow` 0.75. All are fluid `clamp()` values.
- **Line heights:** display 0.98–1.05 · h3 1.15 · lead 1.6 · body 1.7 (Arabic headings 1.3–1.4, Arabic body 1.85).
- **Letter spacing:** headings −0.01em · eyebrows 0.22em uppercase · buttons and link-arrows 0.16em uppercase · Arabic always 0. Arabic headings are sized at 82–85% of English.
- **Loading:** self-hosted, with metric-matched fallbacks for the Latin fonts.
  - English pages preload Cormorant 500.
  - Arabic pages preload El Messiri 600 (13 KB) and Plex 400, which keeps layout shift on Arabic text pages at about 0.
  - El Messiri uses `font-display: optional`: it is used when it arrives within the first ~100 ms. On a very slow first visit, headings render immediately in Plex instead of delaying or jumping.
  - **Measured cost:** Lighthouse's throttled simulation still counts the El Messiri download in the Arabic homepage headline's load. Locally that's about +0.3 s, and the mobile score went from 90 to 87. English pages were unaffected; the homepage went from 94 to 95–96.

---

## 4. Visual motifs

All motifs are subtle, drawn from the resort's real setting, and defined once as tokens.

| Motif | What it evokes | Where | Token / class |
|---|---|---|---|
| **Wave glyph** | A small, steady swell | Before every eyebrow, in coral blue | `--motif-glyph`, `.eyebrow::before` |
| **Wave edge** | The shoreline contour | Tops of aqua, ocean, sand and footer sections; bottom of every page hero | `--motif-wave`, `.wave-top`, `.ph-wave` |
| **Light on water** | Sunlight caught on the sea floor | Faint, static texture on dark sections, the footer and the mobile menu | `--motif-caustics`, `.caustics` |
| **Arch** | The whitewashed arches of the resort's own buildings | Portrait photos only: apartment cards, the gardens bougainvillea, the jetty inset | `.arch` |
| **Shoreline hairline** | Light along the waterline | Bottom of the solid header, fading from coral blue to aqua | `.site-header::after` |
| **Sun sweep** | Light passing over water | A soft light band crosses photos on hover | `.media.zoom::after` |

**Don'ts:** no sea-life illustrations or clip-art, no more than one wave edge per section, the texture never behind long body text on light, and arches only on portrait images.

---

## 5. Components

| Component | Style |
|---|---|
| **Primary button** `.btn` | Coral blue with abyss text, uppercase 0.16em. Hover: an ocean fill sweeps in with white text (white fill and abyss text on dark sections) |
| **Secondary** `.btn.ghost` | Outline in the current text colour; fills ocean on hover |
| **On photography** `.btn.light` | White outline; fills coral blue on hover |
| **Link-arrow** | Uppercase with an underline; a 2 px coral-blue rule draws in on hover |
| **Navigation** | 2 px coral-blue underline on hover and on the current page; the shoreline hairline under the solid bar |
| **Eyebrow** | Wave glyph plus uppercase label in `--accent` |
| **Cards** (apartments, contact) | Shell surface with a hairline border; a coral-blue rule appears on hover; icons sit in lagoon-tint discs |
| **Booking card / reservation aside / success panel** | 3 px coral-blue top border |
| **Info notes** | Lagoon mist with a 3 px coral-blue start border |
| **Forms** | Shell inputs; focus is a reef border plus a coral-blue glow. Steppers are lagoon tint and turn coral blue on hover. The nights summary is a tint panel with a coral-blue edge |
| **Gallery** | Active tab underlined in coral blue; caption icons on coral blue; lightbox buttons fill coral blue on hover |
| **Rails** | Round outline buttons that fill coral blue on hover |
| **Loading states** | Photo placeholders show lagoon mist (ocean 2 on dark), never grey; the form spinner uses the button's text colour |
| **Focus** | 2 px `--focus` outline (reef on light, aqua on dark, white on photography) |
| **Selection** | Coral blue with abyss text |

---

## 6. Missing official assets (request from the hotel)

1. A **vector logo** (SVG, AI or PDF). The best copy is a 1000 × 1000 JPEG received over WhatsApp.
2. A **simplified small mark** (shark and ring without lettering) for favicons.
3. A **white or one-colour logo** for photography and dark grounds.
4. Any **official brand specification**. The colours here were sampled from the earlier logo. The redrawn logo uses a calmer wave blue (about `#4A8CBC`) and orange (about `#F07428`); the palette has not been changed to match yet.
