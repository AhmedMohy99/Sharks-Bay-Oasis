// Locale handling. English lives at the site root, Arabic under /ar.
// Homepage routes are explicit; public inner pages are generated for both locales.

export const locales = ['en', 'ar'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'en';

/** A string in every supported language. Content files use this shape throughout. */
export type L = Record<Locale, string>;
export type LList = Record<Locale, string[]>;

export const localeMeta: Record<Locale, { dir: 'ltr' | 'rtl'; label: string; short: string; og: string; hreflang: string }> = {
  en: { dir: 'ltr', label: 'English', short: 'EN', og: 'en_GB', hreflang: 'en' },
  ar: { dir: 'rtl', label: 'العربية', short: 'ع', og: 'ar_EG', hreflang: 'ar' },
};

export function localeParam(locale: Locale): string | undefined {
  return locale === defaultLocale ? undefined : locale;
}

/** getStaticPaths helper: one entry per locale. */
export function localePaths() {
  return locales.map((locale) => ({ params: { locale: localeParam(locale) }, props: { locale } }));
}

export function toLocale(param: string | undefined): Locale {
  return param === 'ar' ? 'ar' : 'en';
}

/** Build an internal href for a locale. `path` is the English path ("/accommodation"). */
export function href(locale: Locale, path = '/'): string {
  const clean = path === '/' ? '' : path;
  if (locale === defaultLocale) return clean || '/';
  return `/${locale}${clean}`;
}

/** Strip the locale prefix from a pathname, returning the English path. */
export function basePath(pathname: string): string {
  const p = pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  if (p === '/ar') return '/';
  return p.startsWith('/ar/') ? p.slice(3) : p;
}

export function t(value: L | undefined, locale: Locale): string {
  if (!value) return '';
  return value[locale] ?? value.en;
}

export function tl(value: LList | undefined, locale: Locale): string[] {
  if (!value) return [];
  return value[locale] ?? value.en;
}

/** Locale-aware number formatting (Arabic uses Western digits here for consistency with phone numbers and sizes). */
export function num(n: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB').format(n);
}
