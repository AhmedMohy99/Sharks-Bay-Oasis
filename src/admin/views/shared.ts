import { apartments } from '../../content/accommodation';

export const APARTMENTS = apartments.map((a) => ({ slug: a.slug, name: a.name.en }));
export const aptName = (slug: string | null | undefined) =>
  !slug ? 'No preference' : APARTMENTS.find((a) => a.slug === slug)?.name ?? slug;

export const SOURCE_LABEL = (s: string | null | undefined) => (!s || s === 'unknown' ? 'Not recorded' : s);
