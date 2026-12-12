// Admin single-page app: sign-in, shell (sidebar + top bar), hash routing.
import { api, ApiError, state, can, el, clear, icon, setAuthLost, fail, toast, errText, field, ago, ROLE_LABEL, type Me } from './core';
import { overviewView } from './views/overview';
import { enquiryListView, enquiryDetailView, calendarView } from './views/enquiries';
import { usersView, auditView, settingsView, accountView } from './views/admin';
import { analyticsView, pagesView, sourcesView, journeysView, journeyDetailView, sessionsView, heatmapsView, reportsView } from './views/analytics';
import { mediaView } from './views/media';
import { contentView } from './views/content';

const root = document.getElementById('app')!;

interface NavItem { id: string; label: string; icon: string; perm?: string; any?: string[] }
const NAV: { group: string; items: NavItem[] }[] = [
  { group: '', items: [{ id: 'overview', label: 'Overview', icon: 'overview' }] },
  { group: 'Guests', items: [
    { id: 'reservations', label: 'Reservations', icon: 'reservations', perm: 'reservations.view' },
    { id: 'calendar', label: 'Calendar', icon: 'calendar', perm: 'reservations.view' },
    { id: 'enquiries', label: 'Customer enquiries', icon: 'enquiries', perm: 'reservations.view' },
  ] },
  { group: 'Website', items: [
    { id: 'content', label: 'Website content', icon: 'content', perm: 'content.edit' },
    { id: 'media', label: 'Media library', icon: 'media', perm: 'media.edit' },
  ] },
  { group: 'Analytics & reports', items: [
    { id: 'analytics', label: 'Visitor analytics', icon: 'analytics', perm: 'analytics.view' },
    { id: 'journeys', label: 'User journeys', icon: 'journeys', perm: 'analytics.view' },
    { id: 'heatmaps', label: 'Heatmaps', icon: 'heatmap', perm: 'analytics.view' },
    { id: 'sessions', label: 'Sessions & live visitors', icon: 'live', perm: 'analytics.view' },
    { id: 'reports', label: 'Reports', icon: 'reports', perm: 'analytics.view' },
  ] },
  { group: 'Administration', items: [
    { id: 'users', label: 'Admin users & permissions', icon: 'users', perm: 'users.manage' },
    { id: 'audit', label: 'Activity & audit log', icon: 'audit', perm: 'audit.view' },
    { id: 'settings', label: 'Settings', icon: 'settings', perm: 'settings.manage' },
  ] },
];

// ---- sign-in -------------------------------------------------------------------------

function loginScreen(message?: string) {
  // Password only signs in to the shared staff account; personal accounts add their email.
  const email = el('input', { type: 'email', name: 'email', autocomplete: 'username', maxlength: 254 });
  const emailField = field('Email', email);
  emailField.hidden = true;
  const password = el('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true, maxlength: 200 });
  const err = el('p', { class: 'form-error', role: 'alert', hidden: !message }, message ?? '');
  const btn = el('button', { class: 'btn primary block', type: 'submit' }, 'Sign in');
  const toggle = el('button', { class: 'btn ghost small', type: 'button', onclick: () => {
    emailField.hidden = !emailField.hidden;
    toggle.textContent = emailField.hidden ? 'Sign in with a personal account' : 'Sign in with the staff password';
    if (emailField.hidden) email.value = '';
    (emailField.hidden ? password : email).focus();
  } }, 'Sign in with a personal account');
  const form = el('form', { class: 'auth-card', novalidate: true },
    el('div', { class: 'auth-brand' }, brandMark(), el('div', {}, el('strong', {}, 'Shark’s Bay Oasis'), el('span', {}, 'Admin'))),
    el('h1', {}, 'Sign in'),
    emailField, field('Password', password), err, btn, toggle,
    el('p', { class: 'muted small' }, 'For hotel staff only. Every sign-in is recorded.'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    if (!password.value || (!emailField.hidden && !email.value)) { err.textContent = emailField.hidden ? 'Enter the password.' : 'Enter your email and password.'; err.hidden = false; return; }
    btn.disabled = true; btn.textContent = 'Signing in…';
    try {
      await api('POST', '/login', emailField.hidden ? { password: password.value } : { email: email.value, password: password.value });
      password.value = '';
      await boot();
    } catch (ex) {
      err.textContent = errText(ex); err.hidden = false;
      btn.disabled = false; btn.textContent = 'Sign in';
      password.select();
    }
  });
  clear(root).appendChild(el('main', { class: 'auth' }, form));
  password.focus();
}

function brandMark() {
  const src = root.dataset.logo;
  return src ? el('img', { src, alt: '', width: 44, height: 42, class: 'brand-img' }) : el('span');
}

function mustChangeScreen() {
  const cur = el('input', { type: 'password', name: 'current', autocomplete: 'current-password', required: true });
  const next = el('input', { type: 'password', name: 'next', autocomplete: 'new-password', required: true, minlength: 12 });
  const again = el('input', { type: 'password', name: 'again', autocomplete: 'new-password', required: true });
  const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
  const form = el('form', { class: 'auth-card' },
    el('div', { class: 'auth-brand' }, brandMark(), el('div', {}, el('strong', {}, 'Shark’s Bay Oasis'), el('span', {}, 'Admin'))),
    el('h1', {}, 'Choose your own password'),
    el('p', { class: 'muted' }, 'You signed in with a temporary password. Choose a new one to continue.'),
    field('Temporary password', cur), field('New password', next, 'At least 12 characters, mixing letters with numbers or symbols.'), field('Repeat new password', again),
    err, el('button', { class: 'btn primary block', type: 'submit' }, 'Save and continue'),
    el('button', { class: 'btn ghost block', type: 'button', onclick: signOut }, 'Sign out'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    if (next.value !== again.value) { err.textContent = 'The new passwords do not match.'; err.hidden = false; return; }
    try {
      await api('POST', '/me/password', { current: cur.value, next: next.value });
      toast('Password changed.');
      await boot();
    } catch (ex) { err.textContent = errText(ex); err.hidden = false; }
  });
  clear(root).appendChild(el('main', { class: 'auth' }, form));
  cur.focus();
}

async function signOut() {
  try { await api('POST', '/logout'); } catch { /* the session may already be gone */ }
  state.me = null;
  location.hash = '';
  loginScreen();
}

// ---- shell -----------------------------------------------------------------------------

let main: HTMLElement;
let bell: HTMLButtonElement;
let sidebar: HTMLElement;

function shell() {
  const me = state.me!;
  const nav = el('nav', { class: 'nav', 'aria-label': 'Admin sections' },
    NAV.map((g) => {
      const items = g.items.filter((i) => !i.perm || can(i.perm));
      if (!items.length) return null;
      return el('div', { class: 'nav-group' }, g.group ? el('p', { class: 'nav-title' }, g.group) : null,
        items.map((i) => el('a', { href: `#/${i.id}`, class: 'nav-link', dataset: { nav: i.id } }, icon(i.icon), el('span', {}, i.label))));
    }));
  sidebar = el('aside', { class: 'sidebar', id: 'sidebar' },
    el('a', { class: 'side-brand', href: '#/overview' }, brandMark(), el('div', {}, el('strong', {}, 'Shark’s Bay Oasis'), el('span', {}, 'Admin'))),
    nav,
    el('div', { class: 'side-foot' },
      el('a', { href: '/', target: '_blank', rel: 'noopener', class: 'nav-link' }, el('span', {}, 'View website ↗'))));

  bell = el('button', { class: 'icon-btn bell', type: 'button', 'aria-label': 'Notifications', hidden: !can('reservations.view'), onclick: openNotifications }, icon('bell', 20));
  const userBtn = el('a', { class: 'user-chip', href: '#/account', title: 'Your account' },
    el('span', { class: 'avatar', 'aria-hidden': 'true' }, me.user.name.slice(0, 1).toUpperCase()),
    el('span', { class: 'user-meta' }, el('strong', {}, me.user.name), el('span', {}, ROLE_LABEL[me.user.role] ?? me.user.role)));
  const top = el('header', { class: 'topbar' },
    el('button', { class: 'icon-btn menu-btn', type: 'button', 'aria-label': 'Open menu', 'aria-controls': 'sidebar', onclick: () => document.body.classList.toggle('nav-open') }, icon('menu', 22)),
    el('div', { class: 'top-title', id: 'top-title' }),
    el('div', { class: 'top-actions' }, bell, userBtn,
      el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Sign out', title: 'Sign out', onclick: signOut }, icon('logout', 20))));
  main = el('main', { class: 'main', id: 'main', tabindex: -1 });
  clear(root).append(sidebar, el('div', { class: 'content' }, top, main), el('div', { class: 'scrim', onclick: () => document.body.classList.remove('nav-open') }));
  setUnread(me.unread);
}

function setUnread(n: number) {
  if (!bell) return;
  bell.dataset.count = n > 99 ? '99+' : String(n);
  bell.classList.toggle('has', n > 0);
  bell.setAttribute('aria-label', n ? `Notifications, ${n} unread` : 'Notifications');
}

async function openNotifications() {
  const panel = el('div', { class: 'notif-panel', role: 'dialog', 'aria-label': 'Notifications' }, el('p', { class: 'muted' }, 'Loading…'));
  const close = () => { panel.remove(); document.removeEventListener('click', outside, true); };
  const outside = (e: Event) => { if (!panel.contains(e.target as Node) && e.target !== bell && !bell.contains(e.target as Node)) close(); };
  document.querySelector('.notif-panel')?.remove();
  bell.after(panel);
  setTimeout(() => document.addEventListener('click', outside, true));
  try {
    const r = await api<{ items: { id: number; ts: number; text: string; enquiry_id: number | null; enquiry_kind: string | null }[]; seen: number }>('GET', '/notifications');
    clear(panel).append(el('h2', {}, 'Notifications'),
      r.items.length
        ? el('ul', {}, r.items.map((n) => el('li', { class: n.id > r.seen ? 'unread' : '' },
          el('a', { href: n.enquiry_id ? `#/${n.enquiry_kind === 'contact' ? 'enquiries' : 'reservations'}/${n.enquiry_id}` : '#/overview', onclick: close },
            el('span', {}, n.text), el('time', {}, ago(n.ts))))))
        : el('p', { class: 'muted' }, 'No notifications yet. New enquiries from the website appear here.'),
      el('p', { class: 'muted small' }, 'Email alerts are sent only when an email provider is configured (see Settings).'));
    if (r.items[0] && r.items[0].id > r.seen) {
      await api('POST', '/notifications/seen', { id: r.items[0].id });
      state.me!.unread = 0; setUnread(0);
    }
  } catch (e) { fail(e); close(); }
}

// ---- routing -------------------------------------------------------------------------------

type View = (host: HTMLElement, params: string[], query: URLSearchParams) => Promise<void> | void;
const ROUTES: [RegExp, View, string, string?][] = [
  [/^\/overview$/, overviewView, 'Overview'],
  [/^\/reservations$/, (h, _p, q) => enquiryListView(h, 'booking', q), 'Reservations', 'reservations.view'],
  [/^\/reservations\/(\d+)$/, (h, p) => enquiryDetailView(h, 'booking', Number(p[0])), 'Reservation', 'reservations.view'],
  [/^\/calendar$/, (h, _p, q) => calendarView(h, q), 'Reservation calendar', 'reservations.view'],
  [/^\/enquiries$/, (h, _p, q) => enquiryListView(h, 'contact', q), 'Customer enquiries', 'reservations.view'],
  [/^\/enquiries\/(\d+)$/, (h, p) => enquiryDetailView(h, 'contact', Number(p[0])), 'Customer enquiry', 'reservations.view'],
  [/^\/content$/, (h, _p, q) => contentView(h, q), 'Website content', 'content.edit'],
  [/^\/media$/, (h, _p, q) => mediaView(h, q), 'Media library', 'media.edit'],
  [/^\/analytics$/, (h, _p, q) => analyticsView(h, q), 'Visitor analytics', 'analytics.view'],
  [/^\/analytics\/pages$/, (h, _p, q) => pagesView(h, q), 'Pages', 'analytics.view'],
  [/^\/analytics\/sources$/, (h, _p, q) => sourcesView(h, q), 'Traffic sources', 'analytics.view'],
  [/^\/journeys$/, (h, _p, q) => journeysView(h, q), 'User journeys', 'analytics.view'],
  // Reservation staff may open journeys linked to an enquiry (checked by the server).
  [/^\/journeys\/([a-z0-9]{16,32})$/, (h, p) => journeyDetailView(h, p[0], 'journeys'), 'Visitor journey'],
  [/^\/heatmaps$/, (h, _p, q) => heatmapsView(h, q), 'Heatmaps', 'analytics.view'],
  [/^\/sessions$/, (h, _p, q) => sessionsView(h, q), 'Sessions & live visitors', 'analytics.view'],
  [/^\/sessions\/([a-z0-9]{16,32})$/, (h, p) => journeyDetailView(h, p[0], 'sessions'), 'Session', 'analytics.view'],
  [/^\/reports$/, (h, _p, q) => reportsView(h, q), 'Reports', 'analytics.view'],
  [/^\/users$/, usersView, 'Admin users & permissions', 'users.manage'],
  [/^\/audit$/, (h, _p, q) => auditView(h, q), 'Activity & audit log', 'audit.view'],
  [/^\/settings$/, settingsView, 'Settings', 'settings.manage'],
  [/^\/account$/, accountView, 'Your account'],
];

async function route() {
  if (!state.me || !main) return;
  const raw = location.hash.replace(/^#/, '') || '/overview';
  const [path, qs] = raw.split('?');
  const match = ROUTES.find(([re]) => re.test(path));
  document.body.classList.remove('nav-open');
  if (!match) { location.replace('#/overview'); return; }
  const [re, view, title, perm] = match;
  const top = document.getElementById('top-title')!;
  top.textContent = title;
  document.title = `${title} · Shark’s Bay Oasis Admin`;
  const section = path.split('/')[1];
  document.querySelectorAll<HTMLAnchorElement>('.nav-link[data-nav]').forEach((a) => a.toggleAttribute('aria-current', a.dataset.nav === section));
  if (perm && !can(perm)) {
    clear(main).appendChild(el('div', { class: 'state error' }, el('strong', {}, 'No access'), el('p', {}, 'Your role does not include this section. Ask a Super Admin if you need it.')));
    return;
  }
  const params = path.match(re)!.slice(1);
  clear(main);
  try {
    await view(main, params, new URLSearchParams(qs ?? ''));
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 401)) fail(e);
  }
  main.focus({ preventScroll: true });
}

async function boot() {
  try {
    state.me = await api<Me>('GET', '/me');
  } catch (e) {
    state.me = null;
    if (e instanceof ApiError && e.status === 401) return loginScreen();
    if (e instanceof ApiError && e.code === 'not_configured') return loginScreen('The admin database is not connected on this deployment.');
    return loginScreen(errText(e));
  }
  if (state.me.user.mustChange) return mustChangeScreen();
  shell();
  await route();
}

setAuthLost((_status, code) => {
  if (code === 'must_change_password') { mustChangeScreen(); return; }
  if (state.me) { state.me = null; loginScreen('Your session ended. Please sign in again.'); }
});
window.addEventListener('hashchange', route);
// Refresh the unread count every minute while the tab is visible.
setInterval(async () => {
  if (!state.me || document.hidden || !can('reservations.view')) return;
  try { const me = await api<Me>('GET', '/me'); state.me.unread = me.unread; setUnread(me.unread); } catch { /* handled by auth-lost */ }
}, 60_000);

boot();
