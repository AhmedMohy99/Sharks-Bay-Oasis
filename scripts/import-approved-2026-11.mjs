// Export the client's approved photos (8 Nov 2026) into the site's photo folder.
import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path';
// Sources: the client's files as received (A) and the raws developed from them (DEV); see docs/client-feedback-2026-11.md.
const A = 'D:/SharksBay/incoming/2026-11-08-approved/', DEV = 'D:/SharksBay/incoming/developed/';
const jobs = [
  ['beach/bay-aerial', DEV + 'DJI_0266-developed.jpg', 3840],
  ['beach/sign-beach', A + 'DJI_20261103071853_0878_D.JPG.jpeg', 3840],
  ['resort/garden-steps', A + 'DJI_20261018161028_0224_D.JPG.jpeg', 3200],
  ['day/pools-aerial', DEV + 'DJI_0258-developed.jpg', 3200],
];
for (const [key, src, max] of jobs) {
  const dst = path.join('src/assets/photos', key + '.jpg');
  if (fs.existsSync(dst)) { const bk = path.join('photo-originals/previous-site', key + '.before-2026-11-08.jpg'); fs.mkdirSync(path.dirname(bk), { recursive: true }); fs.copyFileSync(dst, bk); console.log('backup', bk); }
  const m = await sharp(src).rotate().metadata();
  const info = await sharp(src).rotate().resize({ width: m.width >= m.height ? Math.min(max, m.width) : undefined, height: m.height > m.width ? Math.min(max, m.height) : undefined })
    .jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: '4:4:4' }).withMetadata({ icc: 'srgb' }).toFile(dst + '.tmp');
  fs.renameSync(dst + '.tmp', dst);
  console.log(key.padEnd(22), `${m.width}x${m.height} -> ${info.width}x${info.height}`, Math.round(info.size / 1024) + ' KB');
}
fs.mkdirSync('photo-originals/approved-2026-11-08', { recursive: true });
for (const f of ['DJI_0258.DNG', 'DJI_0266.DNG', 'DJI_20261103071853_0878_D.JPG.jpeg', 'DJI_20261018161028_0224_D.JPG.jpeg']) fs.copyFileSync(A + f, 'photo-originals/approved-2026-11-08/' + f);
for (const f of ['DJI_0258-developed.jpg', 'DJI_0266-developed.jpg']) fs.copyFileSync(DEV + f, 'photo-originals/approved-2026-11-08/' + f);
console.log('originals kept in photo-originals/approved-2026-11-08');
