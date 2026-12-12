// Reservations & customer enquiries: list (filters, sort, pagination, CSV),
// detail (workflow, notes, assignment, contact log, follow-ups, history) and calendar.
import {
  api, ApiError, can, el, clear, icon, loading, errorState, emptyState, field, dialog, formValues, toast, fail,
  fmtDateTime, fmtDay, cairoToday, addDays, pct, statusPill, STATUS_LABEL, state, num,
} from '../core';
import { APARTMENTS, aptName, SOURCE_LABEL } from './shared';

type Kind = 'booking' | 'contact';
const base = (k: Kind) => (k === 'booking' ? 'reservations' : 'enquiries');
const STATUS_ORDER = ['new', 'contacted', 'pending', 'confirmed', 'completed', 'cancelled', 'rejected'];

interface Row {
  id: number; ref: string; status: string; name: string; email: string; phone: string | null; check_in: string | null; check_out: string | null;
  nights: number | null; adults: number | null; children: number | null; apartment: string | null; message: string | null;
  assigned_name: string | null; source: string | null; created_at: number; email_status: string;
}

const PRESETS: [string, string, () => [string, string] | null][] = [
  ['all', 'All time', () => null],
  ['today', 'Today', () => [cairoToday(), cairoToday()]],
  ['7', 'Last 7 days', () => [cairoToday(-6), cairoToday()]],
  ['30', 'Last 30 days', () => [cairoToday(-29), cairoToday()]],
  ['90', 'Last 90 days', () => [cairoToday(-89), cairoToday()]],
  ['next30', 'Next 30 days (stays)', () => [cairoToday(), cairoToday(30)]],
];

export async function enquiryListView(host: HTMLElement, kind: Kind, q: URLSearchParams) {
  const isBooking = kind === 'booking';
  const setQuery = (patch: Record<string, string | null>, resetPage = true) => {
    const n = new URLSearchParams(q);
    for (const [k, v] of Object.entries(patch)) (v === null || v === '' ? n.delete(k) : n.set(k, v));
    if (resetPage) n.delete('page');
    location.hash = `#/${base(kind)}${n.toString() ? '?' + n : ''}`;
  };

  // ---- header & KPIs
  const exportHref = `/api/admin/enquiries/export?kind=${kind}&${new URLSearchParams([...q].filter(([k]) => k !== 'page'))}`;
  host.appendChild(el('div', { class: 'page-head' },
    el('div', {}, el('h1', {}, isBooking ? 'Reservations' : 'Customer enquiries'),
      el('p', { class: 'muted' }, isBooking
        ? 'Reservation enquiries from the website. An enquiry is a request, not a confirmed booking, until you set it to Confirmed.'
        : 'General questions sent through the website’s contact form.')),
    el('div', { class: 'head-actions' },
      isBooking ? el('a', { class: 'btn', href: '#/calendar' }, icon('calendar'), 'Calendar') : null,
      can('reservations.export') ? el('a', { class: 'btn', href: exportHref, download: '', title: 'Download the filtered list as CSV (recorded in the audit log)' }, icon('download'), 'Export CSV') : null)));

  const kpis = el('section', { class: 'kpis compact' });
  host.appendChild(kpis);

  // ---- filters
  const search = el('input', { type: 'search', placeholder: 'Search name, email, phone or reference', value: q.get('q') ?? '', 'aria-label': 'Search' });
  let t: ReturnType<typeof setTimeout>;
  search.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => setQuery({ q: search.value.trim() }), 400); });
  const select = (name: string, label: string, options: [string, string][], value: string) => {
    const s = el('select', { 'aria-label': label }, options.map(([v, l]) => el('option', { value: v, selected: v === value }, l)));
    s.addEventListener('change', () => setQuery({ [name]: s.value }));
    return el('label', { class: 'filter' }, el('span', {}, label), s);
  };
  const dateField = q.get('dateField') === 'stay' ? 'stay' : 'created';
  const presetNow = PRESETS.find(([, , f]) => { const r = f(); return r ? r[0] === q.get('from') && r[1] === q.get('to') : !q.get('from') && !q.get('to'); })?.[0] ?? 'custom';
  const presetSel = el('select', { 'aria-label': 'Period' },
    PRESETS.map(([v, l]) => el('option', { value: v, selected: v === presetNow }, l)), el('option', { value: 'custom', selected: presetNow === 'custom' }, 'Custom range'));
  const from = el('input', { type: 'date', value: q.get('from') ?? '', 'aria-label': 'From' });
  const to = el('input', { type: 'date', value: q.get('to') ?? '', 'aria-label': 'To' });
  presetSel.addEventListener('change', () => {
    const p = PRESETS.find(([v]) => v === presetSel.value);
    if (!p) return; // custom: edit the dates
    const r = p[2]();
    setQuery({ from: r?.[0] ?? null, to: r?.[1] ?? null, ...(p[0] === 'next30' ? { dateField: 'stay' } : {}) });
  });
  const applyDates = () => { if (from.value && to.value && from.value > to.value) return toast('“From” must be before “To”.', 'err'); setQuery({ from: from.value, to: to.value }); };
  from.addEventListener('change', applyDates); to.addEventListener('change', applyDates);

  host.appendChild(el('section', { class: 'filters card' },
    el('div', { class: 'search' }, icon('search'), search),
    select('status', 'Status', [['', 'All statuses'], ['open', 'Open (new, contacted, pending)'], ...STATUS_ORDER.map((s) => [s, STATUS_LABEL[s]] as [string, string])], q.get('status') ?? ''),
    isBooking ? select('apartment', 'Apartment', [['', 'All apartments'], ...APARTMENTS.map((a) => [a.slug, a.name] as [string, string]), ['none', 'No preference']], q.get('apartment') ?? '') : null,
    select('assigned', 'Assigned', [['', 'Anyone'], [String(state.me!.user.id), 'Me'], ['none', 'Unassigned']], q.get('assigned') ?? ''),
    isBooking ? select('dateField', 'Dates are', [['created', 'Submission date'], ['stay', 'Stay dates']], dateField) : null,
    el('label', { class: 'filter' }, el('span', {}, 'Period'), presetSel),
    el('label', { class: 'filter' }, el('span', {}, 'From'), from),
    el('label', { class: 'filter' }, el('span', {}, 'To'), to),
    q.toString() ? el('a', { class: 'btn ghost small', href: `#/${base(kind)}` }, 'Clear filters') : null));

  const results = el('section', { class: 'card table-card' });
  host.appendChild(results);
  loading(results);

  const sort = q.get('sort') ?? 'created', dir = q.get('dir') === 'asc' ? 'asc' : 'desc';
  const params = new URLSearchParams(q); params.set('kind', kind);
  const statsParams = new URLSearchParams({ kind, from: q.get('from') ?? cairoToday(-29), to: q.get('to') ?? cairoToday() });
  try {
    const [list, stats] = await Promise.all([
      api<{ rows: Row[]; total: number; page: number; size: number }>('GET', `/enquiries?${params}`),
      api<{ total: number; counts: Record<string, number>; conversion: number | null; openNow: Record<string, number>; from: string; to: string }>('GET', `/enquiries/stats?${statsParams}`),
    ]);
    const won = stats.counts.confirmed + stats.counts.completed;
    clear(kpis).append(
      el('p', { class: 'kpis-cap muted' }, `Submitted ${fmtDay(stats.from)} – ${fmtDay(stats.to)}${!q.get('from') ? ' (last 30 days)' : ''}`),
      kpi('Total', stats.total), kpi('New', stats.counts.new), kpi('Contacted', stats.counts.contacted), kpi('Pending', stats.counts.pending),
      kpi('Confirmed', stats.counts.confirmed), kpi('Completed', stats.counts.completed), kpi('Cancelled / rejected', stats.counts.cancelled + stats.counts.rejected),
      ...(isBooking ? [kpi('Enquiry → confirmed', pct(stats.conversion), stats.total ? `${won} of ${stats.total}` : '')] : []));

    clear(results);
    if (!list.rows.length) {
      results.appendChild(q.toString() ? emptyState('No enquiries match these filters', 'Try a wider date range or clear the filters.')
        : emptyState(isBooking ? 'No reservation enquiries yet' : 'No customer enquiries yet', 'They appear here as soon as a guest submits the form on the website.'));
      return;
    }
    const th = (key: string | null, label: string) => {
      if (!key) return el('th', { scope: 'col' }, label);
      const active = sort === key;
      const next = active && dir === 'desc' ? 'asc' : 'desc';
      return el('th', { scope: 'col', 'aria-sort': active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none' },
        el('button', { class: 'sort', type: 'button', onclick: () => setQuery({ sort: key, dir: next }, false) }, label, active ? (dir === 'asc' ? ' ▲' : ' ▼') : ''));
    };
    const head = isBooking
      ? [th('ref', 'Ref'), th('name', 'Guest'), th('checkin', 'Stay'), th('guests', 'Guests'), th(null, 'Apartment'), th('status', 'Status'), th(null, 'Source'), th('created', 'Submitted'), th(null, 'Assigned')]
      : [th('ref', 'Ref'), th('name', 'Name'), th(null, 'Contact'), th(null, 'Message'), th('status', 'Status'), th('created', 'Submitted'), th(null, 'Assigned')];
    const rows = list.rows.map((r) => {
      const open = () => { location.hash = `#/${base(kind)}/${r.id}`; };
      const tr = el('tr', { class: 'row-link', tabindex: 0, onclick: open, onkeydown: (e: Event) => { if ((e as KeyboardEvent).key === 'Enter') open(); } });
      const cells = isBooking
        ? [el('td', { class: 'mono' }, el('a', { href: `#/${base(kind)}/${r.id}` }, r.ref)),
          el('td', {}, el('strong', {}, r.name), el('div', { class: 'muted small' }, r.phone ?? r.email)),
          el('td', {}, r.check_in ? `${fmtDay(r.check_in)} → ${fmtDay(r.check_out)}` : '—', r.nights ? el('div', { class: 'muted small' }, `${r.nights} night${r.nights === 1 ? '' : 's'}`) : null),
          el('td', {}, `${r.adults ?? 0} adult${r.adults === 1 ? '' : 's'}${r.children ? ` + ${r.children} child${r.children === 1 ? '' : 'ren'}` : ''}`),
          el('td', {}, aptName(r.apartment)), el('td', {}, statusPill(r.status)), el('td', {}, SOURCE_LABEL(r.source)),
          el('td', { class: 'nowrap' }, fmtDateTime(r.created_at)), el('td', {}, r.assigned_name ?? el('span', { class: 'muted' }, '—'))]
        : [el('td', { class: 'mono' }, el('a', { href: `#/${base(kind)}/${r.id}` }, r.ref)), el('td', {}, el('strong', {}, r.name)),
          el('td', {}, r.email, r.phone ? el('div', { class: 'muted small' }, r.phone) : null),
          el('td', { class: 'excerpt' }, r.message ?? ''), el('td', {}, statusPill(r.status)), el('td', { class: 'nowrap' }, fmtDateTime(r.created_at)),
          el('td', {}, r.assigned_name ?? el('span', { class: 'muted' }, '—'))];
      tr.append(...cells);
      return tr;
    });
    const pages = Math.max(1, Math.ceil(list.total / list.size));
    results.append(
      el('div', { class: 'table-scroll' }, el('table', { class: 'table' }, el('thead', {}, el('tr', {}, head)), el('tbody', {}, rows))),
      el('div', { class: 'pager' },
        el('span', { class: 'muted' }, `${num((list.page - 1) * list.size + 1)}–${num(Math.min(list.total, list.page * list.size))} of ${num(list.total)}`),
        el('div', {},
          el('button', { class: 'btn small', type: 'button', disabled: list.page <= 1, onclick: () => setQuery({ page: String(list.page - 1) }, false) }, 'Previous'),
          el('span', { class: 'muted' }, ` Page ${list.page} of ${pages} `),
          el('button', { class: 'btn small', type: 'button', disabled: list.page >= pages, onclick: () => setQuery({ page: String(list.page + 1) }, false) }, 'Next'))));
  } catch (e) {
    errorState(results, e, () => enquiryListView(clear(host) as HTMLElement, kind, q));
  }
}

function kpi(label: string, value: number | string, sub?: string) {
  return el('div', { class: 'kpi' }, el('span', { class: 'kpi-l' }, label), el('strong', { class: 'kpi-v' }, String(value)), sub ? el('span', { class: 'kpi-s' }, sub) : null);
}

// ---- detail -------------------------------------------------------------------------------

interface Detail {
  enquiry: Record<string, string | number | null> & { id: number; ref: string; status: string; updated_at: number; kind: Kind };
  events: { id: number; ts: number; user_name: string | null; type: string; from_status: string | null; to_status: string | null; body: string | null; due_at: number | null }[];
  next: string[];
  staff: { id: number; name: string }[];
  canDelete: boolean;
}

export async function enquiryDetailView(host: HTMLElement, kind: Kind, id: number) {
  loading(host);
  let d: Detail;
  try { d = await api<Detail>('GET', `/enquiries/${id}`); } catch (e) { return errorState(host, e, () => enquiryDetailView(host, kind, id)); }
  if (d.enquiry.kind !== kind) { location.replace(`#/${base(d.enquiry.kind)}/${id}`); return; }
  renderDetail(host, kind, d);
}

function renderDetail(host: HTMLElement, kind: Kind, d: Detail) {
  const e = d.enquiry;
  const editable = can('reservations.edit');
  const reload = async (fresh?: Detail) => {
    try { renderDetail(host, kind, fresh ?? await api<Detail>('GET', `/enquiries/${e.id}`)); } catch (err) { fail(err); }
  };
  /** Runs a change and re-renders with the server's answer; a 409 (someone else edited) reloads. */
  const run = async (method: string, path: string, body: unknown, msg: string) => {
    try {
      const fresh = await api<Detail>(method, `/enquiries/${e.id}${path}`, body);
      toast(msg);
      renderDetail(host, kind, fresh);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'stale') { await reload(); }
      throw err;
    }
  };

  const phoneDigits = String(e.phone ?? '').replace(/[^0-9]/g, '');
  const dl = (rows: [string, unknown][]) => el('dl', { class: 'dl' }, rows.filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => [el('dt', {}, k), el('dd', {}, v instanceof Node ? v : String(v))]));

  const guest = el('section', { class: 'card' }, el('h2', {}, 'Guest'),
    dl([['Name', e.name], ['Email', el('a', { href: `mailto:${e.email}` }, String(e.email))], ['Phone', e.phone ? el('a', { href: `tel:${String(e.phone).replace(/\s+/g, '')}` }, String(e.phone)) : null],
      ['Website language', e.locale === 'ar' ? 'Arabic' : 'English']]),
    el('div', { class: 'contact-actions' },
      el('a', { class: 'btn small', href: `mailto:${e.email}?subject=${encodeURIComponent(`Your enquiry ${e.ref} — Shark’s Bay Oasis`)}` }, icon('mail'), 'Email'),
      e.phone ? el('a', { class: 'btn small', href: `tel:${String(e.phone).replace(/\s+/g, '')}` }, icon('phone'), 'Call') : null,
      phoneDigits.length >= 8 ? el('a', { class: 'btn small', href: `https://wa.me/${phoneDigits}`, target: '_blank', rel: 'noopener noreferrer' }, icon('chat'), 'WhatsApp') : null,
      editable ? el('button', { class: 'btn small ghost', type: 'button', onclick: () => logContactDialog() }, 'Log contact') : null));

  const stay = kind === 'booking' ? el('section', { class: 'card' }, el('h2', {}, 'Requested stay'),
    dl([['Arrival', fmtDay(e.check_in)], ['Departure', fmtDay(e.check_out)], ['Nights', e.nights],
      ['Adults', e.adults], ['Children', e.children || '0'], ['Children’s ages', e.children_ages], ['Apartment', aptName(e.apartment as string | null)]]),
    editable ? el('button', { class: 'btn small ghost', type: 'button', onclick: () => editDialog() }, 'Edit details') : null) : null;

  const message = el('section', { class: 'card' }, el('h2', {}, 'Message'),
    e.message ? el('p', { class: 'prewrap' }, String(e.message)) : el('p', { class: 'muted' }, 'No message.'),
    kind === 'contact' && editable ? el('button', { class: 'btn small ghost', type: 'button', onclick: () => editDialog() }, 'Edit details') : null);

  const sourceRows: [string, unknown][] = [['Submitted', fmtDateTime(e.created_at)], ['Email notification', ({ sent: 'Sent to the reservations inbox', failed: 'Failed (enquiry is stored here)', not_configured: 'Not configured — stored here only' } as Record<string, string>)[String(e.email_status)] ?? e.email_status]];
  if (e.source) sourceRows.push(['Traffic source', e.source], ['Medium', e.medium], ['Campaign', e.campaign], ['Landing page', e.landing_path]);
  const origin = el('section', { class: 'card' }, el('h2', {}, 'Submission'), dl(sourceRows),
    e.session_id
      ? (can('analytics.view') || can('analytics.journeys.linked') ? el('a', { class: 'btn small', href: `#/journeys/${e.session_id}` }, 'View the visitor’s journey') : null)
      : el('p', { class: 'muted small' }, 'No visit data: the visitor did not allow analytics on the website (or sent the enquiry before it was available).'));

  // ---- workflow column
  const workflow = el('section', { class: 'card' }, el('h2', {}, 'Status'),
    el('p', {}, statusPill(e.status)),
    el('ol', { class: 'flow' }, ['new', 'contacted', 'pending', 'confirmed', 'completed'].map((s, i, arr) => el('li', {
      class: s === e.status ? 'now' : arr.indexOf(e.status) > i ? 'done' : '',
    }, STATUS_LABEL[s]))),
    editable && d.next.length ? el('div', { class: 'status-actions' }, d.next.map((s) => el('button', {
      class: `btn small ${['cancelled', 'rejected'].includes(s) ? 'danger-ghost' : s === 'confirmed' ? 'primary' : ''}`, type: 'button',
      onclick: () => statusDialog(s),
    }, `Mark ${STATUS_LABEL[s].toLowerCase()}`))) : null);

  const assignSel = el('select', { 'aria-label': 'Assigned to', disabled: !editable },
    el('option', { value: '' }, 'Unassigned'),
    e.assigned_to && !d.staff.some((s) => s.id === Number(e.assigned_to)) ? el('option', { value: String(e.assigned_to), selected: true, disabled: true }, 'A deactivated user — reassign') : null,
    d.staff.map((s) => el('option', { value: String(s.id), selected: Number(e.assigned_to) === s.id }, s.name)));
  assignSel.addEventListener('change', () => run('POST', '/assign', { userId: assignSel.value ? Number(assignSel.value) : null }, 'Assignment saved.').catch(fail));
  const assign = el('section', { class: 'card' }, el('h2', {}, 'Assigned to'), assignSel);

  const followDone = new Set(d.events.filter((x) => x.type === 'followup_done').map((x) => Number(x.body)));
  const follows = d.events.filter((x) => x.type === 'followup');
  const followups = el('section', { class: 'card' }, el('h2', {}, 'Follow-ups'),
    follows.length ? el('ul', { class: 'list' }, follows.map((f) => {
      const done = followDone.has(f.id);
      return el('li', { class: done ? 'done' : f.due_at! < Date.now() ? 'overdue' : '' },
        el('span', {}, f.body ?? '', el('span', { class: 'muted small' }, ` · due ${fmtDateTime(f.due_at)}`)),
        done ? el('span', { class: 'muted small' }, 'Done') : editable ? el('button', { class: 'btn small ghost', type: 'button', onclick: () => run('POST', `/followups/${f.id}/done`, {}, 'Follow-up completed.').catch(fail) }, 'Mark done') : null);
    })) : el('p', { class: 'muted' }, 'No follow-ups.'),
    editable ? el('button', { class: 'btn small', type: 'button', onclick: () => followupDialog() }, 'Add follow-up') : null);

  const note = el('textarea', { rows: 3, maxlength: 4000, placeholder: 'Internal note (never shown to the guest)', 'aria-label': 'Internal note' });
  const notes = editable ? el('form', { class: 'card note-form', onsubmit: (ev: Event) => {
    ev.preventDefault();
    if (!note.value.trim()) return;
    run('POST', '/notes', { body: note.value }, 'Note added.').catch(fail);
  } }, el('h2', {}, 'Add an internal note'), note, el('button', { class: 'btn small primary', type: 'submit' }, 'Add note')) : null;

  const history = el('section', { class: 'card' }, el('h2', {}, 'History'), el('ol', { class: 'timeline' }, [...d.events].reverse().map(eventItem)));

  const danger = d.canDelete ? el('section', { class: 'card danger-zone' }, el('h2', {}, 'Erase this enquiry'),
    el('p', { class: 'muted small' }, 'Permanently deletes the guest’s details and history, for example after a data-deletion request. The audit log keeps only the reference number. This cannot be undone.'),
    el('button', { class: 'btn small danger', type: 'button', onclick: eraseDialog }, 'Erase permanently')) : null;

  clear(host).append(
    el('div', { class: 'page-head' },
      el('div', {}, el('a', { class: 'back', href: `#/${base(kind)}` }, '← ', kind === 'booking' ? 'All reservations' : 'All enquiries'),
        el('h1', {}, el('span', { class: 'mono' }, e.ref), ' · ', String(e.name)),
        el('p', { class: 'muted' }, kind === 'booking' ? 'Reservation enquiry — not a confirmed booking until its status is Confirmed.' : 'Customer enquiry'))),
    el('div', { class: 'detail' },
      el('div', { class: 'detail-main' }, guest, stay, message, notes, history),
      el('div', { class: 'detail-side' }, workflow, assign, followups, origin, danger)));

  // ---- dialogs
  function statusDialog(to: string) {
    const area = el('textarea', { name: 'note', rows: 3, maxlength: 2000 });
    dialog({
      title: `Mark as ${STATUS_LABEL[to].toLowerCase()}?`,
      body: el('div', {}, el('p', {}, `${e.ref}: ${STATUS_LABEL[e.status]} → ${STATUS_LABEL[to]}`),
        to === 'confirmed' ? el('p', { class: 'muted small' }, 'Only confirm after you have agreed the stay with the guest. The website does not check availability.') : null,
        field('Note (optional)', area)),
      confirm: `Mark ${STATUS_LABEL[to].toLowerCase()}`, danger: ['cancelled', 'rejected'].includes(to),
      onSubmit: () => run('POST', '/status', { to, note: area.value, version: e.updated_at }, `Status changed to ${STATUS_LABEL[to]}.`),
    });
  }
  function logContactDialog() {
    const ch = el('select', { name: 'channel' }, [['phone', 'Phone call'], ['whatsapp', 'WhatsApp'], ['email', 'Email'], ['in_person', 'In person'], ['other', 'Other']].map(([v, l]) => el('option', { value: v }, l)));
    const area = el('textarea', { name: 'note', rows: 3, maxlength: 2000, placeholder: 'What was discussed?' });
    dialog({ title: 'Log a contact with the guest', body: el('div', {}, field('Channel', ch), field('Notes', area)), confirm: 'Save',
      onSubmit: (f) => run('POST', '/contact', formValues(f), 'Contact logged.') });
  }
  function followupDialog() {
    const text = el('input', { name: 'body', required: true, maxlength: 500, placeholder: 'e.g. Send quote for 2-bedroom' });
    const due = el('input', { name: 'due', type: 'datetime-local', required: true, value: new Date(Date.now() + 86_400_000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) });
    dialog({ title: 'Add a follow-up', body: el('div', {}, field('What needs doing', text), field('Due', due, 'In this computer’s time zone.')), confirm: 'Add',
      onSubmit: () => run('POST', '/followups', { body: text.value, dueAt: new Date(due.value).getTime() }, 'Follow-up added.') });
  }
  function editDialog() {
    const inp = (name: string, value: unknown, attrs: Record<string, string | number | boolean> = {}) =>
      el('input', { name, value: value === null || value === undefined ? '' : String(value), ...attrs });
    const fields: HTMLElement[] = [
      field('Name', inp('name', e.name, { required: true, maxlength: 120 })),
      field('Email', inp('email', e.email, { type: 'email', required: true, maxlength: 254 })),
      field('Phone', inp('phone', e.phone, { maxlength: 32 })),
    ];
    if (kind === 'booking') {
      const apt = el('select', { name: 'apartment' }, el('option', { value: '' }, 'No preference'),
        APARTMENTS.map((a) => el('option', { value: a.slug, selected: a.slug === e.apartment }, a.name)));
      fields.push(el('div', { class: 'row2' }, field('Arrival', inp('check_in', e.check_in, { type: 'date', required: true })), field('Departure', inp('check_out', e.check_out, { type: 'date', required: true }))),
        el('div', { class: 'row2' }, field('Adults', inp('adults', e.adults, { type: 'number', min: 1, max: 30 })), field('Children', inp('children', e.children ?? 0, { type: 'number', min: 0, max: 30 }))),
        field('Children’s ages', inp('children_ages', e.children_ages, { maxlength: 60 })), field('Apartment', apt));
    }
    fields.push(field('Message', el('textarea', { name: 'message', rows: 4, maxlength: 2000 }, String(e.message ?? ''))));
    dialog({ title: `Edit ${e.ref}`, body: el('div', {}, el('p', { class: 'muted small' }, 'Every change is recorded in the history with the previous value.'), fields), confirm: 'Save changes',
      onSubmit: (f) => {
        const v = formValues(f);
        const out: Record<string, unknown> = { name: v.name, email: v.email, phone: v.phone, message: v.message };
        if (kind === 'booking') Object.assign(out, { check_in: v.check_in, check_out: v.check_out, adults: v.adults === '' ? null : Number(v.adults),
          children: v.children === '' ? 0 : Number(v.children), children_ages: v.children_ages, apartment: v.apartment || null });
        return run('PATCH', '', { fields: out, version: e.updated_at }, 'Details saved.');
      } });
  }
  function eraseDialog() {
    const conf = el('input', { name: 'confirm', required: true, autocomplete: 'off' });
    dialog({ title: 'Erase permanently?', danger: true, confirm: 'Erase',
      body: el('div', {}, el('p', {}, 'This deletes the guest’s details, notes and history. It cannot be undone.'), field(`Type ${e.ref} to confirm`, conf)),
      onSubmit: async () => {
        if (conf.value.trim().toUpperCase() !== e.ref) throw new ApiError(422, 'confirm_mismatch');
        await api('DELETE', `/enquiries/${e.id}`);
        toast('Enquiry erased.');
        location.hash = `#/${base(kind)}`;
      } });
  }
}

const EVENT_LABEL: Record<string, string> = {
  created: 'Enquiry received', status: 'Status changed', note: 'Note', edit: 'Details edited', assign: 'Assignment', contact: 'Contact logged', followup: 'Follow-up added', followup_done: 'Follow-up completed',
};
function eventItem(ev: Detail['events'][number]) {
  let body: Node | string | null = ev.body;
  if (ev.type === 'status') body = el('span', {}, statusPill(ev.from_status ?? ''), ' → ', statusPill(ev.to_status ?? ''), ev.body ? el('p', { class: 'prewrap' }, ev.body) : null);
  if (ev.type === 'edit' && ev.body) {
    try {
      const diff = JSON.parse(ev.body) as Record<string, { from: unknown; to: unknown }>;
      body = el('ul', { class: 'diff' }, Object.entries(diff).map(([k, v]) => el('li', {}, el('strong', {}, k.replace('_', ' ')), `: ${v.from ?? '—'} → ${v.to ?? '—'}`)));
    } catch { /* show raw */ }
  }
  if (ev.type === 'followup') body = `${ev.body} (due ${fmtDateTime(ev.due_at)})`;
  if (ev.type === 'followup_done') body = null;
  return el('li', { class: `ev ev-${ev.type}` },
    el('div', { class: 'ev-head' }, el('strong', {}, EVENT_LABEL[ev.type] ?? ev.type), el('span', { class: 'muted small' }, ` · ${ev.user_name ?? 'Website'} · ${fmtDateTime(ev.ts)}`)),
    body ? el('div', { class: 'ev-body prewrap' }, body) : null);
}

// ---- calendar -------------------------------------------------------------------------------

interface CalItem { id: number; ref: string; status: string; name: string; check_in: string; check_out: string; nights: number; adults: number; children: number; apartment: string | null }
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dow = (d: string) => (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7; // Monday = 0
const monthLabel = (d: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(d + 'T00:00:00Z'));

export async function calendarView(host: HTMLElement, q: URLSearchParams) {
  const mode = (['month', 'week', 'day'].includes(q.get('mode') ?? '') ? q.get('mode') : 'month') as 'month' | 'week' | 'day';
  const anchor = /^\d{4}-\d{2}-\d{2}$/.test(q.get('d') ?? '') ? q.get('d')! : cairoToday();
  const shown = (q.get('status') ?? 'new,contacted,pending,confirmed,completed').split(',').filter(Boolean);
  const go = (patch: Record<string, string>) => { const n = new URLSearchParams(q); for (const [k, v] of Object.entries(patch)) n.set(k, v); location.hash = `#/calendar?${n}`; };

  let from: string, to: string, title: string;
  if (mode === 'month') {
    const first = anchor.slice(0, 8) + '01';
    from = addDays(first, -dow(first));
    const nextMonth = new Date(Date.UTC(+first.slice(0, 4), +first.slice(5, 7), 1)).toISOString().slice(0, 10);
    const last = addDays(nextMonth, -1);
    to = addDays(last, 6 - dow(last));
    title = monthLabel(first);
  } else if (mode === 'week') {
    from = addDays(anchor, -dow(anchor)); to = addDays(from, 6); title = `${fmtDay(from)} – ${fmtDay(to)}`;
  } else { from = to = anchor; title = fmtDay(anchor); }
  const step = (n: number) => mode === 'month'
    ? new Date(Date.UTC(+anchor.slice(0, 4), +anchor.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 10)
    : addDays(anchor, n * (mode === 'week' ? 7 : 1));

  const statusChecks = el('div', { class: 'cal-statuses', role: 'group', 'aria-label': 'Show statuses' }, STATUS_ORDER.map((s) => {
    const cb = el('input', { type: 'checkbox', checked: shown.includes(s) });
    cb.addEventListener('change', () => go({ status: STATUS_ORDER.filter((x) => (x === s ? cb.checked : shown.includes(x))).join(',') || 'none' }));
    return el('label', { class: `chk st-${s}` }, cb, STATUS_LABEL[s]);
  }));
  host.appendChild(el('div', { class: 'page-head' },
    el('div', {}, el('h1', {}, 'Reservation calendar'), el('p', { class: 'muted' }, 'Stays by requested dates. A bar shows each night from arrival to the night before departure.')),
    el('div', { class: 'head-actions' }, el('a', { class: 'btn', href: '#/reservations' }, 'List view'))));
  host.appendChild(el('div', { class: 'cal-bar card' },
    el('div', { class: 'seg', role: 'group', 'aria-label': 'View' }, ['month', 'week', 'day'].map((m) =>
      el('button', { type: 'button', class: m === mode ? 'on' : '', 'aria-pressed': String(m === mode), onclick: () => go({ mode: m }) }, m[0].toUpperCase() + m.slice(1)))),
    el('div', { class: 'cal-nav' },
      el('button', { class: 'btn small', type: 'button', onclick: () => go({ d: step(-1) }), 'aria-label': 'Previous' }, '‹'),
      el('button', { class: 'btn small', type: 'button', onclick: () => go({ d: cairoToday() }) }, 'Today'),
      el('button', { class: 'btn small', type: 'button', onclick: () => go({ d: step(1) }), 'aria-label': 'Next' }, '›'),
      el('strong', { class: 'cal-title' }, title)),
    statusChecks));
  const body = el('section', { class: 'card cal-card' });
  host.appendChild(body);
  loading(body);
  let items: CalItem[];
  try {
    const st = shown.filter((s) => STATUS_ORDER.includes(s));
    items = st.length ? (await api<{ items: CalItem[] }>('GET', `/enquiries/calendar?from=${from}&to=${to}&status=${st.join(',')}`)).items : [];
  } catch (e) { return errorState(body, e, () => calendarView(clear(host) as HTMLElement, q)); }

  const inHouse = (d: string) => items.filter((i) => i.check_in <= d && d < i.check_out);
  const chip = (i: CalItem, d: string) => el('a', {
    class: `cal-chip st-${i.status}${i.check_in === d ? ' start' : ''}`, href: `#/reservations/${i.id}`,
    title: `${i.ref} · ${i.name} · ${fmtDay(i.check_in)} → ${fmtDay(i.check_out)} · ${STATUS_LABEL[i.status]}`,
  }, i.check_in === d || dow(d) === 0 ? `${i.name}` : el('span', { class: 'visually-hidden' }, i.name));
  const today = cairoToday();
  clear(body);
  if (mode === 'month') {
    const month = anchor.slice(0, 7);
    const grid = el('div', { class: 'cal-month' }, DOW.map((n) => el('div', { class: 'cal-dow' }, n)));
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const here = inHouse(d);
      const arrivals = items.filter((i) => i.check_in === d).length, departures = items.filter((i) => i.check_out === d).length;
      grid.appendChild(el('div', { class: `cal-day${d.slice(0, 7) !== month ? ' out' : ''}${d === today ? ' today' : ''}` },
        el('button', { class: 'cal-date', type: 'button', onclick: () => go({ mode: 'day', d }), 'aria-label': `${fmtDay(d)}: ${here.length} staying, ${arrivals} arriving, ${departures} departing` }, String(Number(d.slice(8)))),
        here.slice(0, 3).map((i) => chip(i, d)),
        here.length > 3 ? el('button', { class: 'cal-more', type: 'button', onclick: () => go({ mode: 'day', d }) }, `+${here.length - 3} more`) : null));
    }
    body.appendChild(grid);
  } else {
    const days: string[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
    body.appendChild(el('div', { class: `cal-list ${mode}` }, days.map((d) => {
      const arr = items.filter((i) => i.check_in === d), dep = items.filter((i) => i.check_out === d), stay = inHouse(d).filter((i) => i.check_in !== d);
      const line = (i: CalItem) => el('li', {}, el('a', { href: `#/reservations/${i.id}` },
        el('span', {}, el('strong', {}, i.name), el('span', { class: 'muted' }, ` · ${i.ref} · ${aptName(i.apartment)} · ${i.adults} ad.${i.children ? ` + ${i.children} ch.` : ''}`)), statusPill(i.status)));
      return el('section', { class: `cal-col${d === today ? ' today' : ''}` }, el('h3', {}, fmtDay(d)),
        !arr.length && !dep.length && !stay.length ? el('p', { class: 'muted small' }, 'Nothing') : null,
        arr.length ? [el('h4', {}, `Arriving (${arr.length})`), el('ul', { class: 'list' }, arr.map(line))] : null,
        stay.length ? [el('h4', {}, `Staying (${stay.length})`), el('ul', { class: 'list' }, stay.map(line))] : null,
        dep.length ? [el('h4', {}, `Departing (${dep.length})`), el('ul', { class: 'list' }, dep.map(line))] : null);
    })));
  }
  if (!items.length) body.appendChild(el('p', { class: 'muted small cal-empty' }, 'No stays with the selected statuses in this period.'));
}
