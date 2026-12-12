import type { APIRoute } from 'astro';
import { publicPaths } from '../lib/routes';
import { href } from '../i18n';
import { site } from '../content/site';

// XML sitemap with hreflang alternates for each English/Arabic pair.
export const GET: APIRoute = () => {
  const abs = (p: string) => new URL(p, site.url).href;
  const urls = publicPaths().flatMap((p) => {
    const alt = `<xhtml:link rel="alternate" hreflang="en" href="${abs(href('en', p))}"/><xhtml:link rel="alternate" hreflang="ar" href="${abs(href('ar', p))}"/><xhtml:link rel="alternate" hreflang="x-default" href="${abs(href('en', p))}"/>`;
    return ['en', 'ar'].map((l) => `<url><loc>${abs(href(l as 'en' | 'ar', p))}</loc>${alt}</url>`);
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
};
