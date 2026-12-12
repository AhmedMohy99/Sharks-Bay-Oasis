// "A day by the Red Sea" homepage journey: the day indicator, chapter colour states and the
// journey analytics (chapter_view, accommodation_view, experience_view, history_view,
// resort_view). Events go through track(), so they are only recorded with the visitor's consent.
import { track } from './analytics';

export function initJourney() {
  const chapters = [...document.querySelectorAll<HTMLElement>('[data-chapter]')];
  if (!chapters.length) return;
  const nav = document.querySelector<HTMLElement>('[data-dayp]');
  const btn = nav?.querySelector<HTMLButtonElement>('[data-dayp-btn]');
  const list = nav?.querySelector<HTMLElement>('[data-dayp-list]');
  const links = new Map([...(nav?.querySelectorAll<HTMLAnchorElement>('[data-dayp-link]') ?? [])].map((a) => [a.dataset.daypLink!, a]));
  const seen = new Set<string>();
  let current = '';

  const setChapter = (id: string) => {
    if (id === current) return;
    current = id;
    document.documentElement.dataset.chapter = id;
    const a = links.get(id);
    if (nav && a) {
      nav.querySelector('[data-dayp-num]')!.textContent = a.dataset.num ?? '';
      nav.querySelector('[data-dayp-name]')!.textContent = a.dataset.name ?? '';
      const s = Number(a.dataset.sun ?? 0);
      nav.style.setProperty('--sun', String(s));
      const sun = nav.querySelector<SVGCircleElement>('.dayp-sun');
      // On the arc M4 32 A28 28 0 0 1 60 32 (centre 32,32, radius 28).
      const ang = Math.PI * (1 - s);
      sun?.setAttribute('cx', (32 + 28 * Math.cos(ang)).toFixed(2));
      sun?.setAttribute('cy', (32 - 28 * Math.sin(ang)).toFixed(2));
      nav.classList.toggle('is-night', id === 'after-dark' || id === 'before-dawn');
      links.forEach((l, k) => l.setAttribute('aria-current', String(k === id)));
    }
    if (!seen.has(id)) { seen.add(id); track('chapter_view', { item: id }); }
  };

  // The chapter crossing the middle band of the screen is the current one.
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) setChapter((e.target as HTMLElement).dataset.chapter!);
  }, { rootMargin: '-48% 0px -48% 0px' });
  chapters.forEach((c) => io.observe(c));

  // Show the indicator once the visitor has left the opening.
  if (nav) {
    const opening = document.getElementById('before-dawn');
    const show = () => nav.classList.toggle('is-on', !opening || opening.getBoundingClientRect().bottom < innerHeight * 0.5);
    addEventListener('scroll', show, { passive: true });
    show();
  }

  btn?.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    list!.hidden = !open;
    if (open) track('chapter_menu_open');
  });
  list?.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a');
    if (!a) return;
    btn?.setAttribute('aria-expanded', 'false');
    list.hidden = true;
    track('chapter_jump', { item: a.dataset.daypLink });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && list && !list.hidden) { list.hidden = true; btn?.setAttribute('aria-expanded', 'false'); btn?.focus(); } });
  document.addEventListener('click', (e) => { if (list && !list.hidden && !(e.target as Element).closest('[data-dayp]')) { list.hidden = true; btn?.setAttribute('aria-expanded', 'false'); } });

  // Content views: [data-view="accommodation_view" data-view-item="…"] once, when 35 % visible.
  const views = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) {
      const el = e.target as HTMLElement;
      track(el.dataset.view!, { item: el.dataset.viewItem });
      views.unobserve(el);
    }
  }, { threshold: 0.35 });
  document.querySelectorAll<HTMLElement>('[data-view]').forEach((el) => views.observe(el));
}
