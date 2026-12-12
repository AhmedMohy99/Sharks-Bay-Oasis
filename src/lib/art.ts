// Responsive sources for art-directed full-bleed photos (see ArtPhoto.astro).
// Shared with Base.astro so hero images can be preloaded with exactly the
// same srcset/sizes the <picture> will pick from.
import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';
import { getPhoto } from './photos';

export interface ArtSpec {
  /** Landscape / desktop photo key. */
  wide: string;
  /** Portrait / phone photo key (defaults to `wide`). */
  tall?: string;
  /** Rendered height as a share of the viewport height (for `sizes`). */
  heightVh?: number;
}

export const PORTRAIT = '(max-aspect-ratio: 4/5)';
const WIDE_W = [640, 960, 1400, 1920, 2400, 3200];
const TALL_W = [640, 900, 1200, 1500, 1800, 2400];

async function srcset(src: ImageMetadata, widths: number[], format: 'avif' | 'webp') {
  const list = [...new Set([...widths.filter((w) => w < src.width), src.width])];
  const imgs = await Promise.all(list.map((w) => getImage({ src, width: w, format, quality: format === 'avif' ? 70 : 80 })));
  return imgs.map((im, i) => `${im.src} ${list[i]}w`).join(', ');
}

/** `sizes` reflect object-fit: cover — a 3:2 photo on a portrait phone renders ~1.5× the viewport height wide. */
async function sourceSet(key: string, widths: number[], heightVh: number) {
  const p = getPhoto(key);
  const ratio = p.src.width / p.src.height;
  // ×1.12: parallax wrappers scale the photo up by 12 % (PageHero `.ph-media`), so ask for that many pixels.
  return { photo: p, sizes: `max(112vw, ${Math.round(ratio * heightVh * 1.12)}vh)`, avif: await srcset(p.src, widths, 'avif'), webp: await srcset(p.src, widths, 'webp') };
}

export async function artSources({ wide, tall = wide, heightVh = 100 }: ArtSpec) {
  const W = await sourceSet(wide, WIDE_W, heightVh);
  const T = tall !== wide ? await sourceSet(tall, TALL_W, heightVh) : undefined;
  const fallback = await getImage({ src: W.photo.src, width: Math.min(1920, W.photo.src.width), format: 'jpg', quality: 80 });
  return { wide: W, tall: T, fallback: fallback.src };
}
