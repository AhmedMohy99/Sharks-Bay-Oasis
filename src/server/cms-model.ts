// Website content documents (CMS). A document holds only the changes made in the admin;
// everything else comes from the built page. Keys are the data-cms* keys written by
// scripts/cms-annotate.mjs.
import { HttpError } from './http';

export interface ImageRef { m?: string; b?: string } // media-library id, or built-in photo name
export interface PageDoc {
  text?: Record<string, string>;      // key -> sanitised rich text
  img?: Record<string, ImageRef>;
  link?: Record<string, string>;      // key -> destination
  hide?: string[];                    // section / list-item keys
  order?: Record<string, string[]>;   // 'main' -> section keys, list key -> item keys
  clones?: Record<string, { id: string; from: string }[]>; // list key -> duplicated items
  seo?: { title?: string; description?: string };
}
export interface VirtualPage { path: string; template: string; label: string; created_at: number }
export interface SiteDoc {
  pages?: VirtualPage[];              // pages added in the admin (built from a template page)
  archived?: string[];                // built-in or added pages taken offline (404, removed from lists)
  replace?: { from: string; to: string }[]; // site-wide contact detail changes (text and links)
  whatsapp?: string | null;           // digits only; shows the WhatsApp buttons when set
  promo?: { active: boolean; en?: { text: string; label?: string; href?: string }; ar?: { text: string; label?: string; href?: string }; from?: string; to?: string };
}
export type Doc = PageDoc & SiteDoc;

const KEY = /^[A-Za-z0-9~-]{2,60}$/; // item keys are "<list>-<n>", duplicates add "~<id>"
const PATH = /^\/(?:ar(?:\/|$))?[a-z0-9\-/]*$/;
export const isPath = (p: unknown): p is string => typeof p === 'string' && p.length <= 120 && PATH.test(p) && !p.includes('//') && (p === '/' || !p.endsWith('/'));
export const isScope = (s: unknown): s is string => s === 'site' || s === '*en' || s === '*ar' || isPath(s);

// ---- rich text sanitiser -------------------------------------------------------------------
// Allows only simple inline formatting and links. Everything else is dropped (its text kept),
// script/style content removed entirely. Output is safe to insert as HTML.
const ALLOWED = new Set(['b', 'strong', 'i', 'em', 'br', 'span', 'a', 'small', 'sup', 'sub', 'u']);
export function safeHref(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const h = v.trim();
  if (h.length > 500) return null;
  const ok = [
    /^tel:\+?[0-9 ()-]{5,30}$/i,
    /^mailto:[^\s"'<>`\\]+$/i,
    /^https:\/\/[^\s"'<>`\\]+$/i,
    /^\/(?!\/)[^\s"'<>`\\]*$/,   // same-site path
    /^#[A-Za-z0-9_-]*$/,
    /^\?[^\s"'<>`\\]*$/,
  ].some((re) => re.test(h));
  return ok ? h : null;
}
export function sanitizeRich(input: unknown, max = 4000): string {
  if (typeof input !== 'string') throw new HttpError(422, 'invalid', { field: 'text' });
  if (input.length > max * 3) throw new HttpError(422, 'too_long');
  const s = input.replace(/<(script|style|iframe|object|template|svg|math)[\s\S]*?<\/\1\s*>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  let out = '';
  const re = /<(\/?)([a-zA-Z0-9]+)([^>]*)>|([^<]+)|(<)/g;
  let m: RegExpExecArray | null;
  const open: string[] = [];
  while ((m = re.exec(s))) {
    if (m[4] !== undefined) { out += m[4].replace(/&(?!(?:#[0-9]{1,7}|#x[0-9a-fA-F]{1,6}|[a-zA-Z]{2,10});)/g, '&amp;').replace(/>/g, '&gt;'); continue; }
    if (m[5]) { out += '&lt;'; continue; }
    const tag = m[2].toLowerCase();
    if (!ALLOWED.has(tag)) continue;
    if (m[1]) { const i = open.lastIndexOf(tag); if (i >= 0) { while (open.length > i) out += `</${open.pop()}>`; } continue; }
    if (tag === 'br') { out += '<br>'; continue; }
    let attrs = '';
    const cls = /\sclass\s*=\s*"([^"]*)"/i.exec(m[3])?.[1];
    if (cls && /^[a-z0-9 _-]{1,60}$/i.test(cls)) attrs += ` class="${cls}"`;
    if (tag === 'a') {
      const href = safeHref(/\shref\s*=\s*"([^"]*)"/i.exec(m[3])?.[1]?.replace(/&amp;/g, '&'));
      if (!href) continue;
      attrs += ` href="${href.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`;
      if (/^https:/i.test(href)) attrs += ' rel="noopener" target="_blank"';
    }
    out += `<${tag}${attrs}>`; open.push(tag);
  }
  while (open.length) out += `</${open.pop()}>`;
  if (out.replace(/<[^>]+>/g, '').length > max) throw new HttpError(422, 'too_long');
  return out;
}
const plain = (v: unknown, max: number) => {
  if (typeof v !== 'string') return undefined;
  const t = v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.length > max) throw new HttpError(422, 'too_long');
  return t || undefined;
};

/** Validates and normalises a whole document coming from the admin. */
export function cleanDoc(scope: string, d: unknown): Doc {
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new HttpError(422, 'invalid');
  const x = d as Record<string, unknown>;
  const out: Doc = {};
  const keyMap = <T>(v: unknown, fn: (val: unknown, key: string) => T | null): Record<string, T> | undefined => {
    if (!v || typeof v !== 'object') return undefined;
    const o: Record<string, T> = {};
    const entries = Object.entries(v as Record<string, unknown>);
    if (entries.length > 3000) throw new HttpError(422, 'too_many');
    for (const [k, val] of entries) { if (!KEY.test(k) && k !== 'main') throw new HttpError(422, 'invalid', { field: k }); const r = fn(val, k); if (r !== null) o[k] = r; }
    return Object.keys(o).length ? o : undefined;
  };
  const keyList = (v: unknown, max = 500) => {
    if (v === undefined) return undefined;
    if (!Array.isArray(v) || v.length > max || !v.every((k) => typeof k === 'string' && KEY.test(k))) throw new HttpError(422, 'invalid');
    return v.length ? [...new Set(v as string[])] : undefined;
  };
  if (scope === 'site') {
    if (x.pages !== undefined) {
      if (!Array.isArray(x.pages) || x.pages.length > 200) throw new HttpError(422, 'invalid', { field: 'pages' });
      out.pages = x.pages.map((p) => {
        const v = p as Record<string, unknown>;
        if (!isPath(v.path) || !isPath(v.template) || v.path === v.template) throw new HttpError(422, 'invalid', { field: 'pages' });
        return { path: v.path, template: v.template, label: plain(v.label, 120) ?? v.path, created_at: Number(v.created_at) || Date.now() };
      });
    }
    if (x.archived !== undefined) {
      if (!Array.isArray(x.archived) || x.archived.length > 300 || !x.archived.every(isPath) || x.archived.includes('/') || x.archived.includes('/ar')) throw new HttpError(422, 'invalid', { field: 'archived' });
      out.archived = [...new Set(x.archived as string[])];
    }
    if (x.replace !== undefined) {
      if (!Array.isArray(x.replace) || x.replace.length > 20) throw new HttpError(422, 'invalid', { field: 'replace' });
      out.replace = x.replace.map((r) => {
        const v = r as Record<string, unknown>;
        const from = plain(v.from, 120), to = plain(v.to, 120);
        if (!from || from.length < 5 || !to) throw new HttpError(422, 'invalid', { field: 'replace' });
        return { from, to };
      });
    }
    if (x.whatsapp !== undefined && x.whatsapp !== null) {
      if (typeof x.whatsapp !== 'string' || !/^[1-9][0-9]{7,14}$/.test(x.whatsapp)) throw new HttpError(422, 'invalid', { field: 'whatsapp' });
      out.whatsapp = x.whatsapp;
    }
    if (x.promo !== undefined && x.promo !== null) {
      const p = x.promo as Record<string, unknown>;
      const lang = (v: unknown) => {
        if (!v || typeof v !== 'object') return undefined;
        const o = v as Record<string, unknown>;
        const text = plain(o.text, 200);
        if (!text) return undefined;
        const href = o.href ? safeHref(o.href) : undefined;
        if (o.href && !href) throw new HttpError(422, 'invalid', { field: 'promo.href' });
        return { text, label: plain(o.label, 40), href: href ?? undefined };
      };
      const date = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
      out.promo = { active: p.active === true, en: lang(p.en), ar: lang(p.ar), from: date(p.from), to: date(p.to) };
    }
    return out;
  }
  out.text = keyMap(x.text, (v) => sanitizeRich(v));
  out.img = keyMap(x.img, (v) => {
    const r = v as ImageRef;
    if (r && typeof r.m === 'string' && /^[a-z0-9]{10,32}$/.test(r.m)) return { m: r.m };
    if (r && typeof r.b === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(r.b)) return { b: r.b };
    throw new HttpError(422, 'invalid', { field: 'img' });
  });
  out.link = keyMap(x.link, (v) => { const h = safeHref(v); if (!h) throw new HttpError(422, 'invalid_link'); return h; });
  out.hide = keyList(x.hide);
  out.order = keyMap(x.order, (v) => keyList(v) ?? null);
  out.clones = keyMap(x.clones, (v) => {
    if (!Array.isArray(v) || v.length > 30) throw new HttpError(422, 'invalid', { field: 'clones' });
    return v.map((c) => {
      const o = c as Record<string, unknown>;
      if (typeof o.id !== 'string' || !/^c[a-z0-9]{2,12}$/.test(o.id) || typeof o.from !== 'string' || !KEY.test(o.from) || o.from.includes('~')) throw new HttpError(422, 'invalid', { field: 'clones' });
      return { id: o.id, from: o.from };
    });
  });
  if (x.seo && typeof x.seo === 'object') {
    const s = x.seo as Record<string, unknown>;
    const seo = { title: plain(s.title, 90), description: plain(s.description, 300) };
    if (seo.title || seo.description) out.seo = seo;
  }
  for (const k of Object.keys(out) as (keyof Doc)[]) if (out[k] === undefined) delete out[k];
  return out;
}

/** Media ids a document refers to (for "where is this image used"). */
export const mediaIn = (d: Doc | null | undefined) => Object.values(d?.img ?? {}).map((r) => r.m).filter((m): m is string => !!m);
