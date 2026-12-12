// Replaces low-resolution site photos with the owner's camera originals
// (Google Drive folder "sharksbay", downloaded untouched to photo-originals/drive-sharksbay).
//
// For each entry in MAP:
//   match: true  → the Drive file is the same frame as the current site photo. The script
//                  finds where the current crop sits inside the original (scale + offset
//                  search on small greyscale copies) and cuts that same area at full resolution,
//                  so composition, focal point and aspect ratio stay exactly as they are.
//   match: false → a different frame of the same subject. It is cropped to the current photo's
//                  aspect ratio around `focus` (x, y as 0–1 of the original); `zoom` > 1 crops tighter.
//                  `ratio` replaces the old aspect ratio where the layout now follows the photo
//                  (e.g. 16/9 for full-screen heroes), and `max` raises the long-edge limit for
//                  photos shown full-bleed, so 2× screens at 1920 px get real pixels.
// Output is written to src/assets/photos/<key>.jpg (long edge ≤ 3200 px or `max`, never upscaled, q90),
// the previous file is kept in photo-originals/previous-site/<key>.jpg, and the upscaled
// "hd/<key>" master from scripts/enhance-photos.mjs is removed so the real photo is used.
//
//   node scripts/import-drive-photos.mjs            (all entries)
//   node scripts/import-drive-photos.mjs --dry      (report crops only)
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const DRIVE = 'photo-originals/drive-sharksbay';
const PHOTOS = 'src/assets/photos';
const BACKUP = 'photo-originals/previous-site';
const LONG_EDGE = 3200;
const dry = process.argv.includes('--dry');

// Long edge for photos shown full-bleed (heroes, banners): 2× a 1920 px screen.
const FULL = 3840;

export const MAP = {
  // Homepage hero: was a 1400×500 band cut from this frame; now 16:9 so a full screen shows it uncropped.
  'resort/pool-bridge-sea': { file: '476A3374.JPG', match: false, ratio: 16 / 9, focus: [0.5, 0.3], max: FULL },
  // Rejected by the client (8 Nov 2026), so deliberately absent: beach/aerial (DSC_6245),
  // beach/umbrellas (476A3728), beach/loungers (476A3753), beach/shore (476A3668),
  // resort/poolside-drink (476A3712, the Bedouin tent). See docs/client-feedback-2026-11.md.
  // Same frame as the current photo
  'resort/pools-overview': { file: '476A3374.JPG', match: true, max: FULL },
  'resort/pools-terrace': { file: '476A3313.JPG', match: true },
  'resort/pool-sea-view': { file: '476A3394.JPG', match: true },
  'resort/pool-hillside': { file: '476A3422.JPG', match: true },
  'resort/pool-evening': { file: '476A3643.JPG', match: true, max: FULL },
  'resort/lobby-lounge': { file: '476A3289.JPG', match: true },
  'resort/pool-bridge': { file: 'DSC_5817.jpg', match: true },
  'resort/walkway': { file: 'DSC_5888.jpg', match: true },
  'interiors/bedroom': { file: 'DSC_6065.jpg', match: true },
  // Same subject, different frame (the exact frame is not in the folder)
  'resort/lobby': { file: '476A4162.JPG', match: false, focus: [0.5, 0.5] },
  'interiors/living-kitchenette': { file: 'DSC_6051.jpg', match: false, focus: [0.5, 0.5] },
  'beach/jetty': { file: '476A3705.JPG', match: false, focus: [0.5, 0.6], max: FULL },
  'resort/pool-apartments': { file: '476A3523.JPG', match: false, focus: [0.5, 0.5] },
  'resort/pool-panorama': { file: '476A3422.JPG', match: false, focus: [0.5, 0.47], max: 4500 },
  'resort/entrance': { file: 'DSC_5805.jpg', match: false, focus: [0.5, 0.42], zoom: 1.12 },
  'interiors/twin-bedroom': { file: 'DSC_6069.jpg', match: false, focus: [0.5, 0.5] },
  'resort/garden-path': { file: 'DSC_5884.jpg', match: false, focus: [0.5, 0.5] },
  'resort/driveway': { file: 'DSC_5811.jpg', match: false, focus: [0.5, 0.52] },
  // Second pass (2026-11-02): remaining old-site photos with a suitable original of the same subject.
  'resort/sunset-tiran': { file: '476A3652.JPG', match: false, ratio: 16 / 9, focus: [0.5, 0.4], max: FULL },
  // Portrait originals stay portrait: containers crop with object-fit, and film strips show them upright.
  'resort/balcony-view': { file: '476A3445.JPG', match: false, ratio: 2 / 3, focus: [0.5, 0.5] },
  // Dining hero. 476A3497 (same terrace, no drink) has a soft, shallow-focus background, so the
  // lantern-lit Bedouin tent the hero text describes is used instead.
  'resort/bougainvillea': { file: '476A3301.JPG', match: false, focus: [0.5, 0.5] },
  'resort/gardens': { file: 'DSC_6088.jpg', match: false, focus: [0.5, 0.6] },
  'resort/pool-terrace': { file: 'DSC_5906.jpg', match: false, focus: [0.5, 0.5] },
  'resort/pool-gardens': { file: '476A3880.JPG', match: false, focus: [0.5, 0.5] },
  'beach/sunset': { file: '476A3672.JPG', match: false, focus: [0.5, 0.5] },
  'beach/bay-panorama': { file: 'DSC_1380.JPG', match: false, focus: [0.5, 0.55] },
  'beach/shoreline': { file: 'DSC_6235.jpg', match: false, focus: [0.5, 0.6] },
  'beach/boats': { file: '476A3818.JPG', match: false, focus: [0.28, 0.55], zoom: 1.5, max: FULL },
  'beach/gazebo': { file: '476A3592.JPG', match: false, focus: [0.5, 0.5] },
  'beach/arch': { file: '476A3582.JPG', match: false, ratio: 4 / 5, focus: [0.5, 0.55] },
  'dining/basata-night': { file: 'DSC_6146.jpg', match: false, ratio: 4256 / 2264, focus: [0.5, 0.5], max: FULL },
};

const grey = async (input, width) => {
  const { data, info } = await sharp(input).rotate().greyscale().resize({ width }).raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};

// Mean-normalised absolute difference of the site photo placed at (ox, oy) in the original.
function score(big, small, ox, oy, step) {
  let sb = 0, ss = 0, n = 0;
  for (let y = 0; y < small.h; y += step) for (let x = 0; x < small.w; x += step) { sb += big.data[(oy + y) * big.w + ox + x]; ss += small.data[y * small.w + x]; n++; }
  const db = sb / n - ss / n;
  let e = 0;
  for (let y = 0; y < small.h; y += step) for (let x = 0; x < small.w; x += step) e += Math.abs(big.data[(oy + y) * big.w + ox + x] - small.data[y * small.w + x] - db);
  return e / n;
}

async function locate(site, original, W, H) {
  const BW = 480;
  const big = await grey(original, BW);
  const sm = await sharp(site).metadata();
  let best = { e: Infinity };
  for (let f = 1; f >= 0.3; f -= 0.01) {
    const sw = Math.round(BW * f), sh = Math.round(sw * sm.height / sm.width);
    if (sh > big.h) continue;
    const small = await grey(site, sw);
    for (let oy = 0; oy + small.h <= big.h; oy += 2) for (let ox = 0; ox + small.w <= big.w; ox += 2) {
      const e = score(big, small, ox, oy, 3);
      if (e < best.e) best = { e, f, ox, oy, sw: small.w, sh: small.h };
    }
  }
  const k = W / BW;
  const width = Math.min(W, Math.round(best.sw * k)), height = Math.min(H, Math.round(best.sh * k));
  return { left: Math.min(W - width, Math.round(best.ox * k)), top: Math.min(H - height, Math.round(best.oy * k)), width, height, error: +best.e.toFixed(1) };
}

function focusCrop(W, H, ratio, [fx, fy], zoom = 1) {
  let width = Math.round(W / zoom), height = Math.round(width / ratio);
  if (height > H) { height = H; width = Math.round(H * ratio); }
  const left = Math.max(0, Math.min(W - width, Math.round(fx * W - width / 2)));
  const top = Math.max(0, Math.min(H - height, Math.round(fy * H - height / 2)));
  return { left, top, width, height };
}

const report = [];
for (const [key, m] of Object.entries(MAP)) {
  const site = path.join(PHOTOS, key + '.jpg');
  const backup = path.join(BACKUP, key + '.jpg');
  // Always measure against the original site photo, even on re-runs.
  const ref = fs.existsSync(backup) ? backup : site;
  const original = path.join(DRIVE, m.file);
  const om = await sharp(original).rotate().metadata();
  const [W, H] = (om.orientation ?? 1) >= 5 ? [om.height, om.width] : [om.width, om.height];
  const rm = await sharp(ref).metadata();
  const crop = m.match ? await locate(ref, original, W, H) : focusCrop(W, H, m.ratio ?? rm.width / rm.height, m.focus, m.zoom);
  const scale = Math.min(1, (m.max ?? LONG_EDGE) / Math.max(crop.width, crop.height));
  const out = { key, file: m.file, match: m.match, before: `${rm.width}×${rm.height}`, crop, after: `${Math.round(crop.width * scale)}×${Math.round(crop.height * scale)}` };
  report.push(out);
  console.log(`${key.padEnd(30)} ${m.file.padEnd(14)} ${out.before.padEnd(9)} → ${out.after.padEnd(10)} ${m.match ? `match err ${crop.error}` : 'alternative'}`);
  if (dry) continue;
  if (!fs.existsSync(backup)) { fs.mkdirSync(path.dirname(backup), { recursive: true }); fs.copyFileSync(site, backup); }
  await sharp(original).rotate().extract(crop).resize({ width: Math.round(crop.width * scale) }).jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: '4:4:4' }).withMetadata({ icc: 'srgb' }).toFile(site + '.tmp');
  fs.renameSync(site + '.tmp', site);
  const hd = path.join(PHOTOS, 'hd', key + '.jpg');
  if (fs.existsSync(hd)) fs.rmSync(hd);
}
fs.mkdirSync('photo-originals', { recursive: true });
fs.writeFileSync('photo-originals/import-report.json', JSON.stringify(report, null, 1));
