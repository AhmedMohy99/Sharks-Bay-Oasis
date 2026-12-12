// Builds high-resolution masters for every photo smaller than 1600px wide.
// The old site only has 900×600 and 1400×500 originals, heavily JPEG-compressed;
// browsers stretch them with a soft bilinear filter, which shows the 8×8 JPEG
// blocks as pixelation on large and high-density screens. Here a very light
// pre-blur hides the block edges, a Lanczos upscale holds detail, and an
// unsharp mask restores crispness. Content is untouched: no generative fill,
// only resampling and sharpening. getPhoto() prefers these masters.
// Output: src/assets/photos/hd/<key>.jpg (addressable as "hd/<key>").
//
//   node scripts/enhance-photos.mjs          (only missing masters)
//   node scripts/enhance-photos.mjs --force  (rebuild all)
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = 'src/assets/photos';
const force = process.argv.includes('--force');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const sources = walk(ROOT).filter((f) => /\.(jpe?g|png|webp)$/i.test(f) && !path.relative(ROOT, f).startsWith('hd'));

let made = 0;
for (const src of sources) {
  const key = path.relative(ROOT, src).replace(/\\/g, '/').replace(/\.(jpe?g|png|webp)$/i, '');
  const out = path.join(ROOT, 'hd', key + '.jpg');
  const { width, height } = await sharp(src).metadata();
  if (width >= 1600) continue;
  if (!force && fs.existsSync(out)) continue;
  // ~1800–2100px on the long edge: enough for full-bleed on a 1× laptop and half-width on 2× screens.
  const scale = width >= 1440 ? 1.3 : width >= 1280 ? 1.5 : 2;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp(src)
    .blur(0.45)
    .resize(Math.round(width * scale), Math.round(height * scale), { kernel: 'lanczos3' })
    .sharpen({ sigma: 1.2, m1: 0.4, m2: 2.4, x1: 3 })
    .jpeg({ quality: 90, mozjpeg: true })
    .toFile(out);
  made++;
  console.log(`${key}: ${width}×${height} → ${Math.round(width * scale)}×${Math.round(height * scale)}`);
}
console.log(`${made} masters written.`);
