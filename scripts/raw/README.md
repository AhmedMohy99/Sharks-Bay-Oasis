# Developing the client's DJI DNGs (8 Nov 2026)

Used once to turn the approved drone raws into site photos; kept so the result can be reviewed or redone.

1. `node dng-preview.mjs <file.DNG> <outPrefix>`: extracts DJI's embedded 960 px preview (the colour reference).
2. Write the preview as raw RGB (sharp `.raw()`), then
   `python -I develop-dng.py <file.DNG> <out> <preview.rgb8> 960 630`. This runs LibRaw (camera WB, AHD, linear sRGB),
   applies the DNG's own GainMap vignetting correction, and matches tones to the preview.
3. `python -I match-saturation.py <out> <preview.rgb8> 960 630`: matches overall saturation to the preview.
4. `node ../import-approved-2026-11.mjs`: exports to `src/assets/photos`.

Needs `rawpy` and `numpy` (installed outside the repo, with `--target`).
