import { api, can, el, clear, loading, errorState, emptyState, barChart, shareBars, statusPill, fmtDay, fmtDateTime, pct, state, STATUS_LABEL } from '../core';
import { aptName } from './shared';

interface Stats {
  total: number; counts: Record<string, number>; conversion: number | null; openNow: Record<string, number>;
  byDay: { day: string; n: number }[]; byApartment: { k: string; n: number }[]; bySource: { k: string; n: number; confirmed: number }[];
}
interface Overview {
  reservations?: Stats; contacts?: Stats; range?: { from: string; to: string };
  followups?: { id: number; enquiry_id: number; body: string; due_at: number; ref: string; name: string }[];
  arrivals?: { id: number; ref: string; name: string; check_in: string; check_out: string; status: string; apartment: string | null }[];
  recent?: { id: number; ref: string; kind: string; name: string; status: string; check_in: string | null; created_at: number }[];
}

const kpi = (label: string, value: string | number, sub?: string, href?: string) =>
  el(href ? 'a' : 'div', { class: 'kpi', ...(href ? { href } : {}) }, el('span', { class: 'kpi-l' }, label), el('strong', { class: 'kpi-v' }, String(value)), sub ? el('span', { class: 'kpi-s' }, sub) : null);

export async function overviewView(host: HTMLElement) {
  loading(host);
  let d: Overview;
  try { d = await api<Overview>('GET', '/overview'); } catch (e) { return errorState(host, e, () => overviewView(host)); }
  clear(host);
  host.appendChild(el('div', { class: 'page-head' },
    el('div', {}, el('h1', {}, `Welcome, ${state.me!.user.name.split(' ')[0]}`),
      el('p', { class: 'muted' }, d.range ? `Last 30 days (${fmtDay(d.range.from)} – ${fmtDay(d.range.to)}), Cairo time.` : 'Your sections are in the menu.'))));

  if (!can('reservations.view') || !d.reservations) {
    host.appendChild(el('section', { class: 'card' }, el('h2', {}, 'Your sections'),
      el('ul', { class: 'list' }, [
        can('content.edit') && ['#/content', 'Website content', 'Edit text, photos, pages and site settings'],
        can('media.edit') && ['#/media', 'Media library', 'Upload and organise photos and videos'],
        can('analytics.view') && ['#/analytics', 'Visitor analytics', 'Visitors, sources, pages and conversions'],
        can('analytics.view') && ['#/sessions', 'Sessions & live visitors', 'Who is on the website now'],
        can('analytics.view') && ['#/reports', 'Reports', 'Funnels, forms, calls to action and CSV exports'],
      ].filter((x): x is string[] => Array.isArray(x)).map(([href, t, sub]) => el('li', {}, el('a', { href }, el('strong', {}, t), el('span', { class: 'muted' }, sub)))))));
    return;
  }
  const r = d.reservations, c = d.contacts!;
  const open = (r.openNow.new ?? 0) + (r.openNow.contacted ?? 0) + (r.openNow.pending ?? 0);
  host.appendChild(el('section', { class: 'kpis' },
    kpi('Reservation enquiries', r.total, 'last 30 days', '#/reservations'),
    kpi('Waiting for a reply', r.openNow.new ?? 0, 'status “New” (all time)', '#/reservations?status=new'),
    kpi('Open', open, 'new + contacted + pending', '#/reservations?status=open'),
    kpi('Confirmed', r.counts.confirmed + r.counts.completed, 'incl. completed, last 30 days', '#/reservations?status=confirmed'),
    kpi('Enquiry → confirmed', pct(r.conversion), r.total ? `${r.counts.confirmed + r.counts.completed} of ${r.total}` : 'no enquiries yet'),
    kpi('Customer enquiries', c.total, `${c.openNow.new ?? 0} new`, '#/enquiries')));

  const grid = el('div', { class: 'grid2' });
  host.appendChild(grid);
  grid.appendChild(el('section', { class: 'card' }, el('h2', {}, 'Reservation enquiries per day'),
    r.total ? barChart(r.byDay, d.range!.from, d.range!.to, 'Reservation enquiries per day') : emptyState('No reservation enquiries in the last 30 days')));
  grid.appendChild(el('section', { class: 'card' }, el('h2', {}, 'By status (last 30 days)'),
    r.total ? shareBars(Object.entries(r.counts).filter(([, n]) => n).map(([s, n]) => ({ label: STATUS_LABEL[s], n }))) : emptyState('No data yet')));

  grid.appendChild(el('section', { class: 'card' }, el('h2', {}, 'Upcoming arrivals (next 14 days)'),
    d.arrivals!.length
      ? el('ul', { class: 'list' }, d.arrivals!.map((a) => el('li', {}, el('a', { href: `#/reservations/${a.id}` },
        el('span', {}, el('strong', {}, a.name), el('span', { class: 'muted' }, ` · ${aptName(a.apartment)}`)),
        el('span', {}, `${fmtDay(a.check_in)} → ${fmtDay(a.check_out)} `, statusPill(a.status))))))
      : emptyState('No confirmed or pending arrivals in the next 14 days')));
  grid.appendChild(el('section', { class: 'card' }, el('h2', {}, 'Follow-ups'),
    d.followups!.length
      ? el('ul', { class: 'list' }, d.followups!.map((f) => el('li', { class: f.due_at < Date.now() ? 'overdue' : '' }, el('a', { href: `#/reservations/${f.enquiry_id}` },
        el('span', {}, el('strong', {}, f.ref), ` · ${f.name} — ${f.body}`), el('time', {}, (f.due_at < Date.now() ? 'Overdue · ' : 'Due ') + fmtDateTime(f.due_at))))))
      : emptyState('No open follow-ups')));

  host.appendChild(el('section', { class: 'card' }, el('h2', {}, 'Latest enquiries'),
    d.recent!.length
      ? el('ul', { class: 'list' }, d.recent!.map((e) => el('li', {}, el('a', { href: `#/${e.kind === 'contact' ? 'enquiries' : 'reservations'}/${e.id}` },
        el('span', {}, el('strong', {}, e.ref), ` · ${e.name}`, el('span', { class: 'muted' }, e.kind === 'contact' ? ' · contact' : e.check_in ? ` · arrives ${fmtDay(e.check_in)}` : '')),
        el('span', {}, statusPill(e.status), el('time', {}, ' ' + fmtDateTime(e.created_at)))))))
      : emptyState('No enquiries yet', 'Enquiries sent through the website’s reservation and contact forms will appear here.')));
}
