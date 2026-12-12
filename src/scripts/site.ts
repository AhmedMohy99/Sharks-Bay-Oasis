// Site-wide behaviour, loaded once per page as a deferred module.
import { initClickTracking, track } from './analytics';
import { initTracker } from './tracker';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Header: solid after scrolling, tucks away on scroll down ---------- */
function initHeader() {
  const header = document.querySelector<HTMLElement>('[data-header]');
  const bar = document.querySelector<HTMLElement>('[data-mobile-bar]');
  if (!header) return;
  let last = scrollY;
  let ticking = false;
  const footer = document.querySelector('.site-footer');
  let footerVisible = false;
  if (footer && bar) {
    new IntersectionObserver(([e]) => { footerVisible = e.isIntersecting; update(); }).observe(footer);
  }
  function update() {
    const y = scrollY;
    header!.classList.toggle('is-solid', y > 40);
    const goingDown = y > last && y > 400;
    const menuOpen = header!.querySelector('.has-panel.open');
    header!.classList.toggle('is-hidden', goingDown && !menuOpen);
    bar?.classList.toggle('is-visible', y > innerHeight * 0.6 && !footerVisible);
    last = y;
    ticking = false;
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();
}

/* ---------- Desktop dropdowns: hover for mouse, button for keyboard/touch ---------- */
function initDropdowns() {
  const items = document.querySelectorAll<HTMLElement>('[data-dropdown]');
  const closeAll = (except?: Element) => items.forEach((i) => {
    if (i === except) return;
    i.classList.remove('open');
    i.querySelector('.panel-toggle')?.setAttribute('aria-expanded', 'false');
  });
  items.forEach((item) => {
    const btn = item.querySelector<HTMLButtonElement>('.panel-toggle')!;
    btn.addEventListener('click', () => {
      const open = !item.classList.contains('open');
      closeAll(item);
      item.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
    });
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && item.classList.contains('open')) { closeAll(); btn.focus(); }
    });
    item.addEventListener('focusout', (e) => {
      if (!item.contains(e.relatedTarget as Node)) { item.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }
    });
  });
  document.addEventListener('click', (e) => { if (!(e.target as Element).closest('[data-dropdown]')) closeAll(); });
}

/* ---------- Mobile menu dialog with focus trap ---------- */
function initMenu() {
  const menu = document.querySelector<HTMLElement>('[data-menu]');
  const openBtn = document.querySelector<HTMLButtonElement>('[data-menu-open]');
  const closeBtn = menu?.querySelector<HTMLButtonElement>('[data-menu-close]');
  if (!menu || !openBtn || !closeBtn) return;
  const focusables = () => [...menu.querySelectorAll<HTMLElement>('a[href], button, summary')].filter((el) => el.offsetParent !== null);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
    if (e.key !== 'Tab') return;
    const f = focusables(); const first = f[0]; const lastEl = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
    else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
  };
  // iOS Safari ignores overflow:hidden on <html>, so pin <body> in place too.
  let lockedY = 0;
  const lock = (on: boolean) => {
    const b = document.body.style;
    if (on) { lockedY = scrollY; Object.assign(b, { position: 'fixed', top: `-${lockedY}px`, insetInline: '0', width: '100%' }); document.documentElement.style.overflow = 'hidden'; }
    else { Object.assign(b, { position: '', top: '', insetInline: '', width: '' }); document.documentElement.style.overflow = ''; scrollTo({ top: lockedY, behavior: 'instant' as ScrollBehavior }); }
  };
  function open() {
    menu!.hidden = false;
    requestAnimationFrame(() => menu!.classList.add('is-open'));
    openBtn!.setAttribute('aria-expanded', 'true');
    lock(true);
    document.addEventListener('keydown', onKey);
    closeBtn!.focus();
  }
  function close() {
    menu!.classList.remove('is-open');
    menu!.hidden = true;
    openBtn!.setAttribute('aria-expanded', 'false');
    lock(false);
    document.removeEventListener('keydown', onKey);
    openBtn!.focus();
  }
  openBtn.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  menu.addEventListener('click', (e) => { if ((e.target as Element).closest('a')) close(); });
  matchMedia('(min-width: 1180px)').addEventListener('change', (e) => { if (e.matches && !menu.hidden) close(); });
}

/* ---------- Scroll reveals ---------- */
function initReveals() {
  const els = document.querySelectorAll<HTMLElement>('[data-reveal]');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('is-in'));
    return;
  }
  // Mask reveals start fully clipped (clip-path inset 100%), and Chrome applies
  // a target's own clip-path when computing intersections — a fully clipped
  // element never intersects, so it would stay hidden for good. Watch its
  // (unclipped) parent instead and reveal the element when that comes into view.
  // `display: contents` wrappers have no box to intersect, so skip past them.
  const boxed = (el: HTMLElement): HTMLElement => {
    let p = el.parentElement;
    while (p && p !== document.body && getComputedStyle(p).display === 'contents') p = p.parentElement;
    return p ?? el;
  };
  const targets = new Map<Element, HTMLElement[]>();
  els.forEach((el) => {
    const watched = el.dataset.reveal === 'mask' ? boxed(el) : el;
    targets.set(watched, [...(targets.get(watched) ?? []), el]);
  });
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) {
      targets.get(e.target)?.forEach((el) => el.classList.add('is-in'));
      io.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.01 });
  targets.forEach((_, watched) => io.observe(watched));
}

/* ---------- Subtle parallax on [data-parallax] media (transform only) ---------- */
function initParallax() {
  if (reduceMotion) return;
  const els = [...document.querySelectorAll<HTMLElement>('[data-parallax]')];
  if (!els.length) return;
  const visible = new Set<HTMLElement>();
  const io = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting ? visible.add(e.target as HTMLElement) : visible.delete(e.target as HTMLElement)));
  els.forEach((el) => io.observe(el));
  let raf = 0;
  const frame = () => {
    raf = 0;
    for (const el of visible) {
      const r = el.getBoundingClientRect();
      const p = (r.top + r.height / 2 - innerHeight / 2) / innerHeight; // -1..1
      const strength = Number(el.dataset.parallax || 8);
      const target = el.firstElementChild as HTMLElement | null;
      if (target) target.style.transform = `translate3d(0, ${(-p * strength).toFixed(2)}%, 0) scale(1.12)`;
    }
  };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(frame); }, { passive: true });
  frame();
}

/* ---------- Rails: prev/next buttons scroll by one item; native swipe otherwise ---------- */
function initRails() {
  const rtl = document.documentElement.dir === 'rtl';
  document.querySelectorAll<HTMLButtonElement>('[data-rail-btn]').forEach((btn) => {
    const rail = document.getElementById(btn.getAttribute('aria-controls') || '');
    if (!rail) return;
    const dir = btn.dataset.railBtn === 'next' ? 1 : -1;
    const sync = () => {
      // scrollLeft is negative in RTL; compare magnitudes.
      const pos = Math.abs(rail.scrollLeft);
      const max = rail.scrollWidth - rail.clientWidth - 2;
      btn.disabled = dir < 0 ? pos <= 2 : pos >= max;
    };
    btn.addEventListener('click', () => {
      const item = rail.firstElementChild as HTMLElement | null;
      const by = (item?.getBoundingClientRect().width ?? rail.clientWidth * 0.8) + 12;
      rail.scrollBy({ left: by * dir * (rtl ? -1 : 1), behavior: reduceMotion ? 'auto' : 'smooth' });
    });
    rail.addEventListener('scroll', sync, { passive: true });
    addEventListener('resize', sync);
    sync();
  });
}

/* ---------- Language switch keeps the visitor's place in the page ---------- */
function initLangSwitch() {
  document.querySelectorAll<HTMLAnchorElement>('[data-lang-switch], .mm-lang').forEach((a) => {
    a.addEventListener('click', () => {
      try { sessionStorage.setItem('sbo-scroll', String(scrollY / Math.max(1, document.body.scrollHeight))); } catch { /* storage unavailable */ }
      track('language_switch', { item: a.hreflang });
    });
  });
  try {
    const s = sessionStorage.getItem('sbo-scroll');
    if (s) { sessionStorage.removeItem('sbo-scroll'); const ratio = Number(s); if (ratio > 0.02) scrollTo({ top: ratio * document.body.scrollHeight, behavior: 'instant' as ScrollBehavior }); }
  } catch { /* storage unavailable */ }
}

initHeader();
initDropdowns();
initMenu();
initReveals();
initParallax();
initRails();
initLangSwitch();
initClickTracking();
initTracker();
document.querySelector('[data-promo-close]')?.addEventListener('click', () => document.getElementById('cms-promo')?.setAttribute('hidden', ''));
if (document.body.dataset.pageType) track('page_type_view', { item: document.body.dataset.pageType });
