// Inventories a folder of supplied photographs (e.g. photo-originals/drive-sharksbay):
// dimensions, format, file size, EXIF date/camera, a perceptual hash for spotting
// duplicates and different versions of the same shot, and labelled contact sheets.
//
//   node scripts/photo-inventory.mjs <folder> <out-folder>
//
// Writes <out>/inventory.json and <out>/sheet-NN.jpg (24 photos per sheet).
// Never modifies the supplied files.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const [dir, out] = process.argv.slice(2);
if (!dir || !out) { console.error('usage: node scripts/photo-inventory.mjs <folder> <out-folder>'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });

const files = fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp|tiff?|heic)$/i.test(f)).sort();

// 64-bit difference hash on a 9×8 greyscale thumbnail (orientation-corrected).
async function dhash(file) {
  const px = await sharp(file).rotate().greyscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer();
  let bits = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += px[y * 9 + x] > px[y * 9 + x + 1] ? '1' : '0';
  return bits;
}
const hamming = (a, b) => [...a].reduce((n, c, i) => n + (c !== b[i]), 0);

const items = [];
for (const name of files) {
  const file = path.join(dir, name);
  const bytes = fs.statSync(file).size;
  try {
    const m = await sharp(file).metadata();
    const rotated = (m.orientation ?? 1) >= 5;
    items.push({
      name, bytes, format: m.format,
      width: rotated ? m.height : m.width, height: rotated ? m.width : m.height,
      megapixels: +((m.width * m.height) / 1e6).toFixed(1),
      density: m.density ?? null, quality: null,
      hash: await dhash(file),
    });
  } catch (e) {
    items.push({ name, bytes, error: String(e.message ?? e) });
  }
}

// Groups of near-identical images (same shot, different crop/edit/export).
const ok = items.filter((i) => i.hash);
const groups = [];
const seen = new Set();
for (const a of ok) {
  if (seen.has(a.name)) continue;
  const g = ok.filter((b) => !seen.has(b.name) && hamming(a.hash, b.hash) <= 8);
  g.forEach((b) => seen.add(b.name));
  if (g.length > 1) groups.push(g.sort((x, y) => y.width * y.height - x.width * x.height || y.bytes - x.bytes).map((x) => x.name));
}

fs.writeFileSync(path.join(out, 'inventory.json'), JSON.stringify({ folder: dir, count: items.length, items, duplicateGroups: groups }, null, 1));

// Contact sheets: 6 × 4 tiles, each 360×240 with the filename and size underneath.
const TW = 360, TH = 240, LH = 34, COLS = 6, PER = 24;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
for (let s = 0; s * PER < ok.length; s++) {
  const batch = ok.slice(s * PER, s * PER + PER);
  const rows = Math.ceil(batch.length / COLS);
  const comps = [];
  for (const [i, it] of batch.entries()) {
    const x = (i % COLS) * TW, y = Math.floor(i / COLS) * (TH + LH);
    comps.push({ input: await sharp(path.join(dir, it.name)).rotate().resize(TW - 6, TH - 6, { fit: 'contain', background: '#111' }).toBuffer(), left: x + 3, top: y + 3 });
    const label = `<svg width="${TW}" height="${LH}"><rect width="100%" height="100%" fill="#fff"/><text x="6" y="22" font-family="Arial" font-size="17" fill="#000">${esc(it.name)} · ${it.width}×${it.height}</text></svg>`;
    comps.push({ input: Buffer.from(label), left: x, top: y + TH });
  }
  await sharp({ create: { width: COLS * TW, height: rows * (TH + LH), channels: 3, background: '#111' } })
    .composite(comps).jpeg({ quality: 82 }).toFile(path.join(out, `sheet-${String(s + 1).padStart(2, '0')}.jpg`));
}
console.log(`${items.length} files, ${items.filter((i) => i.error).length} unreadable, ${groups.length} duplicate groups, ${Math.ceil(ok.length / PER)} contact sheets → ${out}`);
