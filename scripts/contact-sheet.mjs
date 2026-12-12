// Dev helper: renders a labelled contact sheet of every downloaded old-site image.
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
const root = process.argv[2] || 'raw/old-site/images';
const out = process.argv[3] || 'raw/old-site/contact-sheet.jpg';
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(root).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort();
const W = 300, H = 200, cols = 6, LH = 34;
const tiles = [];
const report = [];
for (const [i, f] of files.entries()) {
  try {
    const m = await sharp(f).metadata();
    const img = await sharp(f).resize(W, H, { fit: 'cover' }).toBuffer();
    const label = `${i}: ${path.basename(f)} ${m.width}x${m.height}`;
    const svg = Buffer.from(`<svg width="${W}" height="${LH}"><rect width="100%" height="100%" fill="#000"/><text x="4" y="22" font-size="15" fill="#fff" font-family="Arial">${label}</text></svg>`);
    tiles.push({ input: img, left: (i % cols) * W, top: Math.floor(i / cols) * (H + LH) });
    tiles.push({ input: svg, left: (i % cols) * W, top: Math.floor(i / cols) * (H + LH) + H });
    report.push(`${i}\t${f.replace(root, '')}\t${m.width}x${m.height}\t${Math.round(fs.statSync(f).size / 1024)}KB`);
  } catch (e) { report.push(`${i}\t${f}\tERROR ${e.message}`); }
}
const rows = Math.ceil(files.length / cols);
await sharp({ create: { width: cols * W, height: rows * (H + LH), channels: 3, background: '#222' } }).composite(tiles).jpeg({ quality: 70 }).toFile(out);
console.log(report.join('\n'));
