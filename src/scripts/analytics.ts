// Privacy-conscious event tracking. Sends only event names and non-personal
// context (where on the page, which apartment). Form field values are never sent.
// If no analytics provider is configured, events are dropped silently, and any
// provider error is swallowed so tracking can never break the site.

import { firstParty } from './tracker';

type Params = Record<string, string | number | undefined>;

declare global {
  interface Window { gtag?: (...args: unknown[]) => void; dataLayer?: unknown[] }
}

export function track(event: string, params: Params = {}) {
  try {
    const clean: Params = { page_locale: document.documentElement.lang };
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') clean[k] = v;
    if (typeof window.gtag === 'function') window.gtag('event', event, clean);
    firstParty(event, params); // no-op unless the visitor allowed analytics
    if (import.meta.env.DEV) console.debug('[track]', event, clean);
  } catch {
    /* analytics must never affect the visitor */
  }
}

/** Delegated click tracking for any element with data-track="event_name". */
export function initClickTracking() {
  document.addEventListener('click', (e) => {
    const el = (e.target as Element | null)?.closest<HTMLElement>('[data-track]');
    if (!el) return;
    track(el.dataset.track!, {
      location: el.dataset.trackLocation,
      item: el.dataset.trackItem,
    });
  }, { passive: true });
}
