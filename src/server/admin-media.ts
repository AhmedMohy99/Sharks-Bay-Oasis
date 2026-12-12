// Admin → Media library. Files go to the MEDIA KV namespace in two steps: the browser
// declares the upload (POST), sends the original and its resized WebP copies (PUT), then
// commits; only committed ("ready") files can be used on the website.
import { HttpError, readJson, cleanText } from './http';
import { audit, need } from './auth';
import { on, ok } from './router';
import { mediaIn, type Doc } from './cms-model';

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'];
export const VIDEO_TYPES = ['video/mp4', 'video/webm'];
export const MAX_BYTES = 25 * 1024 * 1024; // the KV value limit
export const WIDTHS = [480, 960, 1600, 2400];
const VARIANT = /^(orig|w(480|960|1600|2400))$/;

const kv = (env: { MEDIA?: KVNamespace }) => { if (!env.MEDIA) throw new HttpError(503, 'media_not_configured'); return env.MEDIA; };
const newId = () => [...crypto.getRandomValues(new Uint8Array(10))].map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 16);
const folderOf = (v: unknown) => cleanText(v, 40) ?? 'General';

interface Row { id: string; filename: string; folder: string; kind: string; mime: string; bytes: number; width: number | null; height: number | null; renditions: string; alt_en: string | null; alt_ar: string | null; version: number; status: string; created_at: number; updated_at: number; created_by: string | null }

/** Where each media id is used: scope -> published / draft. */
async function usage(db: D1Database): Promise<Map<string, { scope: string; published: boolean; draft: boolean }[]>> {
  const rows = await db.prepare('SELECT scope, draft, published FROM cms_docs').all<{ scope: string; draft: string; published: string | null }>();
  const out = new Map<string, { scope: string; published: boolean; draft: boolean }[]>();
  const parse = (s: string | null) => { try { return s ? (JSON.parse(s) as Doc) : null; } catch { return null; } };
  for (const r of rows.results) {
    const pub = new Set(mediaIn(parse(r.published))), dr = new Set(mediaIn(parse(r.draft)));
    for (const id of new Set([...pub, ...dr])) {
      const list = out.get(id) ?? [];
      list.push({ scope: r.scope, published: pub.has(id), draft: dr.has(id) });
      out.set(id, list);
    }
  }
  return out;
}

const view = (r: Row, used: { scope: string; published: boolean; draft: boolean }[] = []) => ({
  ...r, renditions: JSON.parse(r.renditions || '[]'), used,
  url: `/media/${r.id}/${r.version}/orig`,
  thumb: r.kind === 'image' ? `/media/${r.id}/${r.version}/${JSON.parse(r.renditions || '[]').length ? 'w480' : 'orig'}` : null,
});

on('GET', '/media', async (ctx, _r, url, _p, db) => {
  if (!ctx.perms.has('media.edit') && !ctx.perms.has('content.edit')) throw new HttpError(403, 'forbidden');
  const w: string[] = ["status = 'ready'"], b: unknown[] = [];
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 60);
  if (q) { w.push('(filename LIKE ? OR alt_en LIKE ? OR alt_ar LIKE ?)'); const like = `%${q.replace(/[%_]/g, '')}%`; b.push(like, like, like); }
  const folder = url.searchParams.get('folder');
  if (folder) { w.push('folder = ?'); b.push(folder); }
  const kind = url.searchParams.get('kind');
  if (kind === 'image' || kind === 'video') { w.push('kind = ?'); b.push(kind); }
  const [rows, folders] = await db.batch([
    db.prepare(`SELECT * FROM media WHERE ${w.join(' AND ')} ORDER BY created_at DESC LIMIT 500`).bind(...b),
    db.prepare("SELECT folder, COUNT(*) AS n FROM media WHERE status = 'ready' GROUP BY folder ORDER BY folder"),
  ]);
  const used = await usage(db);
  return ok({ items: (rows.results as unknown as Row[]).map((r) => view(r, used.get(r.id))), folders: folders.results, maxBytes: MAX_BYTES, widths: WIDTHS });
});

on('GET', '/media/:key', async (ctx, _r, _u, [id], db) => {
  if (!ctx.perms.has('media.edit') && !ctx.perms.has('content.edit')) throw new HttpError(403, 'forbidden');
  const r = await db.prepare('SELECT * FROM media WHERE id = ?').bind(id).first<Row>();
  if (!r) throw new HttpError(404, 'not_found');
  return ok({ item: view(r, (await usage(db)).get(id)) });
});

function checkMeta(b: Record<string, unknown>) {
  const mime = String(b.mime ?? '');
  const kind = IMAGE_TYPES.includes(mime) ? 'image' : VIDEO_TYPES.includes(mime) ? 'video' : null;
  if (!kind) throw new HttpError(415, 'unsupported_type');
  const bytes = Number(b.bytes);
  if (!Number.isInteger(bytes) || bytes < 1 || bytes > MAX_BYTES) throw new HttpError(413, 'too_large');
  const dim = (v: unknown) => (v === null || v === undefined ? null : Number.isInteger(v) && (v as number) > 0 && (v as number) < 20000 ? (v as number) : (() => { throw new HttpError(422, 'invalid', { field: 'size' }); })());
  return { mime, kind, bytes, width: dim(b.width), height: dim(b.height) };
}

// 1. Declare a new file (or a replacement for an existing one).
on('POST', '/media', async (ctx, req, _u, _p, db, env) => {
  need(ctx, 'media.edit'); kv(env);
  const b = await readJson(req);
  const m = checkMeta(b);
  const filename = cleanText(b.filename, 120);
  if (!filename) throw new HttpError(422, 'invalid', { field: 'filename' });
  const id = newId(), now = Date.now();
  await db.prepare('INSERT INTO media (id, filename, folder, kind, mime, bytes, width, height, alt_en, alt_ar, version, status, created_at, updated_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)')
    .bind(id, filename, folderOf(b.folder), m.kind, m.mime, m.bytes, m.width, m.height, cleanText(b.alt_en, 200) ?? null, cleanText(b.alt_ar, 200) ?? null, 'uploading', now, now, ctx.user.name).run();
  return ok({ id, version: 1 });
});
on('POST', '/media/:key/replace', async (ctx, _req, _u, [id], db, env) => {
  need(ctx, 'media.edit'); kv(env);
  const r = await db.prepare("SELECT version FROM media WHERE id = ? AND status = 'ready'").bind(id).first<{ version: number }>();
  if (!r) throw new HttpError(404, 'not_found');
  return ok({ id, version: r.version + 1 });
});

// 2. Upload bytes: ?v=<version>&variant=orig|w480|w960|w1600|w2400 (resized copies are WebP).
on('PUT', '/media/:key/file', async (ctx, req, url, [id], db, env) => {
  need(ctx, 'media.edit');
  const store = kv(env);
  const variant = url.searchParams.get('variant') ?? '';
  const version = Number(url.searchParams.get('v'));
  if (!VARIANT.test(variant) || !Number.isInteger(version) || version < 1) throw new HttpError(422, 'invalid');
  const row = await db.prepare('SELECT kind, mime, version, status FROM media WHERE id = ?').bind(id).first<{ kind: string; mime: string; version: number; status: string }>();
  if (!row) throw new HttpError(404, 'not_found');
  const expected = row.status === 'ready' ? row.version + 1 : row.version;
  if (version !== expected) throw new HttpError(409, 'stale');
  const type = (req.headers.get('content-type') ?? '').split(';')[0].trim();
  if (variant === 'orig' ? !(IMAGE_TYPES.includes(type) || VIDEO_TYPES.includes(type)) : type !== 'image/webp') throw new HttpError(415, 'unsupported_type');
  if (variant !== 'orig' && row.kind !== 'image') throw new HttpError(422, 'invalid');
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > MAX_BYTES) throw new HttpError(413, 'too_large');
  const buf = await req.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > MAX_BYTES) throw new HttpError(413, 'too_large');
  if (!sniff(new Uint8Array(buf.slice(0, 16)), type)) throw new HttpError(415, 'content_mismatch');
  await store.put(`m/${id}/${version}/${variant}`, buf, { metadata: { type, size: buf.byteLength } });
  return ok({ bytes: buf.byteLength });
});

// 3. Commit: the file becomes usable (and, for a replacement, replaces the old one everywhere).
on('POST', '/media/:key/commit', async (ctx, req, _u, [id], db, env) => {
  need(ctx, 'media.edit');
  const store = kv(env);
  const b = await readJson(req, 8192);
  const row = await db.prepare('SELECT * FROM media WHERE id = ?').bind(id).first<Row>();
  if (!row) throw new HttpError(404, 'not_found');
  const version = row.status === 'ready' ? row.version + 1 : row.version;
  if (Number(b.version) !== version) throw new HttpError(409, 'stale');
  const m = checkMeta(b);
  if (row.status === 'ready' && m.kind !== row.kind) throw new HttpError(422, 'kind_mismatch');
  const orig = await store.get(`m/${id}/${version}/orig`, 'stream');
  if (!orig) throw new HttpError(422, 'missing_file');
  await orig.cancel();
  const renditions: { w: number; bytes: number }[] = [];
  for (const w of WIDTHS) {
    const meta = await store.getWithMetadata<{ size: number }>(`m/${id}/${version}/w${w}`, 'stream');
    if (meta.value) { await meta.value.cancel(); renditions.push({ w, bytes: meta.metadata?.size ?? 0 }); }
  }
  await db.prepare("UPDATE media SET mime = ?, bytes = ?, width = ?, height = ?, renditions = ?, version = ?, status = 'ready', updated_at = ?, filename = COALESCE(?, filename) WHERE id = ?")
    .bind(m.mime, m.bytes, m.width, m.height, JSON.stringify(renditions), version, Date.now(), cleanText(b.filename, 120) ?? null, id).run();
  if (row.status === 'ready') { // remove the previous version's files
    await Promise.all(['orig', ...WIDTHS.map((w) => 'w' + w)].map((v) => store.delete(`m/${id}/${row.version}/${v}`)));
  }
  await audit(db, ctx.user, row.status === 'ready' ? 'media.replace' : 'media.upload', { type: 'media', id }, { filename: row.filename, bytes: m.bytes, width: m.width, height: m.height }, ctx.ipHash);
  return ok({ id, version });
});

on('PATCH', '/media/:key', async (ctx, req, _u, [id], db) => {
  need(ctx, 'media.edit');
  const b = await readJson(req);
  const sets: string[] = [], vals: unknown[] = [];
  if ('filename' in b) { const f = cleanText(b.filename, 120); if (!f) throw new HttpError(422, 'invalid', { field: 'filename' }); sets.push('filename = ?'); vals.push(f); }
  if ('folder' in b) { sets.push('folder = ?'); vals.push(folderOf(b.folder)); }
  if ('alt_en' in b) { sets.push('alt_en = ?'); vals.push(cleanText(b.alt_en, 200) ?? null); }
  if ('alt_ar' in b) { sets.push('alt_ar = ?'); vals.push(cleanText(b.alt_ar, 200) ?? null); }
  if (!sets.length) return ok();
  const r = await db.prepare(`UPDATE media SET ${sets.join(', ')}, updated_at = ? WHERE id = ? AND status = 'ready'`).bind(...vals, Date.now(), id).run();
  if (!r.meta.changes) throw new HttpError(404, 'not_found');
  await audit(db, ctx.user, 'media.update', { type: 'media', id }, { fields: Object.keys(b) }, ctx.ipHash);
  return ok();
});

// Deleting is refused while any page (published or draft) still uses the file.
on('DELETE', '/media/:key', async (ctx, _req, _u, [id], db, env) => {
  need(ctx, 'media.edit');
  const store = kv(env);
  const row = await db.prepare('SELECT * FROM media WHERE id = ?').bind(id).first<Row>();
  if (!row) throw new HttpError(404, 'not_found');
  const used = (await usage(db)).get(id) ?? [];
  if (used.length) throw new HttpError(409, 'media_in_use', { used });
  await db.prepare('DELETE FROM media WHERE id = ?').bind(id).run();
  await Promise.all(['orig', ...WIDTHS.map((w) => 'w' + w)].flatMap((v) => [row.version, row.version + 1].map((ver) => store.delete(`m/${id}/${ver}/${v}`))));
  await audit(db, ctx.user, 'media.delete', { type: 'media', id }, { filename: row.filename }, ctx.ipHash);
  return ok();
});

/** The first bytes must match the declared type (no HTML/SVG uploaded as an "image"). */
function sniff(b: Uint8Array, type: string): boolean {
  const s = (o: number, sig: number[]) => sig.every((x, i) => b[o + i] === x);
  switch (type) {
    case 'image/jpeg': return s(0, [0xff, 0xd8, 0xff]);
    case 'image/png': return s(0, [0x89, 0x50, 0x4e, 0x47]);
    case 'image/gif': return s(0, [0x47, 0x49, 0x46, 0x38]);
    case 'image/webp': return s(0, [0x52, 0x49, 0x46, 0x46]) && s(8, [0x57, 0x45, 0x42, 0x50]);
    case 'image/avif': return s(4, [0x66, 0x74, 0x79, 0x70]);
    case 'video/mp4': return s(4, [0x66, 0x74, 0x79, 0x70]);
    case 'video/webm': return s(0, [0x1a, 0x45, 0xdf, 0xa3]);
    default: return false;
  }
}

// ---- public file serving (functions/media/[[path]].ts) ----------------------------------------

export async function serveMedia(request: Request, env: { MEDIA?: KVNamespace }): Promise<Response> {
  const m = new URL(request.url).pathname.match(/^\/media\/([a-z0-9]{10,32})\/(\d{1,6})\/(orig|w\d{3,4})$/);
  if (!m || !env.MEDIA || !VARIANT.test(m[3]) || (request.method !== 'GET' && request.method !== 'HEAD')) return new Response('Not found', { status: 404 });
  const { value, metadata } = await env.MEDIA.getWithMetadata<{ type: string; size: number }>(`m/${m[1]}/${m[2]}/${m[3]}`, 'arrayBuffer');
  if (!value || !metadata) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const headers = new Headers({
    'content-type': metadata.type, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff',
    'accept-ranges': 'bytes', 'content-security-policy': "default-src 'none'; sandbox", 'cross-origin-resource-policy': 'same-origin',
  });
  // Byte ranges, which Safari needs to play videos.
  const range = request.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    const size = value.byteLength;
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start); end = Math.min(size - 1, end);
    if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    headers.set('content-range', `bytes ${start}-${end}/${size}`);
    headers.set('content-length', String(end - start + 1));
    return new Response(request.method === 'HEAD' ? null : value.slice(start, end + 1), { status: 206, headers });
  }
  headers.set('content-length', String(value.byteLength));
  return new Response(request.method === 'HEAD' ? null : value, { headers });
}
