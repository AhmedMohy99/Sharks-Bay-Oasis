# Image replacement map

> **Superseded** by [sharks-bay-oasis-master-image-map.md](sharks-bay-oasis-master-image-map.md) (all 66 photos, generated from the code) and [final-image-quality-report.md](final-image-quality-report.md). This file records the first pass (21 photos) and is kept for history.

Source: the owner's Google Drive folder "sharksbay" (2026-11-02). 92 JPEGs, no subfolders, 672 MB, downloaded unchanged to `photo-originals/drive-sharksbay/` (git-ignored). Inventory, contact sheets and duplicate check: `node scripts/photo-inventory.mjs`.

| Group | Files | Size | Usable as clean photos |
|---|---|---|---|
| 476A…JPG (resort, pools, beach, interiors) | 37 | 4374–4500 px, 355 MB | Yes |
| DSC_58xx–62xx (resort, pools, interiors, night) | 32 | 3411–4256 px, 227 MB | Yes |
| DSC_1380, DSC_1467, _ALX9391 | 3 | 4087–4500 px | Yes |
| cover 1–10 | 10 | 3969 px | No: designed covers with logo and text |
| Brochure spreads, 9.jpg | 10 | 2381–3969 px | No: layouts with text overlays |

Duplicates: `Brochure (21&22).jpg` = `Brochure (21&22)2.jpg`, both built on `DSC_6168.jpg`; `cover 2` ≈ `cover 3`; `9.jpg` is built on `DSC_6167.jpg`.

**Root cause of pixelation:** most site photos came from the old site at 900×600 or 1400×500. `src/assets/photos/hd/*` held 2× upscales of those, not real high-resolution files.

Matching was done visually with side-by-side sheets, not by filename. Crops: `node scripts/import-drive-photos.mjs`.

- **Same frame:** the current crop was located inside the original, so composition and aspect ratio are unchanged. The match error is the mean brightness difference on a 0–255 scale; lower is closer.
- **Alternative:** a different frame of the same subject, cropped to the same aspect ratio. These are marked for owner review.

## Replaced (21)

| Website location (main) | Existing image | Replacement | Original resolution | New master | Status |
|---|---|---|---|---|---|
| Homepage hero, gallery | `resort/pool-bridge-sea` 1400×500 (upscaled to 2100) | 476A3374.JPG | 4500×3000 | 3200×1140 | Same frame, error 5.4 |
| Accommodation hero, pools page, gallery | `resort/pools-overview` 900×600 | 476A3374.JPG | 4500×3000 | 3200×2133 | Same frame, error 5.4 |
| Apartment pages, pools page | `resort/pools-terrace` 900×600 | 476A3313.JPG | 4374×2916 | 3200×2133 | Same frame, error 5.4 |
| Home, apartment pages, pools page | `resort/pool-sea-view` 900×600 | 476A3394.JPG | 4500×3000 | 3200×2133 | Same frame, error 4.4 |
| Pools page, gallery | `resort/pool-hillside` 900×600 | 476A3422.JPG | 4500×3000 | 3200×2133 | Same frame, error 5.6 |
| Home final call-to-action, About, pools page | `resort/pool-evening` 900×600 | 476A3643.JPG | 4500×3000 | 3200×2133 | Same frame, error 5.0 |
| Gallery | `resort/lobby-lounge` 900×600 | 476A3289.JPG | 4500×3000 | 3200×2133 | Same frame, error 3.8 |
| About, 2-bedroom page, pools page | `resort/pool-bridge` 900×600 | DSC_5817.jpg | 3785×2513 | 3200×2136 | Same frame, error 12.5 |
| Gallery | `resort/walkway` 900×600 | DSC_5888.jpg | 3951×2735 | 3200×2133 | Same frame, error 3.9 |
| Accommodation, all apartment pages | `interiors/bedroom` 900×600 | DSC_6065.jpg | 3882×2556 | 3200×2131 | Same frame, error 10.5 |
| Home, Experiences, Beach page | `beach/umbrellas` 900×600 | 476A3728.JPG | 4500×3000 | 3200×2133 | Same frame, error 10.8 |
| Gallery | `resort/driveway` 900×600 | DSC_5811.jpg (portrait) | 2728×4069 | 2728×1819 | Same frame, cropped from the portrait original |
| Home, gallery | `resort/lobby` 900×600 | 476A4162.JPG | 4500×3000 | 3200×2133 | Alternative (same lobby and mural); caption updated |
| Accommodation rows, apartment pages, Dining | `interiors/living-kitchenette` 900×600 | DSC_6051.jpg | 3842×2504 | 3200×2133 | Alternative (same apartment style); caption updated, kitchenette not visible |
| Beach page banner, 404 | `beach/jetty` 900×600 (upscaled, full width) | 476A3705.JPG | 4500×3000 | 3200×2133 | Alternative (same jetty); caption updated |
| Accommodation rows, apartment pages | `resort/pool-apartments` 900×600 | 476A3523.JPG | 4500×3000 | 3200×2133 | Alternative; caption updated |
| Home panorama, Experiences, pools page | `resort/pool-panorama` 1400×500 | 476A3422.JPG (band) | 4500×3000 | 3200×1143 | Alternative; also used as `pool-hillside`; caption updated |
| 1-bedroom page, gallery | `resort/entrance` 900×600 | DSC_5805.jpg | 4145×2721 | 3200×2133 | Alternative (same gate) |
| 2-bedroom pages, Accommodation | `interiors/twin-bedroom` 900×600 | DSC_6069.jpg | 4214×2790 | 3200×2133 | Alternative (twin room, same style); review |
| Gallery | `resort/garden-path` 900×600 | DSC_5884.jpg | 4187×2749 | 3200×2133 | Alternative; caption updated |
| Homepage beach banner, Experiences, Beach page hero, Contact map | `beach/aerial` 900×600 (upscaled, full width) | 476A3822.JPG | 4500×3000 | 3200×2133 | Alternative (the original frame 476A3804 is not in the folder; same bay seen from the tower walkway); caption updated |

## Not replaced: no matching photograph in the folder

| Image | Where | Current source | Note |
|---|---|---|---|
| `resort/balcony-view` | Homepage phone hero, Accommodation, apartment pages | 900×600 (upscaled) | Worst remaining. 476A3445 is a different, portrait balcony shot |
| `resort/bougainvillea` | About, 4-adult page | 900×600 | None |
| `beach/boats` | Experiences, Beach, Water sports | 900×600 (upscaled, full width) | None |
| `resort/sunset-tiran` | About hero, Experiences | 1400×500 (upscaled) | 476A3652 is a sunset over the pool, a different composition |
| `resort/poolside-drink` | Dining, pools page | 900×600 | 476A3497 is the same spot without the drink; flagged |
| `resort/gardens`, `lawn`, `steps`, `hillside`, `flowers-sea`, `pool-gardens`, `pool-terrace` | Galleries, apartment pages | 900×600 | DSC_6088 was tried for `gardens` and rejected: it barely shows the lawn |
| `sunset`, `bay-panorama`, `shoreline`, `gazebo`, `jetty-boats`, `loungers`, `shore`, `arch` | Beach, Contact, Home | 900×600 | DSC_1380 is a possible alternative for `bay-panorama`, not applied |
| `dining/*`, `diving/*`, `safari/01`, `water-sports/01` | Dining, Diving, Safari | 384–1400 px | Diving shots appear in Drive only as watermarked covers |
| `archive/*` | About | 1446–1576 px scans | Not part of this set |

The Drive folder also has unused photos that need an owner decision:
- the newer-style apartment interiors (476A3913–4101: wood floors, grey sofas)
- bathrooms (DSC_6073 and DSC_6074)
- night shots (DSC_6100–6190)
- aerial views of the bay (DSC_6235 and DSC_6245)

## CMS compatibility

File names and photo keys are unchanged, so the editor's image keys and `builtin-media.json` still point to the same slots (still 1634 image slots after the rebuild). Staff can still swap any of these photos for a Media library upload.
