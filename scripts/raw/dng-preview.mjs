// Parse TIFF IFDs (incl. SubIFDs) of a DNG and list image strips; extract JPEG previews.
import { readFileSync, writeFileSync } from 'node:fs';
const [file, outPrefix] = process.argv.slice(2);
const b = readFileSync(file);
const le = b.toString('latin1', 0, 2) === 'II';
const u16 = (o) => le ? b.readUInt16LE(o) : b.readUInt16BE(o);
const u32 = (o) => le ? b.readUInt32LE(o) : b.readUInt32BE(o);
const seen = new Set(); const imgs = [];
function val(o, type, count) { const sz = { 3: 2, 4: 4, 13: 4 }[type] || 1; const at = sz * count > 4 ? u32(o + 8) : o + 8; const r = []; for (let i = 0; i < count; i++) r.push(type === 3 ? u16(at + i * 2) : u32(at + i * 4)); return r; }
function ifd(off, name) {
  if (!off || seen.has(off)) return; seen.add(off);
  const n = u16(off); const t = {};
  for (let i = 0; i < n; i++) { const e = off + 2 + i * 12; const tag = u16(e), type = u16(e + 2), cnt = u32(e + 4); if ([254, 256, 257, 259, 262, 273, 279, 513, 514, 330, 277, 258].includes(tag)) t[tag] = val(e, type, cnt); }
  imgs.push({ name, sub: t[254]?.[0], w: t[256]?.[0], h: t[257]?.[0], comp: t[259]?.[0], photo: t[262]?.[0], off: t[273] ?? t[513], len: t[279] ?? t[514] });
  (t[330] || []).forEach((s, i) => ifd(s, name + '.sub' + i));
  ifd(u32(off + 2 + n * 12), name + '+');
}
ifd(u32(4), 'ifd0');
let k = 0;
for (const im of imgs) {
  console.log(JSON.stringify({ ...im, off: im.off?.length > 1 ? `${im.off.length} strips` : im.off?.[0], len: im.len?.reduce?.((a, c) => a + c, 0) }));
  if ((im.comp === 7 || im.comp === 6) && im.photo !== 32803 && im.photo !== 34892 && im.off?.length === 1) {
    const buf = b.subarray(im.off[0], im.off[0] + im.len[0]);
    if (buf[0] === 0xff && buf[1] === 0xd8) { const p = `${outPrefix}-${k++}-${im.w}x${im.h}.jpg`; writeFileSync(p, buf); console.log('  wrote', p); }
  }
}
