// Every public English path (Arabic mirrors live under /ar). Used by the
// sitemap and the post-build link checker so nothing is forgotten.
import { apartments } from '../content/accommodation';
import { experiences } from '../content/experiences';
import { galleryCategories } from '../content/gallery';

export function publicPaths(): string[] {
  return [
    '/',
    '/about',
    '/our-history',
    '/accommodation',
    ...apartments.map((a) => `/accommodation/${a.slug}`),
    '/experiences',
    ...experiences.map((e) => `/experiences/${e.slug}`),
    '/dining',
    '/gallery',
    ...galleryCategories.map((c) => `/gallery/${c.slug}`),
    '/gallery/videos',
    '/contact',
    '/reservations',
    '/policies/cancellation',
    '/privacy',
  ];
}
