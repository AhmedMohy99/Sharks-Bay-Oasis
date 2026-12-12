// Edge content layer: applies published (or, for signed-in editors, draft) content to the
// built HTML. Structural changes (duplicate, hide, reorder) work on the comment markers
// written by scripts/cms-annotate.mjs; text, links, images and SEO use HTMLRewriter.
import type { Doc, PageDoc, SiteDoc, VirtualPage } from './cms-model';

export interface MediaInfo { id: string; version: number; kind: string; mime: string; width: number | null; height: number | null; renditions: { w: number }[] }
export interface Content { docs: Map<string, Doc>; media: Map<string, MediaInfo>; builtin?: Map<string, BuiltinPhoto> }
export interface BuiltinPhoto { name: string; src: string; srcset: string; width: number | null; height: number | null }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The [start, end) range of a marker-delimited block, including its markers. */
function block(html: string, kind: 's' | 'i' | 'l', key: string, from = 0): [number, number] | null {
  const open = `<!--cms:${kind}:${key}-->`, close = `<!--/cms:${kind}:${key}-->`;
  const a = html.indexOf(open, from);
  if (a < 0) return null;
  const b = html.indexOf(close, a);
  return b < 0 ? null : [a, b + close.length];
}
// A copy gets its own keys, and its own element ids so the page never has duplicate ids.
const suffixKeys = (frag: string, id: string) =>
  frag.replace(/(data-cms(?:-img|-link|-item|-list)?="|<!--\/?cms:[sil]:)([A-Za-z0-9~]+(?:-[A-Za-z0-9~]+)*)/g, (_m, p, k) => `${p}${k}~${id}`)
    .replace(/\s(id|aria-labelledby|aria-describedby|aria-controls|for)="([^"]+)"/g, (_m, a, v: string) => ` ${a}="${v.split(/\s+/).map((x) => `${x}-${id}`).join(' ')}"`);

/** All item blocks inside a list, in document order. */
function items(html: string, listKey: string): { key: string; range: [number, number] }[] {
  const list = block(html, 'l', listKey);
  if (!list) return [];
  const out: { key: string; range: [number, number] }[] = [];
  const re = /<!--cms:i:([A-Za-z0-9~-]+)-->/g;
  re.lastIndex = list[0];
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) && m.index < list[1]) {
    const r = block(html, 'i', m[1], m.index);
    if (!r) break;
    // Only direct items of this list (not items of a nested list).
    if (m[1].startsWith(listKey + '-')) out.push({ key: m[1], range: r });
    re.lastIndex = r[1];
  }
  return out;
}

function reorder(html: string, segments: { key: string; range: [number, number] }[], order: string[]): string {
  if (segments.length < 2) return html;
  const start = segments[0].range[0], end = segments[segments.length - 1].range[1];
  const byKey = new Map(segments.map((s) => [s.key, html.slice(s.range[0], s.range[1])]));
  const seq = [...order.filter((k) => byKey.has(k)), ...segments.map((s) => s.key).filter((k) => !order.includes(k))];
  return html.slice(0, start) + seq.map((k) => byKey.get(k)).join('\n') + html.slice(end);
}

function sections(html: string): { key: string; range: [number, number] }[] {
  const out: { key: string; range: [number, number] }[] = [];
  const re = /<!--cms:s:([A-Za-z0-9~-]+)-->/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) { const r = block(html, 's', m[1], m.index); if (r) { out.push({ key: m[1], range: r }); re.lastIndex = r[1]; } }
  return out;
}

/** The link in a section's main heading (`href="…"`), if the heading is a link (single-block sections only). */
function featuredPage(seg: string): string | null {
  if (seg.includes('data-cms-list=')) return null;
  return seg.match(/<h[1-3]\b[^>]*>\s*<a\b[^>]*\s(href="[^"]*")/)?.[1] ?? null;
}

/** Removes every list item that links to one of the given paths (archived pages). */
function dropItemsLinkingTo(html: string, paths: string[]): string {
  if (!paths.length) return html;
  const alts = paths.map(reEsc).join('|');
  const hrefRe = new RegExp(`href="(?:${alts})/?(?:[?#][^"]*)?"`);
  html = html.replace(/<!--cms:i:([A-Za-z0-9~-]+)-->[\s\S]*?<!--\/cms:i:\1-->/g, (seg) => (hrefRe.test(seg) && !/data-cms-list=/.test(seg) ? '' : seg));
  // Sections that feature the page (their heading links to it), e.g. the blocks on /experiences.
  html = html.replace(/<!--cms:s:([A-Za-z0-9~-]+)-->[\s\S]*?<!--\/cms:s:\1-->/g, (seg) => (featuredPage(seg) && hrefRe.test(featuredPage(seg)!) ? '' : seg));
  // Menu entries (header, footer) that are just a link to the archived page.
  return html.replace(new RegExp(`<li\\b[^>]*>\\s*<a\\b[^>]*\\shref="(?:${alts})/?"[^>]*>(?:(?!<\\/?(?:li|a)\\b)[\\s\\S])*<\\/a>\\s*<\\/li>`, 'g'), '');
}

/** Applies structural changes: auto-listing of added pages, duplicates, hidden blocks, order. */
export function structure(html: string, page: PageDoc, site: SiteDoc, pagePath: string): string {
  // Archived pages disappear from every list that links to them.
  html = dropItemsLinkingTo(html, site.archived ?? []);
  // Added pages appear in any list that lists their template page (as a copy of its card).
  for (const vp of site.pages ?? []) {
    if (site.archived?.includes(vp.path)) continue;
    const swap = (s: string) => s.replace(new RegExp(`href="${reEsc(vp.template)}(?=["?#])`, 'g'), `href="${vp.path}`);
    // Menu entries (header dropdowns, footer) that link to the template page get a sibling entry.
    const navId = 'p' + simpleHash(vp.path);
    html = html.replace(new RegExp(`<li(?![^>]*data-cms-item)\\b[^>]*>\\s*<a\\b[^>]*\\shref="${reEsc(vp.template)}"[^>]*>(?:(?!<\\/?(?:li|a)\\b)[\\s\\S])*<\\/a>\\s*<\\/li>`, 'g'),
      (li) => li + swap(suffixKeys(li, navId)));
    if (vp.path === pagePath) continue;
    const re = new RegExp(`<!--cms:i:([A-Za-z0-9~-]+)-->(?:(?!<!--\\/?cms:i:)[\\s\\S])*?href="${reEsc(vp.template)}"`, 'g');
    const keys = new Set<string>();
    let m: RegExpExecArray | null;
    while ((m = re.exec(html))) keys.add(m[1]);
    for (const k of keys) {
      const r = block(html, 'i', k);
      if (!r) continue;
      const id = 'p' + simpleHash(vp.path);
      if (html.includes(`<!--cms:i:${k}~${id}-->`)) continue;
      const copy = swap(suffixKeys(html.slice(r[0], r[1]), id));
      html = html.slice(0, r[1]) + '\n' + copy + html.slice(r[1]);
    }
    // Sections featuring the template page get a copy featuring the added page.
    if (pagePath === vp.template) continue;
    for (const s of sections(html)) {
      const seg = html.slice(s.range[0], s.range[1]);
      if (featuredPage(seg) !== `href="${vp.template}"` || html.includes(`<!--cms:s:${s.key}~${navId}-->`)) continue;
      html = html.slice(0, s.range[1]) + '\n' + swap(suffixKeys(seg, navId)) + html.slice(s.range[1]);
      break;
    }
  }
  // Duplicated items (cards / list entries), inserted right after their original.
  for (const [listKey, list] of Object.entries(page.clones ?? {})) {
    for (const c of list) {
      const r = block(html, 'i', c.from);
      if (!r || !c.from.startsWith(listKey)) continue;
      html = html.slice(0, r[1]) + '\n' + suffixKeys(html.slice(r[0], r[1]), c.id) + html.slice(r[1]);
    }
  }
  // Hidden sections / items.
  for (const k of page.hide ?? []) {
    for (const kind of ['s', 'i'] as const) {
      const r = block(html, kind, k);
      if (r) html = html.slice(0, r[0]) + html.slice(r[1]);
    }
  }
  // Order.
  for (const [k, order] of Object.entries(page.order ?? {})) {
    html = k === 'main' ? reorder(html, sections(html), order) : reorder(html, items(html, k), order);
  }
  return html;
}

function simpleHash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36).slice(0, 6);
}

export function mediaUrl(m: MediaInfo, w?: number) {
  return `/media/${m.id}/${m.version}/${w ? 'w' + w : 'orig'}`;
}
function imageAttrs(ref: { m?: string; b?: string }, c: Content): { src: string; srcset: string; width: number | null; height: number | null; video?: string; mime?: string } | null {
  if (ref.m) {
    const m = c.media.get(ref.m);
    if (!m) return null;
    if (m.kind === 'video') return { src: '', srcset: '', width: m.width, height: m.height, video: mediaUrl(m), mime: m.mime };
    const ws = m.renditions.map((r) => r.w).sort((a, b) => a - b);
    const largest = ws.length ? mediaUrl(m, ws[ws.length - 1]) : mediaUrl(m);
    return { src: largest, srcset: ws.map((w) => `${mediaUrl(m, w)} ${w}w`).join(', '), width: m.width, height: m.height };
  }
  const b = ref.b ? c.builtin?.get(ref.b) : undefined;
  return b ? { src: b.src, srcset: b.srcset, width: b.width, height: b.height } : null;
}

/** Text-level changes via HTMLRewriter. */
export function rewrite(res: Response, page: PageDoc, global: PageDoc, site: SiteDoc, c: Content, locale: 'en' | 'ar', opts: { preview: boolean; canonicalFrom?: string; canonicalTo?: string }): Response {
  const text = { ...(global.text ?? {}), ...(page.text ?? {}) };
  const link = { ...(global.link ?? {}), ...(page.link ?? {}) };
  const img = { ...(global.img ?? {}), ...(page.img ?? {}) };
  let rw = new HTMLRewriter()
    .on('[data-cms]', { element(el) { const k = el.getAttribute('data-cms'); if (k && text[k] !== undefined) el.setInnerContent(text[k], { html: true }); } })
    .on('a[data-cms-link]', { element(el) { const k = el.getAttribute('data-cms-link'); if (k && link[k]) { el.setAttribute('href', link[k]); if (/^https:/i.test(link[k])) { el.setAttribute('rel', 'noopener'); el.setAttribute('target', '_blank'); } } } });
  for (const [k, ref] of Object.entries(img)) {
    const a = imageAttrs(ref, c);
    if (!a) continue;
    const sel = `[data-cms-img="${k}"]`;
    if (a.video) {
      rw = rw.on(sel, { element(el) {
        const cls = el.getAttribute('class') ?? '';
        el.replace(`<video class="${esc(cls)}" data-cms-img="${k}" src="${esc(a.video!)}" autoplay muted loop playsinline preload="metadata" style="width:100%;height:100%;object-fit:cover"></video>`, { html: true });
      } });
      continue;
    }
    rw = rw
      .on(`picture${sel} source`, { element(el) { el.remove(); } })
      .on(`picture${sel} img, img${sel}`, { element(el) {
        el.setAttribute('src', a.src);
        if (a.srcset) el.setAttribute('srcset', a.srcset); else el.removeAttribute('srcset');
        if (a.width && a.height) { el.setAttribute('width', String(a.width)); el.setAttribute('height', String(a.height)); }
      } });
  }
  const seo = page.seo;
  if (seo?.title) {
    rw = rw.on('title', { element(el) { el.setInnerContent(seo.title!); } })
      .on('meta[property="og:title"]', { element(el) { el.setAttribute('content', seo.title!); } });
  }
  if (seo?.description) {
    rw = rw.on('meta[name="description"], meta[property="og:description"]', { element(el) { el.setAttribute('content', seo.description!); } });
  }
  if (opts.canonicalFrom && opts.canonicalTo) {
    // Added pages come in English/Arabic pairs, so both language forms of the URL change.
    const en = (p: string) => p.replace(/^\/ar(?=\/|$)/, '') || '/';
    const fromEn = en(opts.canonicalFrom), toEn = en(opts.canonicalTo);
    const swap = (v: string) => v.replace(/^(https?:\/\/[^/]+)(\/ar)?(\/[^?#]*)?/, (m, host: string, ar = '', p = '/') => (p.replace(/\/$/, '') || '/') === fromEn ? `${host}${ar}${toEn === '/' && ar ? '' : toEn}` : m);
    rw = rw.on('link[rel="canonical"], link[rel="alternate"], meta[property="og:url"]', { element(el) {
      for (const attr of ['href', 'content']) { const v = el.getAttribute(attr); if (v) el.setAttribute(attr, swap(v)); }
    } });
  }
  // WhatsApp buttons render hidden until a monitored number is set.
  if (site.whatsapp) {
    const wa = site.whatsapp;
    rw = rw.on('[data-cms-wa]', { element(el) { el.removeAttribute('hidden'); el.setAttribute('href', `https://wa.me/${wa}`); } })
      .on('[data-cms-wa-wrap]', { element(el) { el.removeAttribute('hidden'); } })
      .on('[data-cms-wa-alt]', { element(el) { el.remove(); } });
  }
  const promo = site.promo;
  const today = new Date().toISOString().slice(0, 10);
  const p = promo?.active && (!promo.from || promo.from <= today) && (!promo.to || promo.to >= today) ? promo[locale] : undefined;
  if (p) {
    rw = rw.on('#cms-promo', { element(el) {
      el.removeAttribute('hidden');
      el.setInnerContent(`<p><span>${esc(p.text)}</span>${p.href ? ` <a href="${esc(p.href)}" data-track="promo_click">${esc(p.label ?? (locale === 'ar' ? 'المزيد' : 'Learn more'))}</a>` : ''}</p><button type="button" class="promo-close" data-promo-close aria-label="${locale === 'ar' ? 'إغلاق' : 'Close'}">×</button>`, { html: true });
    } });
  }
  if (opts.preview) {
    rw = rw.on('head', { element(el) { el.append('<meta name="robots" content="noindex, nofollow">', { html: true }); } });
  }
  return rw.transform(res);
}

/** Site-wide contact detail replacements on the raw HTML (text and tel:/mailto: links). */
export function replaceContacts(html: string, site: SiteDoc): string {
  for (const r of site.replace ?? []) {
    html = html.split(r.from).join(esc(r.to));
    const digits = (s: string) => s.replace(/[^0-9+]/g, '');
    const df = digits(r.from), dt = digits(r.to);
    if (df.length >= 7 && dt.length >= 7) html = html.split(`tel:${df}`).join(`tel:${dt}`);
  }
  return html;
}

export function findVirtual(site: SiteDoc, path: string): VirtualPage | undefined {
  return site.pages?.find((p) => p.path === path);
}
