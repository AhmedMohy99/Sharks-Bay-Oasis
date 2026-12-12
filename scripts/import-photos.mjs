// Copies the old-site originals listed in src/content/photos.ts into
// src/assets/photos/<key>.jpg (normalised to JPEG, EXIF stripped, never upscaled).
// Usage: node scripts/import-photos.mjs   (expects raw/old-site/images from dl.sh)
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { photoMeta } from '../src/content/photos.ts';

let missing = 0;
for (const [key, meta] of Object.entries(photoMeta)) {
  if (meta.source.startsWith('owner:')) continue; // supplied directly by the owner, already in src/assets/photos
  const src = path.join('raw/old-site/images', meta.source);
  const dest = path.join('src/assets/photos', key + '.jpg');
  if (!fs.existsSync(src)) { console.warn('MISSING', key, meta.source); missing++; continue; }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  await sharp(src).rotate().jpeg({ quality: 90, mozjpeg: true }).toFile(dest);
}
console.log(`Imported ${Object.keys(photoMeta).length - missing} photos, ${missing} missing.`);
