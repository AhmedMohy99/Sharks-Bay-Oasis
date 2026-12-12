# Sunrise opening: implementation

**Files:**
- `src/components/day/SunriseOpening.astro` (markup, CSS stages)
- `src/scripts/dawn.ts` (timeline, input handling, WebGL, clock, analytics)
- `public/dawn/mask.png` (sky / sea / pool masks)
- `src/assets/photos/day/dawn-tiran*.jpg` (the photograph)

## The source photograph

`476A3652.JPG` from the owner's Drive was taken at **05:35 on 30 Sep 2019**. It looks east from the resort over the gazebo pool and the apartments to the sea, with the sun rising beside **Tiran Island**.

It is used twice, at full resolution, and is never upscaled:

| Asset | Crop | Size | Used on |
|---|---|---|---|
| `day/dawn-tiran` | Full frame, 3:2 | 3840×2560 | Landscape screens (focus 44 % / 0 %, so the sky and horizon are always kept) |
| `day/dawn-tiran-tall` | x 23.7 %–77.0 %, full height | 2400×3000 | Portrait phones (sun at 38.7 % across, pool in centre) |

Astro serves AVIF and WebP from 640 to 3200 px. The browser picks about 1920 px on a 1080p desktop and about 1200 px on a 3× phone. The hero is preloaded with `fetchpriority="high"`.

## Stages

Progress `p` runs from 0 to 1 through four timed stages (keyframes in `dawn.ts`, joined by a monotone cubic so the speed never jumps). A first visit takes about 13.5 s:

| Time | Stage | p | On screen |
|---|---|---|---|
| 0–3 s | Before dawn | 0 → 0.12 | Night grade, stars, a faint cool horizon line. The location, coordinates and clock fade in at the centre. |
| 3–6 s | First light | 0.12 → 0.38 | A glow opens under the horizon and spreads along it. The sky moves from navy to indigo and violet. |
| 6–10 s | Sunrise | 0.38 → 0.80 | Coral, peach and gold. The glow rises to the sun's real position and widens. Light spreads across the sea and the resort. The headline rises at p 0.6 (about 8 s). |
| 10–13.5 s | Morning | 0.80 → 1 | The photograph as taken. The location block glides to the top corner, then the logo, text, calls to action, credit and header follow, each a beat apart. |

**Replays:**
- **Same tab, back on the homepage:** no replay; the final frame shows at once (`sessionStorage['sbo-dawn']`, checked in the head script).
- **Same browser within 30 days:** a 3.2 s version (`localStorage['sbo-dawn-seen']`, written when the intro ends or is skipped).
- **Slow load:** if the script starts after the 3.2 s CSS safety has already shown the final frame, it does not replay.

**Skip intro** is pinned to the top corner under the header while the intro plays, so it is always in view and never under the consent notice. The location block moves from the centre to the corner with transforms only (offsets measured once in `dawn.ts`), so the opening causes no layout shift. The rest of this section describes the shader's grading by `p`.

| p | Stage | What changes |
|---|---|---|
| 0.00 | **Deep night** | The photograph is brought down to a dim moonlit blue: luminance only, tinted midnight. Stars twinkle only in the sky mask. Label: *Before dawn*. Shown: location, coordinates and the live Sharm time. |
| 0.08–0.45 | **First light** | A horizon hairline glows. A warm glow builds under the horizon at the sun's real position. Label: *First light*. |
| 0.20–0.85 | **The sky changes** | The zenith moves midnight → navy → indigo → violet. The horizon moves navy → violet → coral → peach → gold. Stars fade out. |
| 0.30–0.95 | **The resort is revealed** | A noisy light front spreads out from the sun: across the sea first (the light's path is stretched along the water), then down over the pools, the gazebo and the terraces. Ambient light lifts at the same time. |
| 0.55 | Label | *Sunrise* |
| 0.66–0.97 | **Handover** | The painted sky hands back to the photograph's real sky. At p = 1 every pixel is the photograph as taken. |
| ≥ 0.80 | **The brand appears** | The official logo (unaltered, aspect kept), then the headline line by line, the text, *Explore the resort* and *Discover your stay*, and the photo credit. The header fades in. *Skip intro* becomes *Begin the day*. |

**After the intro (desktop):**
- The canvas keeps running at 30 fps while the opening is on screen and the tab is visible.
- The pool and sea move very slightly (masked UV ripple of at most about 0.16 % of the frame), and a faint shimmer lies on the sun's path.

**On touch devices** the canvas steps aside at the end, and the static photograph remains, which saves battery.

## Two render paths, one look

1. **WebGL (most browsers):**
   - A full-screen fragment shader (WebGL 1, no libraries, about 4 KB) samples the same `<img>` the browser already downloaded, so there is no second download.
   - It applies an object-fit-cover transform that matches CSS exactly.
   - It uses `mask.png` (750×500): R = sky, G = sea, B = pool water. The masks were built by colour and connectivity analysis of the frame, then softened. The sky excludes buildings and the island silhouette, and the pool excludes the blue loungers.
   - Pixel ratio is capped at 1.25 on desktop and 1 on touch devices.
2. **CSS (no WebGL, Save-Data, or until WebGL is ready):**
   - The same stages, driven by the registered custom property `--p`: a brightness/saturation filter on the photo, a multiply night tint, a sky gradient clipped to the horizon, CSS stars, a screen-blended sun glow, and a horizon hairline.
   - The sun and horizon positions are computed in CSS to match the cover crop (`--hz`, `--sx`).

## Control and accessibility

- **The page is never blocked:**
  - The opening is the hero section itself, not an overlay.
  - Scrolling, links and the header work at every moment.
  - Any wheel, touch-move, key, scroll or focus fast-forwards to the end in 0.65 s.
  - **Skip intro** (a button with a progress ring) ends it at once and moves focus to the first CTA.
- **No flash:** an inline head script sets `html.dawn-pre` before first paint, so the first frame is already night, not a bright photo. If the script never runs, a CSS safety animation shows the final frame after 3 s.
- **Reduced motion:** no timeline and no canvas. The final frame and the copy show immediately.
- **Arriving mid-page** (anchor link or restored scroll position): the intro jumps to its end.
- **Semantics:**
  - One `<h1>` with the headline.
  - The photograph keeps its descriptive alt text.
  - Decorative layers are `aria-hidden`.
  - The stage words are not live-announced (the skip button and content are available at once).
- **RTL:** the layout mirrors with logical properties. The coordinates and clock stay LTR, and the clock uses Arabic-Indic digits (`ar-EG`).

## Truthfulness

- **The clock** is the **live local time in Sharm El Sheikh** (`Intl`, `Africa/Cairo`, which includes Egypt's summer time), labelled "Now in Sharm El Sheikh". It is never a staged sunrise time.
- **The only fixed time**, 05:35, is the photograph's capture time and is captioned as such.
- **Coordinates** (27°57′ N · 34°23′ E) come from the map pin on the resort's own previous website (`site.geo`).
- **Nothing is invented in the image:** no generated sky, buildings or sun. Every pixel of the final frame is the photograph. The night and dawn stages are grading of that photograph plus a painted sky in the sky mask only.

## Performance

| Item | Cost |
|---|---|
| Opening JS (`dawn.ts`, including the shader) | About 5 KB gzipped, a deferred module |
| `mask.png` | 17.5 KB, fetched only on the WebGL path |
| Hero image | One responsive AVIF (about 330–450 KB at 1920 w). It is the LCP element from the first paint (dimmed, not hidden). |
| Layout shift | None: fixed hero height, and transforms and opacity only |
| Main thread | One draw call per frame. The CSS path updates only custom properties. |

## Analytics

`intro_start` (`full`/`quick`), `intro_complete`, `intro_skip` (`button`, `scroll`, `touch`, `key`, `focus`) and `hero_cta` (`explore`/`stay`). These are recorded only with consent and shown in Admin → Reports → Story journey.
