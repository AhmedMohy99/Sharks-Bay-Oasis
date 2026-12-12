// Photo registry. Every image in src/assets/photos is addressable by its path
// without extension, e.g. "resort/pool-bridge-sea". Astro generates AVIF/WebP
// variants at build time, so originals stay untouched in the repository.
import type { ImageMetadata } from 'astro';
import { photoMeta } from '../content/photos';

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/photos/**/*.{jpg,jpeg,png,webp}', { eager: true });

const registry = new Map<string, ImageMetadata>();
for (const [path, mod] of Object.entries(files)) {
  const key = path.replace('../assets/photos/', '').replace(/\.(jpe?g|png|webp)$/i, '');
  registry.set(key, mod.default);
}

export function getPhoto(key: string) {
  // Always render from the high-resolution master when one exists (scripts/enhance-photos.mjs).
  // The upscaled "hd/" masters were removed (they added no real detail), so "hd/<key>" falls back to the photo itself.
  const base = key.replace(/^hd\//, '');
  const src = registry.get(`hd/${base}`) ?? registry.get(base);
  if (!src) throw new Error(`Unknown photo "${key}". Add it to src/assets/photos.`);
  // "hd/<key>" masters (scripts/enhance-photos.mjs) share the original's alt text and focus.
  const meta = photoMeta[key] ?? photoMeta[key.replace(/^hd\//, '')];
  if (!meta) throw new Error(`Photo "${key}" has no alt text in src/content/photos.ts.`);
  return { key, src, ...meta };
}

/** The 2× master of a photo when one exists. getPhoto() already prefers it; kept for explicit call sites. */
export function hd(key: string) {
  return registry.has(`hd/${key}`) ? `hd/${key}` : key;
}

export function photosIn(folder: string) {
  return [...registry.keys()].filter((k) => k.startsWith(folder + '/')).sort().map((k) => getPhoto(k));
}

export function allPhotoKeys() {
  return [...registry.keys()];
}
