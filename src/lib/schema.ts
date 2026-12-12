// JSON-LD builders. Only verified data is emitted: no ratings, reviews,
// prices, star classification or amenities that the resort has not published.
import { site } from '../content/site';
import { href, t, type Locale } from '../i18n';
import type { Apartment } from '../content/accommodation';

const abs = (path: string) => new URL(path, site.url).href;

export function hotelSchema(locale: Locale, image?: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Resort',
    '@id': `${site.url}/#resort`,
    name: site.name,
    alternateName: site.nameAr,
    url: abs(href(locale, '/')),
    description: t(site.tagline, locale),
    image: image ? [abs(image)] : undefined,
    logo: abs('/brand/sharks-bay-oasis-logo.png'),
    email: site.contact.email,
    telephone: site.contact.phone.tel,
    address: {
      '@type': 'PostalAddress',
      streetAddress: t(site.address.street, 'en'),
      addressLocality: t(site.address.locality, 'en'),
      addressRegion: t(site.address.region, 'en'),
      addressCountry: site.address.countryCode,
    },
    geo: { '@type': 'GeoCoordinates', latitude: site.geo.lat, longitude: site.geo.lng },
    hasMap: `https://www.google.com/maps?q=${site.geo.lat},${site.geo.lng}`,
    checkinTime: '14:00',
    checkoutTime: '12:00',
    sameAs: site.social.map((s) => s.url),
    amenityFeature: ['Private beach', 'Outdoor swimming pools', 'Free parking', 'Free Wi-Fi', 'Air-conditioning', 'Children’s playground']
      .map((name) => ({ '@type': 'LocationFeatureSpecification', name, value: true })),
  };
}

export function apartmentSchema(a: Apartment, locale: Locale, image: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Suite',
    name: t(a.name, locale),
    description: t(a.short, locale),
    url: abs(href(locale, `/accommodation/${a.slug}`)),
    image: abs(image),
    numberOfRooms: a.bedrooms,
    numberOfBedrooms: a.bedrooms,
    ...(a.adults ? { occupancy: { '@type': 'QuantitativeValue', maxValue: a.adults, unitText: 'adults' } } : {}),
    ...(a.size ? { floorSize: { '@type': 'QuantitativeValue', value: a.size, unitCode: 'MTK' } } : {}),
    containedInPlace: { '@id': `${site.url}/#resort` },
  };
}

export function breadcrumbSchema(locale: Locale, items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: abs(href(locale, it.path)) })),
  };
}
