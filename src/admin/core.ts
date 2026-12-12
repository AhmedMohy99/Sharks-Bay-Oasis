// Admin app core: API client, safe DOM builder, formatting, dialogs, toasts.
// Guest-supplied text is only ever inserted with textContent (never innerHTML).

export interface Me {
  user: { id: number; name: string; email: string; role: string; mustChange: boolean };
  perms: string[];
  csrf: string;
  unread: number;
}

export const state: { me: Me | null } = { me: null };
export const can = (p: string) => !!state.me?.perms.includes(p);

export class ApiError extends Error {
  constructor(public status: number, public code: string, public data: Record<string, unknown> = {}) { super(code); }
}

type Listener = (status: number, code: string) => void;
let onAuthLost: Listener = () => {};
export const setAuthLost = (fn: Listener) => { onAuthLost = fn; };

export async function api<T = Record<string, unknown>>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (method !== 'GET' && state.me) headers['x-csrf'] = state.me.csrf;
  let res: Response;
  try {
    res = await fetch('/api/admin' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, 'network');
  }
  let data: Record<string, unknown> = {};
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    const code = String(data.error ?? 'error');
    if (res.status === 401 || code === 'must_change_password') onAuthLost(res.status, code);
    throw new ApiError(res.status, code, data);
  }
  return data as T;
}

// ---- DOM ---------------------------------------------------------------------------

type Child = Node | string | number | null | undefined | false | Child[];
type Attrs = Record<string, string | number | boolean | null | undefined | EventListener | Record<string, string>>;

/** el('button', { class: 'btn', onclick: fn }, 'Save') — text children become text nodes. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'dataset' && typeof v === 'object') Object.assign(node.dataset, v);
    else if (k === 'class') node.className = String(v);
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, String(v));
  }
  append(node, children);
  return node;
}
export function append(node: Node, children: Child[]) {
  for (const c of children.flat(5 as 1) as Child[]) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}
export const clear = (node: Element) => { while (node.firstChild) node.firstChild.remove(); return node; };

const SVG_NS = 'http://www.w3.org/2000/svg';
export function svg(tag: string, attrs: Record<string, string | number> = {}, ...children: (SVGElement | string)[]) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  for (const c of children) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return n;
}

const ICONS: Record<string, string> = {
  overview: 'M3 13h8V3H3zm0 8h8v-6H3zm10 0h8V11h-8zm0-18v6h8V3z',
  reservations: 'M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V9h14zM7 11h5v5H7z',
  enquiries: 'M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4-8 5-8-5V6l8 5 8-5z',
  calendar: 'M7 10h5v5H7zm12-6h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V9h14z',
  users: 'M16 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm-8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm0 2c-2.3 0-7 1.2-7 3.5V19h14v-2.5C15 14.2 10.3 13 8 13zm8 0c-.3 0-.6 0-1 .1a4.2 4.2 0 0 1 2 3.4V19h6v-2.5c0-2.3-4.7-3.5-7-3.5z',
  audit: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zm2 16H8v-2h8zm0-4H8v-2h8zm-3-5V3.5L18.5 9z',
  settings: 'M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.9a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1L11 21h4l.4-2.9a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 3.5-3.5 3.5 3.5 0 0 1-3.5 3.5z',
  bell: 'M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6V11c0-3.1-1.6-5.6-4.5-6.3V4a1.5 1.5 0 0 0-3 0v.7C7.6 5.4 6 7.9 6 11v5l-2 2v1h16v-1z',
  menu: 'M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z',
  close: 'M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z',
  phone: 'M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.2 11.4 11.4 0 0 0 3.6.6 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.4 11.4 0 0 0 .6 3.6 1 1 0 0 1-.3 1z',
  mail: 'M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4-8 5-8-5V6l8 5 8-5z',
  chat: 'M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5 13.6c-.2.6-1.2 1.2-1.7 1.2s-1 .2-3.4-.7a11.6 11.6 0 0 1-4.5-4 5.2 5.2 0 0 1-1.1-2.7 3 3 0 0 1 .9-2.2 1 1 0 0 1 .7-.3h.5c.2 0 .4 0 .6.5l.8 2a.5.5 0 0 1 0 .5l-.4.6-.4.4c-.1.1-.3.3-.1.6a8.3 8.3 0 0 0 1.6 2 7.7 7.7 0 0 0 2.2 1.4c.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.7-.1l2 .9c.3.2.5.2.5.4a2.4 2.4 0 0 1 0 1.3z',
  download: 'M5 20h14v-2H5zM19 9h-4V3H9v6H5l7 7z',
  logout: 'M10 17v-3H3v-4h7V7l5 5zm9-14H12v2h7v14h-7v2h7a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z',
  chevron: 'M8.6 16.6 13.2 12 8.6 7.4 10 6l6 6-6 6z',
  content: 'M3 17.2V21h3.8l11-11-3.8-3.8zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.8 3.8z',
  media: 'M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2zM8.5 13.5l2.5 3 3.5-4.5 4.5 6H5z',
  analytics: 'M5 9.2h3V19H5zM10.6 5h2.8v14h-2.8zm5.6 8H19v6h-2.8z',
  journeys: 'M6 3a3 3 0 0 0-1 5.8V21h2v-5h6.5l-1.3 2.4L13.9 19l3-5.5-3-5.5-1.7.6 1.3 2.4H7V8.8A3 3 0 0 0 6 3zm12 13a3 3 0 1 0 3 3 3 3 0 0 0-3-3z',
  heatmap: 'M12 2C8 6.5 6 9.8 6 13a6 6 0 0 0 12 0c0-3.2-2-6.5-6-11zm0 17a3 3 0 0 1-3-3c0-1.5 1-3 3-5.5 2 2.5 3 4 3 5.5a3 3 0 0 1-3 3z',
  live: 'M12 8a4 4 0 1 0 4 4 4 4 0 0 0-4-4zM4.9 4.9 3.5 6.3a8 8 0 0 0 0 11.4l1.4-1.4a6 6 0 0 1 0-8.6zm14.2 0-1.4 1.4a6 6 0 0 1 0 8.6l1.4 1.4a8 8 0 0 0 0-11.4z',
  reports: 'M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zM9 17H7v-7h2zm4 0h-2V7h2zm4 0h-2v-4h2z',
  upload: 'M5 20h14v-2H5zM9 16h6v-6h4l-7-7-7 7h4z',
  folder: 'M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8z',
  search: 'M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 14 15.5l.3.3v.8l5 5 1.5-1.5zm-6 0A4.5 4.5 0 1 1 14 9.5 4.5 4.5 0 0 1 9.5 14z',
};
export function icon(name: keyof typeof ICONS | string, size = 18) {
  return svg('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', class: 'ic' }, svg('path', { d: ICONS[name] ?? '' }));
}

// ---- formatting (all display in Cairo time) ------------------------------------------

export const TZ = 'Africa/Cairo';
const dt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const dOnly = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
export const fmtDateTime = (ms: unknown) => (ms ? dt.format(new Date(Number(ms))) : '—');
/** A calendar date string (YYYY-MM-DD) shown as e.g. "Fri, 14 Nov 2026". */
export const fmtDay = (d: unknown) => (typeof d === 'string' && d ? dOnly.format(new Date(d + 'T00:00:00Z')) : '—');
export const cairoToday = (shift = 0) => dayFmt.format(new Date(Date.now() + shift * 86_400_000));
export const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
export function ago(ms: number) {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24); return d < 30 ? `${d} d ago` : fmtDateTime(ms);
}
export const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`);
export const num = (v: number) => new Intl.NumberFormat('en-GB').format(v);

export const STATUS_LABEL: Record<string, string> = {
  new: 'New', contacted: 'Contacted', pending: 'Pending confirmation', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled', rejected: 'Rejected',
};
export const statusPill = (s: string) => el('span', { class: `pill st-${s}` }, STATUS_LABEL[s] ?? s);

export const ROLE_LABEL: Record<string, string> = {
  super_admin: 'Super Admin', website_manager: 'Website Manager', reservation_manager: 'Reservation Manager', analytics_viewer: 'Analytics Viewer',
};

// ---- feedback ----------------------------------------------------------------------------

export function toast(msg: string, kind: 'ok' | 'err' = 'ok') {
  const host = document.getElementById('toasts')!;
  const t = el('div', { class: `toast ${kind}`, role: kind === 'err' ? 'alert' : 'status' }, msg);
  host.appendChild(t);
  setTimeout(() => t.classList.add('out'), 3800);
  setTimeout(() => t.remove(), 4300);
}

const ERRORS: Record<string, string> = {
  network: 'Could not reach the server. Check your connection and try again.',
  stale: 'Someone else changed this record. It has been reloaded — please repeat your change.',
  invalid_transition: 'That status change is not allowed from the current status.',
  forbidden: 'Your role does not allow this action.',
  csrf: 'Your session security token expired. Reload the page and try again.',
  locked: 'Too many failed sign-in attempts. Try again in 15 minutes.',
  invalid_credentials: 'Email or password is incorrect.',
  weak_password: 'Password must be at least 12 characters and mix letters with numbers or symbols, and must not contain your email name.',
  wrong_password: 'Your current password is incorrect.',
  email_taken: 'An account with this email already exists.',
  last_super_admin: 'There must always be at least one active Super Admin.',
  cannot_change_self: 'You cannot deactivate yourself or change your own role.',
  media_in_use: 'This file is used on the website. Replace it on those pages first, or use “Replace file” instead.',
  nothing_to_publish: 'There are no unpublished changes.',
  too_large: 'The file is too large (maximum 25 MB).',
  unsupported_type: 'This file type is not supported. Use JPEG, PNG, WebP, AVIF, GIF, MP4 or WebM.',
  rate_limited: 'Too many requests. Wait a minute and try again.',
  invalid: 'Some of the values are not valid.',
  not_found: 'This item no longer exists.',
  server_error: 'Something went wrong on the server. Please try again.',
  not_configured: 'The admin database is not connected on this deployment.',
};
export const errText = (e: unknown) =>
  e instanceof ApiError ? ERRORS[e.code] ?? `Request failed (${e.code}).` : 'Unexpected error.';
export const fail = (e: unknown) => toast(errText(e), 'err');

/** Modal dialog using <dialog>. Resolves with the form's values, or null when cancelled. */
export function dialog(opts: { title: string; body: Child; confirm: string; danger?: boolean; onSubmit?: (form: HTMLFormElement) => Promise<unknown> | unknown }): Promise<boolean> {
  return new Promise((resolve) => {
    const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const submit = el('button', { class: `btn ${opts.danger ? 'danger' : 'primary'}`, type: 'submit' }, opts.confirm);
    const form = el('form', { class: 'dlg-body', method: 'dialog' },
      el('h2', {}, opts.title), opts.body, err,
      el('div', { class: 'dlg-actions' }, el('button', { class: 'btn ghost', type: 'button', onclick: () => { d.close(); } }, 'Cancel'), submit));
    const d = el('dialog', { class: 'dlg' }, form);
    let done = false;
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      err.hidden = true;
      submit.disabled = true;
      try {
        await opts.onSubmit?.(form);
        done = true;
        d.close();
      } catch (e) {
        err.textContent = errText(e);
        err.hidden = false;
      } finally {
        submit.disabled = false;
      }
    });
    d.addEventListener('close', () => { d.remove(); resolve(done); });
    document.body.appendChild(d);
    d.showModal();
  });
}

export const confirmDialog = (title: string, text: string, confirm: string, danger = false) =>
  dialog({ title, body: el('p', {}, text), confirm, danger });

export function field(label: string, input: HTMLElement, hint?: string) {
  return el('label', { class: 'field' }, el('span', { class: 'lbl' }, label), input, hint ? el('span', { class: 'hint' }, hint) : null);
}

export const formValues = (form: HTMLFormElement) => Object.fromEntries(new FormData(form).entries()) as Record<string, string>;

export function loading(host: Element, text = 'Loading…') {
  clear(host).appendChild(el('div', { class: 'state' }, el('span', { class: 'spinner', 'aria-hidden': 'true' }), text));
}
export function emptyState(title: string, text?: string) {
  return el('div', { class: 'state empty' }, el('strong', {}, title), text ? el('p', {}, text) : null);
}
export function errorState(host: Element, e: unknown, retry?: () => void) {
  clear(host).appendChild(el('div', { class: 'state error' }, el('strong', {}, 'Could not load this page'), el('p', {}, errText(e)),
    retry ? el('button', { class: 'btn', onclick: retry }, 'Try again') : null));
}

// ---- tiny charts (SVG, no dependencies) --------------------------------------------------

/** Daily bar chart over a full date range (missing days are zero). */
export function barChart(series: { day: string; n: number }[], from: string, to: string, label: string) {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  const map = new Map(series.map((s) => [s.day, s.n]));
  const vals = days.map((d) => map.get(d) ?? 0);
  const max = Math.max(1, ...vals);
  const W = 600, H = 140, gap = 2, bw = Math.max(2, (W - gap * days.length) / days.length);
  const g = svg('g');
  vals.forEach((v, i) => {
    const h = (v / max) * (H - 20);
    const r = svg('rect', { x: (i * (bw + gap)).toFixed(1), y: (H - h).toFixed(1), width: bw.toFixed(1), height: Math.max(v ? 2 : 0, h).toFixed(1), rx: 2, class: 'bar' });
    r.appendChild(svg('title', {}, `${fmtDay(days[i])}: ${v}`));
    g.appendChild(r);
  });
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `${label}: ${vals.reduce((a, b) => a + b, 0)} in total, peak ${max} per day` }, g);
  return el('figure', { class: 'chart-wrap' }, chart, el('figcaption', {}, el('span', {}, fmtDay(from)), el('span', {}, `max ${max}/day`), el('span', {}, fmtDay(to))));
}

/** Horizontal share bars: [{label, n}] */
export function shareBars(rows: { label: string; n: number; extra?: string }[]) {
  const total = rows.reduce((a, r) => a + r.n, 0) || 1;
  return el('ul', { class: 'share' }, rows.map((r) => el('li', {},
    el('span', { class: 'share-l' }, r.label),
    el('span', { class: 'share-bar' }, el('span', { style: `width:${((r.n / total) * 100).toFixed(1)}%` })),
    el('span', { class: 'share-n' }, `${r.n}${r.extra ? ' · ' + r.extra : ''}`))));
}
