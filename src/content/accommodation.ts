// Apartments. Source: old-site room pages (EN + AR). Only facts that are
// consistent across the old site are published; contradictions are held back
// (value `null`) and listed in docs/content-inventory.md → "Needs confirmation".
// Prices are deliberately absent: the old site showed "0 EGP per night".
import type { L, LList } from '../i18n';

export interface Apartment {
  slug: string;
  /** Path on the old website, for redirects. */
  legacy: string[];
  name: L;
  short: L;
  description: LList;
  bedrooms: number;
  /** Maximum adults as stated by the old site; null when sources disagree. */
  adults: number | null;
  /** Square metres; null when sources disagree. */
  size: number | null;
  /** Bed configuration; null when not reliably stated. */
  beds: L | null;
  outlook: L;
  hero: string;
  /** Gallery. Interior shots are shared between apartment types until type-specific photography is supplied. */
  photos: string[];
  /** Keys into `amenities` below. */
  features: string[];
}

export const amenities: Record<string, L> = {
  ac: { en: 'Air-conditioning', ar: 'تكييف هواء' },
  wifi: { en: 'Free Wi-Fi', ar: 'واي فاي مجاني' },
  balcony: { en: 'Furnished balcony or terrace', ar: 'شرفة أو تراس مفروش' },
  living: { en: 'Living room with dining area', ar: 'غرفة معيشة مع منطقة طعام' },
  tv: { en: 'Flat-screen TV', ar: 'تلفزيون بشاشة مسطحة' },
  kitchenette: { en: 'Kitchenette with kitchenware', ar: 'مطبخ صغير مجهز بأدوات المطبخ' },
  minibar: { en: 'Minibar', ar: 'ميني بار' },
  shower: { en: 'Bathroom with shower', ar: 'حمام مع دش' },
  toiletries: { en: 'Free toiletries & towels', ar: 'مستلزمات استحمام ومناشف مجانية' },
  mosquito: { en: 'Mosquito net', ar: 'ناموسية' },
  parking: { en: 'Free private parking on site', ar: 'موقف سيارات خاص مجاني' },
};

/** Icon (src/components/Icon.astro) illustrating each amenity. */
export const amenityIcons: Record<string, string> = {
  ac: 'ac',
  wifi: 'wifi',
  balcony: 'balcony',
  living: 'sofa',
  tv: 'tv',
  kitchenette: 'kitchen',
  minibar: 'minibar',
  shower: 'shower',
  toiletries: 'towel',
  mosquito: 'mosquito',
  parking: 'parking',
};

/** Amenities grouped for the detail page; only amenities an apartment lists are shown. */
export const amenityGroups: { key: 'comfort' | 'living' | 'kitchen' | 'bathroom' | 'arrival'; items: string[] }[] = [
  { key: 'comfort', items: ['ac', 'wifi', 'tv', 'mosquito'] },
  { key: 'living', items: ['living', 'balcony'] },
  { key: 'kitchen', items: ['kitchenette', 'minibar'] },
  { key: 'bathroom', items: ['shower', 'toiletries'] },
  { key: 'arrival', items: ['parking'] },
];

/** Shown on listing cards. */
export const keyAmenities = ['balcony', 'kitchenette', 'ac', 'wifi'];

const sharedDescription: LList = {
  en: [
    'Each apartment is self-catering, with white linens, dark-wood furnishings and a sofa seating area — a place to settle in rather than just sleep.',
    'Private terraces and furnished balconies look out over the pools and towards the sea, and a fully equipped kitchenette means breakfast can be as slow as you like.',
  ],
  ar: [
    'كل شقة مجهزة للإقامة الذاتية، مع بياضات أسرّة بيضاء وأثاث من الخشب الداكن ومنطقة جلوس مع أريكة — مكان تستقر فيه لا مجرد مكان للنوم.',
    'تطل الشرفات والتراسات المفروشة على حمامات السباحة نحو البحر، ويتيح لك المطبخ الصغير المجهز بالكامل الاستمتاع بإفطار هادئ على راحتك.',
  ],
};

export const apartments: Apartment[] = [
  {
    slug: 'one-bedroom-apartment',
    legacy: ['/room/one-bedroom-apartment/one-bedroom-apartment', '/room/one-bedroom-apartment'],
    name: { en: 'One-Bedroom Apartment', ar: 'شقة بغرفة نوم واحدة' },
    short: {
      en: 'A spacious, air-conditioned apartment for two, with a balcony over the pool, a living and dining area, and a kitchenette.',
      ar: 'شقة واسعة مكيفة لشخصين، مع شرفة تطل على المسبح ومنطقة معيشة وطعام ومطبخ صغير.',
    },
    description: {
      en: [
        'Designed for couples, the One-Bedroom Apartment pairs a calm bedroom with a separate living room, dining area and flat-screen TV. The balcony overlooks the pool, so mornings start with light on the water.',
        ...sharedDescription.en,
      ],
      ar: [
        'صُممت الشقة بغرفة نوم واحدة للأزواج، وتجمع بين غرفة نوم هادئة وغرفة معيشة منفصلة مع منطقة طعام وتلفزيون بشاشة مسطحة. تطل الشرفة على المسبح لتبدأ صباحك بضوء ينعكس على الماء.',
        ...sharedDescription.ar,
      ],
    },
    bedrooms: 1,
    adults: 2,
    size: null, // EN page: 65 m², AR page: 95 m² — awaiting confirmation
    beds: null,
    outlook: { en: 'Pool, towards the sea', ar: 'المسبح باتجاه البحر' },
    hero: 'resort/balcony-view',
    photos: ['resort/balcony-view', 'interiors/bedroom', 'interiors/living-kitchenette', 'resort/pool-sea-view', 'resort/pools-terrace', 'resort/entrance'],
    features: ['ac', 'wifi', 'balcony', 'living', 'tv', 'kitchenette', 'minibar', 'shower', 'toiletries', 'parking'],
  },
  {
    slug: 'two-bedroom-apartment-3-adults',
    legacy: ['/room/two-bedroom-apartment/two-bedroom-apartment-3-adults'],
    name: { en: 'Two-Bedroom Apartment', ar: 'شقة بغرفتي نوم' },
    short: {
      en: 'Two bedrooms for up to three adults — room for friends or a small family, with a shared living area and kitchenette.',
      ar: 'غرفتا نوم لما يصل إلى ثلاثة بالغين — مساحة للأصدقاء أو لعائلة صغيرة، مع منطقة معيشة مشتركة ومطبخ صغير.',
    },
    description: {
      en: [
        'Two separate bedrooms give everyone their own space, while the living and dining area brings the group back together. Suited to three adults, or a family travelling with children.',
        ...sharedDescription.en,
      ],
      ar: [
        'غرفتا نوم منفصلتان تمنحان الجميع مساحتهم الخاصة، بينما تجمع منطقة المعيشة والطعام المجموعة من جديد. مناسبة لثلاثة بالغين أو لعائلة مسافرة مع أطفال.',
        ...sharedDescription.ar,
      ],
    },
    bedrooms: 2,
    adults: 3,
    size: null, // Only the AR page gives a size (101 m²); EN page unavailable — awaiting confirmation
    beds: null,
    outlook: { en: 'Pool, towards the sea', ar: 'المسبح باتجاه البحر' },
    hero: 'interiors/living-kitchenette',
    photos: ['interiors/living-kitchenette', 'interiors/twin-bedroom', 'interiors/bedroom', 'resort/gardens', 'resort/pool-bridge', 'resort/pool-gardens'],
    features: ['ac', 'wifi', 'balcony', 'living', 'tv', 'kitchenette', 'minibar', 'shower', 'toiletries', 'parking'],
  },
  {
    slug: 'two-bedroom-apartment-4-adults',
    legacy: ['/room/two-bedroom-apartment/two-bedroom-apartment-4-adults'],
    name: { en: 'Two-Bedroom Apartment — Four Adults', ar: 'شقة بغرفتي نوم — أربعة بالغين' },
    short: {
      en: 'Two bedrooms and 94 m² for up to four adults, with a pool-view balcony, living area and kitchenette.',
      ar: 'غرفتا نوم ومساحة 94 م² لما يصل إلى أربعة بالغين، مع شرفة مطلة على المسبح ومنطقة معيشة ومطبخ صغير.',
    },
    description: {
      en: [
        'At 94 m², this apartment has two bedrooms, a living room with dining area, and a balcony overlooking the pool. Made for families and friends who want to holiday together without being on top of one another.',
        ...sharedDescription.en,
      ],
      ar: [
        'بمساحة 94 م²، تضم هذه الشقة غرفتي نوم وغرفة معيشة مع منطقة طعام وشرفة تطل على المسبح. مثالية للعائلات والأصدقاء الذين يرغبون في قضاء العطلة معًا براحة.',
        ...sharedDescription.ar,
      ],
    },
    bedrooms: 2,
    adults: 4,
    size: 94,
    beds: null, // Old site lists "4 full beds, 4 bunk beds, 4 sofa beds" in one bedroom — clearly erroneous
    outlook: { en: 'Pool, towards the sea', ar: 'المسبح باتجاه البحر' },
    hero: 'resort/pool-apartments',
    photos: ['resort/pool-apartments', 'interiors/living-kitchenette', 'interiors/bedroom', 'interiors/twin-bedroom', 'resort/pool-terrace', 'resort/bougainvillea'],
    features: ['ac', 'wifi', 'balcony', 'living', 'tv', 'kitchenette', 'minibar', 'shower', 'toiletries', 'mosquito', 'parking'],
  },
];

export function getApartment(slug: string) {
  return apartments.find((a) => a.slug === slug);
}
