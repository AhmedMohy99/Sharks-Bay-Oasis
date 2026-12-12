// First-party visitor analytics (Admin → Visitor analytics, journeys, heatmaps).
// Runs only after the visitor chooses "Allow" in the consent banner; the choice can be changed
// any time from "Privacy settings" in the footer, and withdrawing deletes what was recorded.
// Records: page views, where on the page people click (element + position), how far they
// scroll, time spent, and form progress (viewed / started / sent). Never form values,
// keystrokes, or anything typed. Ids are random and kept only in this browser.

const CONSENT = 'sbo_consent', VID = 'sbo_vid', SID = 'sbo_sid';
const SESSION_GAP = 30 * 60_000; // must match Admin → Settings (the server has the final say)
type Ev = Record<string, string | number | null | undefined> & { k: string; p: string; t: number };

const store = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* storage blocked */ } },
};
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 24);
const embedded = (() => { try { return window.top !== window; } catch { return true; } })();
const path = () => location.pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/';
const docH = () => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight, 1);

let active = false, vid = '', sid = '', newSession = false;
let queue: Ev[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

export const consent = () => store.get(CONSENT) as 'granted' | 'denied' | null;
/** Ids for linking an enquiry to this visit (only when analytics is allowed). */
export const analyticsIds = () => (active ? { s: sid, v: vid } : null);

function session() {
  vid = store.get(VID) ?? '';
  if (!/^[a-z0-9]{16,32}$/.test(vid)) { vid = rid(); store.set(VID, vid); }
  let s: { id: string; last: number } | null = null;
  try { s = JSON.parse(store.get(SID) ?? 'null'); } catch { /* new session */ }
  newSession = !s || Date.now() - s.last > SESSION_GAP || !/^[a-z0-9]{16,32}$/.test(s.id);
  sid = newSession ? rid() : s!.id;
  touch();
}
const touch = () => store.set(SID, JSON.stringify({ id: sid, last: Date.now() }));

function push(e: Omit<Ev, 't' | 'p'> & { p?: string }) {
  if (!active) return;
  queue.push({ p: path(), t: Date.now(), ...e } as Ev);
  touch();
  if (queue.length >= 20) flush(); else { clearTimeout(timer); timer = setTimeout(flush, 4000); }
}

function payload(events: Ev[]) {
  const body: Record<string, unknown> = { v: vid, s: sid, t: Date.now(), vw: innerWidth, e: events };
  if (newSession) {
    const q = new URLSearchParams(location.search);
    const u: Record<string, string> = {};
    for (const k of ['source', 'medium', 'campaign', 'content', 'term']) { const v = q.get('utm_' + k); if (v) u[k] = v.slice(0, 80); }
    body.m = { r: document.referrer, u, l: path() };
  }
  return JSON.stringify(body);
}

function flush(beacon = false) {
  clearTimeout(timer);
  if (!active || !queue.length) return;
  const events = queue.splice(0, 60);
  const body = payload(events);
  if (beacon && navigator.sendBeacon?.('/api/collect', new Blob([body], { type: 'text/plain' }))) { newSession = false; return; }
  fetch('/api/collect', { method: 'POST', headers: { 'content-type': 'text/plain' }, body, keepalive: true, credentials: 'same-origin' })
    .then((r) => r.json()).then((r: { s?: string }) => {
      newSession = false;
      if (r.s && r.s !== sid && /^[a-z0-9]{16,32}$/.test(r.s)) { sid = r.s; touch(); } // the server started a new session
    }).catch(() => { /* analytics must never affect the visitor */ });
  if (queue.length) flush(beacon);
}

// ---- measurements --------------------------------------------------------------------------

let maxScroll = 0, milestones = new Set<number>();
let visibleSince = document.visibilityState === 'visible' ? Date.now() : 0, engaged = 0;
const takeEngaged = () => {
  if (visibleSince) { engaged += Date.now() - visibleSince; visibleSince = document.visibilityState === 'visible' ? Date.now() : 0; }
  const d = engaged; engaged = 0; return d;
};

function onScroll() {
  const pct = Math.min(100, Math.round(((scrollY + innerHeight) / docH()) * 100));
  if (pct > maxScroll) maxScroll = pct;
  for (const m of [25, 50, 75, 90]) if (pct >= m && !milestones.has(m)) { milestones.add(m); push({ k: 'scroll', l: String(m) }); }
}

const KEY_ATTRS = ['data-cms', 'data-cms-img', 'data-cms-link', 'data-cms-item', 'data-cms-section'];
function onClick(ev: MouseEvent) {
  const target = ev.target as Element | null;
  if (!target?.closest) return;
  const el = target.closest<HTMLElement>(KEY_ATTRS.map((a) => `[${a}]`).join(',') + ',[id]');
  const tracked = target.closest<HTMLElement>('[data-track]');
  const r = el?.getBoundingClientRect();
  const key = el ? (KEY_ATTRS.map((a) => el.getAttribute(a)).find(Boolean) ?? (el.id ? '#' + el.id : null)) : null;
  push({
    k: 'click',
    el: key && /^[#A-Za-z0-9~_-]{1,60}$/.test(key) ? key.replace('#', '_') : null,
    ex: r && r.width ? (ev.clientX - r.left) / r.width : null,
    ey: r && r.height ? (ev.clientY - r.top) / r.height : null,
    x: (ev.clientX + scrollX) / Math.max(document.documentElement.scrollWidth, 1),
    y: (ev.clientY + scrollY) / docH(),
    h: docH(),
    l: tracked?.dataset.track ?? null,
    i: (tracked?.dataset.trackItem ?? tracked?.dataset.trackLocation ?? '').replace(/[^a-z0-9_.:-]/gi, '').slice(0, 40) || null,
  });
  if (tracked?.dataset.track === 'booking_cta' || target.closest('a[href^="tel:"], a[href^="mailto:"], a[href*="wa.me/"]')) flush();
}

function onHide() {
  if (!active) return;
  push({ k: 'ping', d: takeEngaged() });
  flush(true);
}
function onLeave() {
  if (!active) return;
  push({ k: 'leave', d: takeEngaged(), sc: maxScroll, h: docH() });
  flush(true);
}

/** Non-click events from the site (form progress, gallery, video). */
export function firstParty(event: string, params: Record<string, string | number | undefined> = {}) {
  const map: Record<string, string> = {
    reservation_form_start: 'form_start', contact_form_start: 'form_start',
    reservation_form_submit: 'form_submit', contact_form_submit: 'form_submit', enquiry_form_error: 'form_error',
  };
  // Homepage journey events (src/scripts/dawn.ts, src/scripts/journey.ts). Clicks with
  // data-track (hero_cta, booking_cta, gallery_interaction) are already recorded by onClick.
  const JOURNEY = ['gallery_open', 'intro_start', 'intro_complete', 'intro_skip', 'chapter_view', 'chapter_jump', 'chapter_menu_open', 'accommodation_view', 'experience_view', 'history_view', 'resort_view'];
  const label = map[event] ?? (JOURNEY.includes(event) ? event : null);
  if (!label) return; // clicks are recorded by onClick; page views by start()
  // Form events carry the form kind (matches form_view); never the apartment or anything typed.
  const kind = event.startsWith('reservation_') ? 'booking' : event.startsWith('contact_') ? 'contact' : params.item === 'booking' || params.item === 'contact' ? params.item : null;
  push({ k: 'track', l: label, i: label.startsWith('form_') ? kind : String(params.item ?? '').replace(/[^a-z0-9_.:-]/gi, '').slice(0, 40) || null });
}

function start() {
  if (active || embedded) return;
  active = true;
  session();
  push({ k: 'pageview', h: docH() });
  addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('click', onClick, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') onHide(); else visibleSince = Date.now();
  });
  addEventListener('pagehide', onLeave);
  setInterval(() => { if (document.visibilityState === 'visible') { push({ k: 'ping', d: takeEngaged() }); } }, 60_000);
  const form = document.querySelector('[data-enquiry]');
  if (form && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { push({ k: 'track', l: 'form_view', i: (form as HTMLElement).dataset.kind ?? null }); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(form);
  }
  onScroll();
}

function stop(forget: boolean) {
  queue = [];
  if (forget && vid) {
    const body = JSON.stringify({ v: vid, forget: true });
    fetch('/api/collect', { method: 'POST', headers: { 'content-type': 'text/plain' }, body, keepalive: true }).catch(() => {});
  }
  active = false;
  store.del(VID); store.del(SID);
  removeEventListener('scroll', onScroll);
  document.removeEventListener('click', onClick, { capture: true });
  removeEventListener('pagehide', onLeave);
}

// ---- consent banner -----------------------------------------------------------------------

const TEXT = {
  en: { title: 'Help us improve this website', body: 'May we record anonymous visit statistics (pages viewed, clicks and scrolling) on this site? No advertising, no third parties, and nothing you type in forms.', allow: 'Allow', deny: 'No thanks', more: 'Privacy policy', saved: 'Saved.' },
  ar: { title: 'ساعدنا في تحسين هذا الموقع', body: 'هل تسمح لنا بتسجيل إحصاءات زيارة مجهولة الهوية (الصفحات التي تمت مشاهدتها والنقرات والتمرير) على هذا الموقع؟ لا إعلانات ولا أطراف ثالثة ولا أي شيء تكتبه في النماذج.', allow: 'موافق', deny: 'لا، شكرًا', more: 'سياسة الخصوصية', saved: 'تم الحفظ.' },
};

function banner() {
  document.querySelector('section.consent[role=dialog]')?.remove();
  const ar = document.documentElement.lang === 'ar';
  const t = ar ? TEXT.ar : TEXT.en;
  const box = document.createElement('section');
  box.className = 'consent';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', t.title);
  const h = document.createElement('p'); h.className = 'consent-title'; h.textContent = t.title;
  const p = document.createElement('p'); p.className = 'consent-body'; p.textContent = t.body + ' ';
  const a = document.createElement('a'); a.href = ar ? '/ar/privacy' : '/privacy'; a.textContent = t.more; p.appendChild(a);
  const row = document.createElement('div'); row.className = 'consent-actions';
  const mk = (label: string, cls: string, choice: 'granted' | 'denied') => {
    const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = label;
    b.setAttribute('aria-pressed', String(consent() === choice));
    b.addEventListener('click', () => choose(choice, box));
    return b;
  };
  row.append(mk(t.deny, 'btn ghost', 'denied'), mk(t.allow, 'btn', 'granted'));
  box.append(h, p, row);
  document.body.appendChild(box);
}

function choose(choice: 'granted' | 'denied', box?: HTMLElement) {
  const before = consent();
  store.set(CONSENT, choice);
  box?.remove();
  if (choice === 'granted') start();
  else if (before === 'granted' || active) stop(true);
}

export function initTracker() {
  if (embedded) return; // admin previews and heatmaps
  document.addEventListener('click', (e) => {
    if ((e.target as Element | null)?.closest?.('[data-consent-settings]')) { e.preventDefault(); banner(); }
  });
  const c = consent();
  const gpc = (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
  if (c === 'granted') start();
  else if (!c && !gpc) {
    const show = () => setTimeout(banner, 1200);
    if (document.readyState === 'complete') show(); else addEventListener('load', show, { once: true });
  }
}
