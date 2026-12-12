// Hotel identity and contact details.
// Source: www.sharksbayoasis.com (header, footer, /contact). See docs/content-inventory.md.
import type { L } from '../i18n';

export const site = {
  name: "Shark's Bay Oasis",
  nameAr: 'شاركس باي أواسيس',
  legalName: "Shark's Bay Oasis",
  url: 'https://www.sharksbayoasis.com',
  tagline: {
    en: 'A residential resort on the Red Sea at Shark’s Bay, Sharm El Sheikh',
    ar: 'منتجع سكني على البحر الأحمر في خليج القرش، شرم الشيخ',
  } satisfies L,

  address: {
    // As published on the old site: "Airport Rd., SHARK'S BAY, SHARM EL SHEIKH"
    street: { en: 'Airport Road, Shark’s Bay', ar: 'طريق المطار، خليج القرش' } satisfies L,
    locality: { en: 'Sharm El Sheikh', ar: 'شرم الشيخ' } satisfies L,
    region: { en: 'South Sinai', ar: 'جنوب سيناء' } satisfies L,
    country: { en: 'Egypt', ar: 'مصر' } satisfies L,
    countryCode: 'EG',
  },

  // Map pin from the old site's Google Maps embed (27°57'15.8"N 34°23'05.8"E).
  geo: { lat: 27.954389, lng: 34.384944 },

  contact: {
    email: 'reservation@sharksbayoasis.com',
    // Published as "( 002 ) 0693600450" — Sharm El Sheikh landline.
    phone: { display: '+20 69 360 0450', tel: '+20693600450' },
    // Published as "00201098884955" — Egyptian mobile.
    mobile: { display: '+20 109 888 4955', tel: '+201098884955' },
    // WhatsApp is NOT confirmed on the old site. Set to the number (digits only)
    // once the hotel confirms it is monitored; leave null to hide every WhatsApp link.
    whatsapp: null as string | null,
  },

  social: [
    // Only links that exist on the old site. The old footer also showed an empty
    // Facebook icon ("#") — omitted until the real page URL is confirmed.
    { name: 'YouTube', url: 'https://www.youtube.com/channel/UC89IyVJDjcMXsgE3Ai5jSng' },
  ],

  checkIn: { en: '2:00 pm', ar: '2:00 مساءً' } satisfies L,
  checkOut: { en: '12:00 noon', ar: '12:00 ظهرًا' } satisfies L,

  // Analytics: no provider configured on the old site. Set PUBLIC_GA4_ID at build
  // time to enable GA4 (see docs/analytics.md). Never hard-code an ID here.
};

export const mapsDirectionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${site.geo.lat},${site.geo.lng}`;
// The embed searches Google's own listing ("Sharks Bay Oasis") so the pin carries the resort's name and
// Google's "Open in Maps" button, which opens the Maps app with full touch gestures on phones. That listing
// sits about 215 m from site.geo (27.95256, 34.38561 vs the old website's pin), so the client should confirm
// which point is the entrance; directions still use site.geo.
export const mapsEmbedUrl = `https://www.google.com/maps?q=${encodeURIComponent("Shark's Bay Oasis, Sharm El Sheikh")}&z=15&output=embed`;
