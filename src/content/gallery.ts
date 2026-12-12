// Gallery categories and videos. Photos are assigned to categories in photos.ts.
import type { L } from '../i18n';
import type { GalleryCategory } from './photos';

// Diving and Activities were removed on 8 Nov 2026: their only photos came from the old website,
// which the client rejected. Their URLs redirect to the matching Experiences pages (public/_redirects).
export const galleryCategories: { slug: GalleryCategory; name: L; legacy: string[] }[] = [
  { slug: 'resort', name: { en: 'The Resort', ar: 'المنتجع' }, legacy: ['/gallery/sharks-bay-oasis'] },
  { slug: 'pools', name: { en: 'Pools', ar: 'حمامات السباحة' }, legacy: ['/gallery/swimming-pools'] },
  { slug: 'beach', name: { en: 'Beach', ar: 'الشاطئ' }, legacy: ['/gallery/our-beach'] },
  { slug: 'apartments', name: { en: 'Apartments', ar: 'الشقق' }, legacy: ['/gallery/roomes'] },
  { slug: 'dining', name: { en: 'Dining', ar: 'المطاعم' }, legacy: [] },
  { slug: 'heritage', name: { en: 'From the Archive', ar: 'من الأرشيف' }, legacy: [] },
];

// YouTube videos published on the old /video page (titles as given there).
export const videos: { id: string; title: L }[] = [
  { id: '_RaaGpKfyJU', title: { en: 'Diving at Shark’s Bay Oasis', ar: 'الغوص في شاركس باي أواسيس' } },
  { id: 'cGkU2H_S-S4', title: { en: 'Water sports at Shark’s Bay Oasis', ar: 'الرياضات المائية في شاركس باي أواسيس' } },
  { id: 'WTsVDOR6pfo', title: { en: 'Water sports on the bay', ar: 'رياضات مائية في الخليج' } },
  { id: 'tLhecBT8NnE', title: { en: 'Basata Café, Sharm El Sheikh', ar: 'بساطة كافيه، شرم الشيخ' } },
  { id: '9EKB28qxt7o', title: { en: 'A day of water sports', ar: 'يوم من الرياضات المائية' } },
];
