// Public page pipeline (functions/_middleware.ts): serves each built page with the published
// website content applied. Signed-in editors can preview drafts with ?cms_preview=1.
// Anything that is not a public HTML page passes through untouched.
import { authenticate } from './auth';
import type { Doc } from './cms-model';
import { findVirtual, replaceContacts, rewrite, structure, type BuiltinPhoto, type Content, type MediaInfo } from './cms-render';

export interface EdgeEnv { DB?: D1Database; ASSETS: Fetcher }

let cache: { at: number; content: Content } | null = null;
let builtin: Map<string, BuiltinPhoto> | null = null;
const TTL = 15_000;

async function loadContent(env: EdgeEnv, origin: string, drafts: boolean): Promise<Content> {
  if (!drafts && cache && Date.now() - cache.at < TTL) return cache.content;
  const db = env.DB!;
  const [docs, media] = await db.batch([
    db.prepare(`SELECT scope, ${drafts ? "CASE WHEN has_draft = 1 THEN draft ELSE COALESCE(published, '{}') END" : 'published'} AS body FROM cms_docs WHERE ${drafts ? '1 = 1' : 'published IS NOT NULL'}`),
    db.prepare("SELECT id, version, kind, mime, width, height, renditions FROM media WHERE status = 'ready'"),
  ]);
  const map = new Map<string, Doc>();
  for (const r of docs.results as { scope: string; body: string }[]) { try { map.set(r.scope, JSON.parse(r.body)); } catch { /* skip a broken row */ } }
  const mediaMap = new Map<string, MediaInfo>();
  for (const r of media.results as (MediaInfo & { renditions: string })[]) mediaMap.set(r.id, { ...r, renditions: JSON.parse(r.renditions || '[]') });
  if (!builtin) {
    try {
      const res = await env.ASSETS.fetch(new URL('/admin/builtin-media.json', origin));
      builtin = new Map(((await res.json()) as BuiltinPhoto[]).map((b) => [b.name, b]));
    } catch { builtin = new Map(); }
  }
  const content = { docs: map, media: mediaMap, builtin };
  if (!drafts) cache = { at: Date.now(), content };
  return content;
}

const normal = (p: string) => (p.replace(/\.html$/, '').replace(/\/index$/, '').replace(/\/+$/, '') || '/');
const isPageRequest = (p: string) => !/^\/(api|media|admin|_astro|brand|cdn-cgi)(\/|$)/.test(p) && !/\.(?!html$)[a-z0-9]{2,5}$/i.test(p);

export async function handlePage(request: Request, env: EdgeEnv, next: () => Promise<Response>): Promise<Response> {
  const url = new URL(request.url);
  if ((request.method !== 'GET' && request.method !== 'HEAD') || !env.DB) return next();
  if (url.pathname === '/sitemap.xml') return sitemap(env, url, next);
  if (!isPageRequest(url.pathname)) return next();

  const path = normal(url.pathname);
  let preview = false;
  if (url.searchParams.get('cms_preview') === '1') {
    try { const ctx = await authenticate(env.DB, request); preview = ctx.perms.has('content.edit'); } catch { /* not signed in: published view */ }
  }
  let content: Content;
  try { content = await loadContent(env, url.origin, preview); } catch { return next(); } // database unavailable: serve the built site
  const site = content.docs.get('site') ?? {};
  const locale: 'en' | 'ar' = path === '/ar' || path.startsWith('/ar/') ? 'ar' : 'en';

  if (site.archived?.includes(path)) return notFound(env, url);
  const virtual = findVirtual(site, path);
  let res: Response;
  if (virtual) {
    if (site.archived?.includes(virtual.template) && !preview) return notFound(env, url);
    res = await env.ASSETS.fetch(new URL(virtual.template, url.origin));
  } else {
    res = await next();
  }
  if (!(res.headers.get('content-type') ?? '').includes('text/html') || (res.status !== 200 && !virtual)) return res;

  const page = content.docs.get(path) ?? {};
  const global = content.docs.get('*' + locale) ?? {};
  const touched = preview || virtual || Object.keys(page).length || Object.keys(global).length || site.pages?.length || site.archived?.length || site.replace?.length || site.whatsapp || site.promo?.active;
  if (!touched) return res;

  let html = await res.text();
  html = structure(html, page, site, path);
  html = replaceContacts(html, site);
  const headers = new Headers(res.headers);
  headers.delete('content-length');
  headers.delete('etag');
  if (preview) { headers.set('cache-control', 'no-store'); headers.set('x-robots-tag', 'noindex, nofollow'); }
  const out = rewrite(new Response(html, { status: 200, headers }), page, global, site, content, locale,
    { preview, canonicalFrom: virtual?.template, canonicalTo: virtual?.path });
  return request.method === 'HEAD' ? new Response(null, { status: out.status, headers: out.headers }) : out;
}

async function notFound(env: EdgeEnv, url: URL) {
  const res = await env.ASSETS.fetch(new URL('/404', url.origin));
  return new Response(res.body, { status: 404, headers: res.headers });
}

async function sitemap(env: EdgeEnv, url: URL, next: () => Promise<Response>) {
  const res = await next();
  let site: Doc = {};
  try { site = (await loadContent(env, url.origin, false)).docs.get('site') ?? {}; } catch { return res; }
  if (!site.pages?.length && !site.archived?.length) return res;
  let xml = await res.text();
  const host = new URL('https://www.sharksbayoasis.com').origin;
  for (const p of site.archived ?? []) xml = xml.replace(new RegExp(`<url><loc>${host}${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</loc>.*?</url>\\n?`, 'g'), '');
  const added = (site.pages ?? []).filter((p) => !site.archived?.includes(p.path)).map((p) => `<url><loc>${host}${p.path}</loc></url>`).join('\n');
  xml = xml.replace('</urlset>', `${added}\n</urlset>`);
  const headers = new Headers(res.headers); headers.delete('content-length');
  return new Response(xml, { status: res.status, headers });
}
