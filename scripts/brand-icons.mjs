// Generates favicons, the Apple touch icon and web-app icons from the
// official logo (src/assets/brand/sharks-bay-oasis-logo.png). The artwork is
// only ever scaled and padded onto a square — never cropped or recoloured.
//   npm run brand:icons
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const SRC = 'src/assets/brand/sharks-bay-oasis-logo.png';
const OUT = 'public';
// The logo's own original background is white (see public/brand/…-original.jpg).
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/** The logo centred on a square canvas, occupying `fill` of its width. */
async function square(size, { fill = 1, background = CLEAR } = {}) {
  const inner = Math.round(size * fill);
  const logo = await sharp(SRC).resize(inner, inner, { fit: 'contain', background: CLEAR, kernel: 'lanczos3' }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: logo, gravity: 'center' }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** ICO container holding PNG-encoded images (supported by every current browser). */
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(images.length, 4);
  const dir = Buffer.alloc(16 * images.length);
  let offset = 6 + dir.length;
  images.forEach(({ size, data }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o); dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt16LE(1, o + 4); dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(data.length, o + 8); dir.writeUInt32LE(offset, o + 12);
    offset += data.length;
  });
  return Buffer.concat([header, dir, ...images.map((im) => im.data)]);
}

const write = (name, buf) => { writeFileSync(`${OUT}/${name}`, buf); console.log(`${name}  ${(buf.length / 1024).toFixed(1)} KB`); };

const icoSizes = [16, 32, 48];
write('favicon.ico', ico(await Promise.all(icoSizes.map(async (size) => ({ size, data: await square(size) })))));
write('favicon-16.png', await square(16));
write('favicon-32.png', await square(32));
// iOS draws its own rounded mask and fills transparency with black, so the touch icon is opaque.
write('apple-touch-icon.png', await sharp(await square(180, { fill: 0.84, background: WHITE })).flatten({ background: '#ffffff' }).png().toBuffer());
write('icon-192.png', await square(192, { fill: 0.92 }));
write('icon-512.png', await square(512, { fill: 0.92 }));
// Maskable: Android may crop to a circle — keep the artwork inside the 80% safe zone.
write('icon-maskable-512.png', await square(512, { fill: 0.72, background: WHITE }));
