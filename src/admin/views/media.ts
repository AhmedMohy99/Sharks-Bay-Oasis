// Media library: upload (with resized WebP copies made in the browser), folders, search,
// replace, safe delete (refused while a file is used on the website) and a picker for the
// content editor. Originals are always kept.
import { api, ApiError, state, el, clear, icon, loading, errorState, emptyState, field, dialog, confirmDialog, toast, fail, errText, fmtDateTime } from '../core';

export interface MediaItem {
  id: string; filename: string; folder: string; kind: 'image' | 'video'; mime: string; bytes: number; width: number | null; height: number | null;
  renditions: { w: number; bytes: number }[]; alt_en: string | null; alt_ar: string | null; version: number; status: string;
  created_at: number; updated_at: number; created_by: string | null; url: string; thumb: string | null;
  used: { scope: string; published: boolean; draft: boolean }[];
}
interface MediaList { items: MediaItem[]; folders: { folder: string; n: number }[]; maxBytes: number; widths: number[] }
export interface Builtin { name: string; src: string; srcset: string; width: number | null; height: number | null; pages: string[] }

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'];
const VIDEO_TYPES = ['video/mp4', 'video/webm'];
const WIDTHS = [480, 960, 1600, 2400];
const MAX = 25 * 1024 * 1024;
export const HERO_MIN = 1600, CARD_MIN = 960;

export const fmtBytes = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export const scopeName = (s: string) => (s === 'site' ? 'Site settings' : s === '*en' ? 'Header & footer (English)' : s === '*ar' ? 'Header & footer (Arabic)' : s);

export function sizeWarning(m: { kind: string; width: number | null }) {
  if (m.kind !== 'image' || !m.width) return null;
  if (m.width < CARD_MIN) return `Small (${m.width}px wide): only suitable for thumbnails and small cards.`;
  if (m.width < HERO_MIN) return `${m.width}px wide: fine for cards, too small for a full-width hero (needs ${HERO_MIN}px or more).`;
  return null;
}

// ---- upload pipeline -------------------------------------------------------------------------

async function putFile(id: string, v: number, variant: string, body: Blob, type: string) {
  let res: Response;
  try {
    res = await fetch(`/api/admin/media/${id}/file?v=${v}&variant=${variant}`, {
      method: 'PUT', body, credentials: 'same-origin', headers: { 'content-type': type, 'x-csrf': state.me!.csrf },
    });
  } catch { throw new ApiError(0, 'network'); }
  if (!res.ok) {
    let code = 'error';
    try { code = String((await res.json()).error ?? code); } catch { /* empty */ }
    throw new ApiError(res.status, code);
  }
}

async function measure(file: File): Promise<{ width: number; height: number; bitmap?: ImageBitmap } | null> {
  if (file.type.startsWith('image/')) {
    try { const bitmap = await createImageBitmap(file); return { width: bitmap.width, height: bitmap.height, bitmap }; } catch { return null; }
  }
  return new Promise((resolve) => {
    const v = document.createElement('video');
    const url = URL.createObjectURL(file);
    v.preload = 'metadata'; v.muted = true;
    v.onloadedmetadata = () => { resolve({ width: v.videoWidth, height: v.videoHeight }); URL.revokeObjectURL(url); };
    v.onerror = () => { resolve(null); URL.revokeObjectURL(url); };
    v.src = url;
  });
}

/** Resized WebP copies narrower than the original (none for GIF, which may be animated). */
async function renditions(bitmap: ImageBitmap, type: string): Promise<{ w: number; blob: Blob }[]> {
  if (type === 'image/gif') return [];
  const out: { w: number; blob: Blob }[] = [];
  for (const w of WIDTHS) {
    if (w >= bitmap.width) break;
    const c = document.createElement('canvas');
    c.width = w; c.height = Math.round((bitmap.height * w) / bitmap.width);
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.82));
    if (!blob || blob.type !== 'image/webp') break; // this browser cannot encode WebP: originals only
    out.push({ w, blob });
  }
  return out;
}

export function checkFile(file: File): string | null {
  if (![...IMAGE_TYPES, ...VIDEO_TYPES].includes(file.type)) return `${file.name}: unsupported type (use JPEG, PNG, WebP, AVIF, GIF, MP4 or WebM).`;
  if (file.size > MAX) return `${file.name}: ${fmtBytes(file.size)} is over the 25 MB limit${file.type.startsWith('video/') ? ' (larger videos need Cloudflare R2 storage, which is not enabled)' : ''}.`;
  return null;
}

export async function uploadFile(file: File, opts: { folder?: string; replaceId?: string; onStep?: (t: string) => void } = {}): Promise<{ id: string; version: number; width: number | null }> {
  const problem = checkFile(file);
  if (problem) throw new Error(problem);
  const step = opts.onStep ?? (() => {});
  step('Reading the file…');
  const m = await measure(file);
  if (file.type.startsWith('image/') && !m) throw new Error(`${file.name}: the image could not be read.`);
  const meta = { mime: file.type, bytes: file.size, width: m?.width ?? null, height: m?.height ?? null };
  const { id, version } = opts.replaceId
    ? await api<{ id: string; version: number }>('POST', `/media/${opts.replaceId}/replace`, {})
    : await api<{ id: string; version: number }>('POST', '/media', { ...meta, filename: file.name.slice(0, 120), folder: opts.folder || 'General' });
  step('Uploading the original…');
  await putFile(id, version, 'orig', file, file.type);
  if (m?.bitmap) {
    step('Making resized copies…');
    for (const r of await renditions(m.bitmap, file.type)) { step(`Uploading ${r.w}px copy…`); await putFile(id, version, 'w' + r.w, r.blob, 'image/webp'); }
    m.bitmap.close();
  }
  step('Finishing…');
  await api('POST', `/media/${id}/commit`, { ...meta, version, filename: opts.replaceId ? file.name.slice(0, 120) : undefined });
  return { id, version, width: meta.width };
}

// ---- library view ----------------------------------------------------------------------------

function preview(m: MediaItem, big = false) {
  if (m.kind === 'video') return el('video', { src: m.url, muted: true, playsinline: true, preload: 'metadata', controls: big, class: 'm-prev' });
  return el('img', { src: big ? m.url : m.thumb ?? m.url, alt: m.alt_en ?? '', loading: 'lazy', decoding: 'async', class: 'm-prev' });
}

export async function mediaView(host: HTMLElement, q: URLSearchParams) {
  const search = el('input', { type: 'search', placeholder: 'Search file names and descriptions', value: q.get('q') ?? '' });
  const kind = el('select', {}, el('option', { value: '' }, 'Images and videos'), el('option', { value: 'image', selected: q.get('kind') === 'image' }, 'Images'), el('option', { value: 'video', selected: q.get('kind') === 'video' }, 'Videos'));
  const folderSel = el('select', {}, el('option', { value: '' }, 'All folders'));
  const fileInput = el('input', { type: 'file', multiple: true, accept: [...IMAGE_TYPES, ...VIDEO_TYPES].join(','), hidden: true });
  const queue = el('ul', { class: 'upload-queue', 'aria-live': 'polite' });
  const grid = el('div', { class: 'm-grid' });
  const folders = el('div', { class: 'chips' });
  const nav = (changes: Record<string, string>) => {
    const p = new URLSearchParams(q);
    for (const [k, v] of Object.entries(changes)) { if (v) p.set(k, v); else p.delete(k); }
    location.hash = '#/media' + (p.toString() ? '?' + p : '');
  };
  search.addEventListener('change', () => nav({ q: search.value.trim() }));
  kind.addEventListener('change', () => nav({ kind: kind.value }));
  folderSel.addEventListener('change', () => nav({ folder: folderSel.value }));

  host.append(
    el('div', { class: 'page-head' }, el('div', {}, el('h1', {}, 'Media library'),
      el('p', { class: 'muted' }, 'Photos and videos for the website. Originals are kept; images get resized WebP copies (480–2400 px) so pages load fast on phones. Maximum 25 MB per file.')),
    el('div', { class: 'head-actions' }, el('button', { class: 'btn primary', type: 'button', onclick: () => fileInput.click() }, icon('upload', 16), 'Upload files'), fileInput)),
    el('div', { class: 'card filters' }, el('label', { class: 'search' }, icon('search'), search), kind, folderSel),
    folders, queue, grid);
  const drop = el('div', { class: 'dropzone' }, 'Drop files here to upload');
  grid.before(drop);
  for (const ev of ['dragover', 'dragenter']) host.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('on'); });
  for (const ev of ['dragleave', 'drop']) host.addEventListener(ev, () => drop.classList.remove('on'));
  host.addEventListener('drop', (e) => { e.preventDefault(); const files = (e as DragEvent).dataTransfer?.files; if (files?.length) startUploads([...files]); });
  fileInput.addEventListener('change', () => { if (fileInput.files?.length) startUploads([...fileInput.files]); fileInput.value = ''; });

  async function startUploads(files: File[]) {
    const folder = await askFolder();
    if (folder === null) return;
    for (const f of files) {
      const status = el('span', { class: 'muted' }, 'Waiting…');
      const li = el('li', {}, el('strong', {}, f.name), ' ', el('span', { class: 'muted small' }, fmtBytes(f.size)), ' — ', status);
      queue.appendChild(li);
      try {
        const r = await uploadFile(f, { folder, onStep: (t) => { status.textContent = t; } });
        status.textContent = 'Uploaded.';
        li.classList.add('ok');
        const w = r.width ? sizeWarning({ kind: 'image', width: r.width }) : null;
        if (w) li.appendChild(el('p', { class: 'warn small' }, w));
      } catch (e) {
        status.textContent = e instanceof ApiError ? errText(e) : e instanceof Error ? e.message : 'Upload failed.';
        li.classList.add('err');
      }
    }
    await load();
  }

  async function askFolder(): Promise<string | null> {
    const current = q.get('folder') ?? 'General';
    const input = el('input', { type: 'text', name: 'folder', value: current, maxlength: 40, list: 'm-folders', required: true });
    const list = el('datalist', { id: 'm-folders' });
    let chosen: string | null = null;
    const okd = await dialog({ title: 'Upload to folder', confirm: 'Upload',
      body: [field('Folder', input, 'Pick an existing folder or type a new name, e.g. “Apartments” or “Beach”.'), list],
      onSubmit: () => { chosen = input.value.trim() || 'General'; } });
    setTimeout(() => { for (const f of lastFolders) list.appendChild(el('option', { value: f.folder })); });
    return okd ? chosen : null;
  }

  let lastFolders: { folder: string; n: number }[] = [];
  async function load() {
    loading(grid);
    let d: MediaList;
    const p = new URLSearchParams();
    for (const k of ['q', 'kind', 'folder']) if (q.get(k)) p.set(k, q.get(k)!);
    try { d = await api<MediaList>('GET', '/media?' + p); } catch (e) { return errorState(grid, e, load); }
    lastFolders = d.folders;
    clear(folderSel).append(el('option', { value: '' }, 'All folders'), ...d.folders.map((f) => el('option', { value: f.folder, selected: q.get('folder') === f.folder }, `${f.folder} (${f.n})`)));
    clear(folders).append(...d.folders.map((f) => el('a', { class: `chip ${q.get('folder') === f.folder ? 'on' : ''}`, href: `#/media?folder=${encodeURIComponent(f.folder)}` }, icon('folder', 14), `${f.folder} · ${f.n}`)));
    clear(grid);
    const items = d.items.filter((m) => m.status === 'ready');
    if (!items.length) {
      grid.appendChild(emptyState(q.toString() ? 'No files match' : 'The media library is empty', 'Upload photos or videos with the button above or by dropping files here. The website’s built-in photos can be swapped from Website content.'));
      return;
    }
    for (const m of items) {
      const warn = sizeWarning(m);
      grid.appendChild(el('button', { class: 'm-card', type: 'button', onclick: () => detail(m) },
        el('span', { class: 'm-thumb' }, preview(m), m.kind === 'video' ? el('span', { class: 'm-badge' }, 'Video') : null),
        el('span', { class: 'm-name' }, m.filename),
        el('span', { class: 'm-meta' }, `${m.width && m.height ? `${m.width}×${m.height} · ` : ''}${fmtBytes(m.bytes)}`),
        el('span', { class: 'm-tags' }, m.used.length ? el('span', { class: 'pill st-confirmed' }, `Used on ${m.used.length}`) : el('span', { class: 'pill' }, 'Not used'),
          warn ? el('span', { class: 'pill st-pending', title: warn }, 'Small') : null)));
    }
  }

  async function detail(m: MediaItem) {
    const name = el('input', { type: 'text', name: 'filename', value: m.filename, maxlength: 120, required: true });
    const folder = el('input', { type: 'text', name: 'folder', value: m.folder, maxlength: 40 });
    const altEn = el('input', { type: 'text', name: 'alt_en', value: m.alt_en ?? '', maxlength: 200 });
    const altAr = el('input', { type: 'text', name: 'alt_ar', value: m.alt_ar ?? '', maxlength: 200, dir: 'rtl', lang: 'ar' });
    const replace = el('input', { type: 'file', accept: (m.kind === 'image' ? IMAGE_TYPES : VIDEO_TYPES).join(','), hidden: true });
    const replaceStatus = el('p', { class: 'muted small', 'aria-live': 'polite' });
    const warn = sizeWarning(m);
    replace.addEventListener('change', async () => {
      const f = replace.files?.[0];
      if (!f) return;
      try {
        await uploadFile(f, { replaceId: m.id, onStep: (t) => { replaceStatus.textContent = t; } });
        replaceStatus.textContent = 'Replaced. The new file is now shown everywhere this one was used.';
        toast('File replaced.');
        load();
      } catch (e) { replaceStatus.textContent = e instanceof ApiError ? errText(e) : e instanceof Error ? e.message : 'Failed.'; }
    });
    const body = el('div', { class: 'm-detail' },
      el('div', { class: 'm-big' }, preview(m, true)),
      el('dl', { class: 'dl' },
        el('dt', {}, 'Type'), el('dd', {}, m.mime),
        el('dt', {}, 'Size'), el('dd', {}, `${m.width && m.height ? `${m.width} × ${m.height} px · ` : ''}${fmtBytes(m.bytes)}`),
        el('dt', {}, 'Resized copies'), el('dd', {}, m.renditions.length ? m.renditions.map((r) => `${r.w}px (${fmtBytes(r.bytes)})`).join(', ') : m.kind === 'video' ? 'not needed for video' : 'none (the original is smaller than 480 px, or the browser could not make WebP copies)'),
        el('dt', {}, 'Uploaded'), el('dd', {}, `${fmtDateTime(m.created_at)}${m.created_by ? ' by ' + m.created_by : ''}`),
        el('dt', {}, 'Version'), el('dd', {}, String(m.version)),
        el('dt', {}, 'Address'), el('dd', { class: 'mono small' }, m.url)),
      warn ? el('p', { class: 'warn small' }, warn) : null,
      el('h4', {}, 'Where it is used'),
      m.used.length ? el('ul', { class: 'ticks' }, m.used.map((u) => el('li', {}, scopeName(u.scope), ` — ${[u.published && 'published', u.draft && 'draft'].filter(Boolean).join(' and ')}`)))
        : el('p', { class: 'muted small' }, 'Not used on the website.'),
      field('File name', name), field('Folder', folder),
      field('Description for screen readers (English)', altEn, 'Describe what the photo shows, e.g. “Sea-view balcony with two loungers”.'),
      field('Description (Arabic)', altAr),
      el('div', { class: 'inline wrap' },
        el('button', { class: 'btn small', type: 'button', onclick: () => replace.click() }, icon('upload', 16), 'Replace file…'), replace,
        el('button', { class: 'btn small danger-ghost', type: 'button', onclick: async () => {
          if (m.used.length) { toast('This file is used on the website. Replace it on those pages first.', 'err'); return; }
          if (!(await confirmDialog('Delete this file?', `“${m.filename}” will be removed permanently. It is not used on the website.`, 'Delete file', true))) return;
          try { await api('DELETE', `/media/${m.id}`); toast('File deleted.'); document.querySelector<HTMLDialogElement>('dialog.dlg')?.close(); load(); } catch (e) { fail(e); }
        } }, 'Delete')),
      replaceStatus);
    await dialog({ title: m.filename, confirm: 'Save details', body,
      onSubmit: async () => {
        await api('PATCH', `/media/${m.id}`, { filename: name.value.trim(), folder: folder.value.trim() || 'General', alt_en: altEn.value.trim(), alt_ar: altAr.value.trim() });
        toast('Saved.');
        load();
      } });
  }

  await load();
}

// ---- picker (used by the content editor) ----------------------------------------------------

let builtinCache: Builtin[] | null = null;
export async function builtinPhotos(): Promise<Builtin[]> {
  if (!builtinCache) {
    try { builtinCache = await (await fetch('/admin/builtin-media.json', { credentials: 'same-origin' })).json() as Builtin[]; } catch { builtinCache = []; }
  }
  return builtinCache;
}

export type Picked = { m: string; item: MediaItem } | { b: string; item: Builtin };

/** Lets the editor choose a library file, a built-in photo, or upload a new one. */
export function pickMedia(opts: { allowVideo?: boolean; slotWidth?: number } = {}): Promise<Picked | null> {
  return new Promise((resolve) => {
    let result: Picked | null = null;
    const tabs = el('div', { class: 'seg' });
    const search = el('input', { type: 'search', placeholder: 'Search' });
    const list = el('div', { class: 'm-grid picker' });
    const upload = el('input', { type: 'file', accept: [...IMAGE_TYPES, ...(opts.allowVideo ? VIDEO_TYPES : [])].join(','), hidden: true });
    const status = el('p', { class: 'muted small', 'aria-live': 'polite' });
    let tab: 'library' | 'builtin' = 'library';
    const d = el('dialog', { class: 'dlg wide' }, el('div', { class: 'dlg-body' },
      el('h2', {}, 'Choose a photo or video'),
      el('div', { class: 'filters' }, tabs, el('label', { class: 'search' }, icon('search'), search),
        el('button', { class: 'btn small', type: 'button', onclick: () => upload.click() }, icon('upload', 16), 'Upload new'), upload),
      opts.slotWidth ? el('p', { class: 'muted small' }, `This spot is about ${Math.round(opts.slotWidth)}px wide on a large screen.`) : null,
      status, list,
      el('div', { class: 'dlg-actions' }, el('button', { class: 'btn ghost', type: 'button', onclick: () => d.close() }, 'Cancel'))));
    const choose = (p: Picked) => {
      const w = 'm' in p ? p.item.width : p.item.width;
      if (opts.slotWidth && w && w < opts.slotWidth * 0.9) {
        if (!confirm(`This image is ${w}px wide but the spot is about ${Math.round(opts.slotWidth)}px wide, so it may look blurry. Use it anyway?`)) return;
      }
      result = p; d.close();
    };
    const render = async () => {
      clear(tabs).append(...(['library', 'builtin'] as const).map((t) => el('button', { type: 'button', class: t === tab ? 'on' : '', onclick: () => { tab = t; render(); } }, t === 'library' ? 'Media library' : 'Website photos')));
      loading(list);
      const qtext = search.value.trim().toLowerCase();
      try {
        if (tab === 'library') {
          const r = await api<MediaList>('GET', '/media?' + new URLSearchParams(qtext ? { q: qtext } : {}));
          const items = r.items.filter((m) => m.status === 'ready' && (opts.allowVideo || m.kind === 'image'));
          clear(list);
          if (!items.length) { list.appendChild(emptyState('No files', 'Upload a new file with the button above.')); return; }
          for (const m of items) list.appendChild(el('button', { type: 'button', class: 'm-card', onclick: () => choose({ m: m.id, item: m }) },
            el('span', { class: 'm-thumb' }, preview(m)), el('span', { class: 'm-name' }, m.filename), el('span', { class: 'm-meta' }, m.width ? `${m.width}×${m.height}` : m.kind)));
        } else {
          const items = (await builtinPhotos()).filter((b) => !qtext || b.name.toLowerCase().includes(qtext));
          clear(list);
          for (const b of items) list.appendChild(el('button', { type: 'button', class: 'm-card', onclick: () => choose({ b: b.name, item: b }) },
            el('span', { class: 'm-thumb' }, el('img', { src: b.src, alt: '', loading: 'lazy', class: 'm-prev' })), el('span', { class: 'm-name' }, b.name),
            el('span', { class: 'm-meta' }, `${b.width ?? '?'}px · ${b.pages.length} page${b.pages.length === 1 ? '' : 's'}`)));
        }
      } catch (e) { errorState(list, e, render); }
    };
    search.addEventListener('change', render);
    upload.addEventListener('change', async () => {
      const f = upload.files?.[0];
      if (!f) return;
      try {
        const r = await uploadFile(f, { folder: 'General', onStep: (t) => { status.textContent = t; } });
        status.textContent = 'Uploaded.';
        const item = (await api<{ item: MediaItem }>('GET', `/media/${r.id}`)).item;
        choose({ m: r.id, item });
      } catch (e) { status.textContent = e instanceof ApiError ? errText(e) : e instanceof Error ? e.message : 'Upload failed.'; }
    });
    d.addEventListener('close', () => { d.remove(); resolve(result); });
    document.body.appendChild(d);
    d.showModal();
    render();
  });
}

