// "A day by the Red Sea" redesign: imports the camera originals used by the day chapters
// into src/assets/photos/day/. Originals come from the owner's Drive folder
// (photo-originals/drive-sharksbay, git-ignored). Each photo is only ever reduced
// (long edge ≤ `max`, default 3200 px), never upscaled, JPEG q90 4:4:4.
// Capture times are from each file's EXIF and decide which chapter a photo belongs to
// (see docs/new-website-experience-architecture.md).
//
//   node scripts/import-day-photos.mjs
import fs from 'node:fs';
import sharp from 'sharp';

const DRIVE = 'photo-originals/drive-sharksbay';
const OUT = 'src/assets/photos/day';

// crop: [left, top, width, height] as fractions of the original frame.
export const DAY = {
  // 01 Before dawn / 02 Sunrise: the sun rising over Tiran Island, 30 Sep 2019, 05:35.
  // Full frame (the opening's WebGL masks are authored for it) + a portrait crop for phones.
  'dawn-tiran': { file: '476A3652.JPG', max: 3840 },
  'dawn-tiran-tall': { file: '476A3652.JPG', crop: [0.2367, 0, 0.5333, 1], max: 3000 },
  // 03 The morning (06:00–07:50): apartments in morning light.
  'morning-bedroom': { file: '476A3960.JPG' },
  'morning-twin': { file: '476A3913.JPG' },
  'morning-living': { file: '476A4032.JPG' },
  'morning-lounge': { file: '476A4095.JPG' },
  'bedroom-sea-view': { file: '476A3543.JPG' },
  'balcony-chairs': { file: '476A3497.JPG' },
  // 04 The blue hours (12:47–14:35)
  'pools-aerial': { file: '476A3279.JPG' },
  'pool-gazebo': { file: 'DSC_5857.jpg' },
  // 05 Afternoon (15:00–15:50)
  'basata-bar': { file: '_ALX9391.JPG' },
  'basata-cafe': { file: '476A3773.JPG' },
  // 07 After dark (21:49–22:53)
  'night-pool': { file: 'DSC_6150.jpg' },
  'night-avenue': { file: 'DSC_6190.jpg' },
  'night-apartments': { file: 'DSC_6182.jpg' },
  'night-path': { file: 'DSC_6167.jpg' },
  'night-moon': { file: 'DSC_6100.jpg' },
};

fs.mkdirSync(OUT, { recursive: true });
for (const [key, e] of Object.entries(DAY)) {
  const src = `${DRIVE}/${e.file}`;
  let img = sharp(src).rotate();
  const meta = await img.metadata();
  const [W, H] = (meta.orientation ?? 1) >= 5 ? [meta.height, meta.width] : [meta.width, meta.height];
  let w = W, h = H;
  if (e.crop) {
    const [l, t, cw, ch] = e.crop;
    const r = { left: Math.round(l * W), top: Math.round(t * H), width: Math.round(cw * W), height: Math.round(ch * H) };
    img = sharp(await img.extract(r).toBuffer());
    w = r.width; h = r.height;
  }
  const max = e.max ?? 3200;
  const scale = Math.min(1, max / Math.max(w, h));
  const out = `${OUT}/${key}.jpg`;
  await img.resize({ width: Math.round(w * scale), height: Math.round(h * scale), kernel: 'lanczos3' })
    .jpeg({ quality: 90, chromaSubsampling: '4:4:4', mozjpeg: true }).toFile(out);
  const m = await sharp(out).metadata();
  console.log(key.padEnd(18), e.file.padEnd(14), `${W}×${H}`, '→', `${m.width}×${m.height}`, `${Math.round(fs.statSync(out).size / 1024)} KB`);
}
