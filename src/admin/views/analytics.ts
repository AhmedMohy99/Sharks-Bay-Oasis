// Visitor analytics, user journeys, sessions & live visitors, heatmaps and reports.
// All figures come from /api/admin/analytics/* (first-party data from visitors who allowed analytics).
import { api, can, el, clear, svg, icon, loading, errorState, emptyState, shareBars, fmtDateTime, cairoToday, ago, pct, num, fmtDay } from '../core';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

// ---- shared bits -----------------------------------------------------------------------------

export const CHANNELS: Record<string, string> = {
  direct: 'Direct', organic: 'Organic search', social: 'Social', referral: 'Referral', paid: 'Paid', email: 'Email', campaign: 'Other campaign',
};
const DEVICES: Record<string, string> = { desktop: 'Desktop', tablet: 'Tablet', mobile: 'Mobile' };
const CLICK_LABEL: Record<string, string> = {
  booking_cta: 'Booking button', phone_click: 'Phone', email_click: 'Email', whatsapp_click: 'WhatsApp', directions_click: 'Directions',
  promo_click: 'Promotion', language_switch: 'Language switch', availability_check: 'Availability check',
};
const TRACK_LABEL: Record<string, string> = {
  form_view: 'Saw the enquiry form', form_start: 'Started the form', form_submit: 'Pressed send', form_error: 'Form showed an error', gallery_open: 'Opened the photo gallery',
};

export const fmtDur = (ms: unknown) => {
  const s = Math.round(Number(ms ?? 0) / 1000);
  if (!s) return '0s';
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}h ${m}m` : m ? `${m}m ${String(r).padStart(2, '0')}s` : `${r}s`;
};
const label = (map: Record<string, string>, k: unknown) => (k === null || k === undefined || k === '' ? '(none)' : map[String(k)] ?? String(k));
const chan = (k: unknown) => label(CHANNELS, k);

interface Range { from: string; to: string; days: number; prev: { from: string; to: string } }

const PRESETS: [string, string, () => [string, string]][] = [
  ['today', 'Today', () => [cairoToday(), cairoToday()]],
  ['yesterday', 'Yesterday', () => [cairoToday(-1), cairoToday(-1)]],
  ['7d', 'Last 7 days', () => [cairoToday(-6), cairoToday()]],
  ['30d', 'Last 30 days', () => [cairoToday(-29), cairoToday()]],
  ['90d', 'Last 90 days', () => [cairoToday(-89), cairoToday()]],
];

/** Range + filters from the hash query (defaults: last 7 days). */
function params(q: URLSearchParams) {
  const p = new URLSearchParams(q);
  const preset = PRESETS.find((x) => x[0] === (q.get('range') ?? (q.get('from') ? '' : '7d')));
  if (preset) { const [f, t] = preset[2](); p.set('from', f); p.set('to', t); }
  return p;
}
function go(base: string, q: URLSearchParams, changes: Record<string, string | null>) {
  const p = new URLSearchParams(q);
  for (const [k, v] of Object.entries(changes)) { if (v === null || v === '') p.delete(k); else p.set(k, v); }
  if ('from' in changes || 'to' in changes) p.delete('range');
  if (!('p' in changes)) p.delete('p');
  location.hash = `#/${base}${p.toString() ? '?' + p : ''}`;
}

/** Date range picker + optional device/channel filters. */
function filterBar(base: string, q: URLSearchParams, opts: { device?: boolean; channel?: boolean; extra?: HTMLElement[] } = {}) {
  const p = params(q);
  const active = q.get('range') ?? (q.get('from') ? 'custom' : '7d');
  const sel = el('select', { 'aria-label': 'Date range', onchange: () => {
    if (sel.value === 'custom') { custom.hidden = false; return; }
    go(base, q, { range: sel.value, from: null, to: null });
  } }, PRESETS.map(([id, l]) => el('option', { value: id, selected: id === active }, l)), el('option', { value: 'custom', selected: active === 'custom' }, 'Custom range…'));
  const from = el('input', { type: 'date', value: p.get('from') ?? '', max: cairoToday(), 'aria-label': 'From' });
  const to = el('input', { type: 'date', value: p.get('to') ?? '', max: cairoToday(), 'aria-label': 'To' });
  const custom = el('span', { class: 'inline', hidden: active !== 'custom' }, from, to,
    el('button', { class: 'btn small', type: 'button', onclick: () => { if (from.value && to.value && from.value <= to.value) go(base, q, { from: from.value, to: to.value }); } }, 'Apply'));
  const pick = (name: string, labelText: string, map: Record<string, string>) => {
    const s = el('select', { onchange: () => go(base, q, { [name]: s.value }) }, el('option', { value: '' }, 'All'),
      Object.entries(map).map(([k, v]) => el('option', { value: k, selected: q.get(name) === k }, v)));
    return el('label', { class: 'filter' }, labelText, s);
  };
  return el('div', { class: 'card filters' },
    el('label', { class: 'filter' }, 'Period (Cairo time)', el('span', { class: 'inline' }, sel, custom)),
    opts.device ? pick('device', 'Device', DEVICES) : null,
    opts.channel ? pick('channel', 'Traffic channel', CHANNELS) : null,
    ...(opts.extra ?? []));
}

const query = (p: URLSearchParams, extra: Record<string, string> = {}) => {
  const o = new URLSearchParams(p);
  o.delete('range');
  for (const [k, v] of Object.entries(extra)) o.set(k, v);
  return o.toString();
};
const rangeText = (r: Range) => (r.from === r.to ? fmtDay(r.from) : `${fmtDay(r.from)} – ${fmtDay(r.to)}`);

function delta(cur: number | null | undefined, prev: number | null | undefined, lowerIsBetter = false) {
  if (cur === null || cur === undefined || prev === null || prev === undefined) return null;
  if (!prev) return cur ? el('span', { class: 'delta up' }, 'new') : null;
  const d = (cur - prev) / prev;
  if (Math.abs(d) < 0.005) return el('span', { class: 'delta' }, '±0%');
  const good = lowerIsBetter ? d < 0 : d > 0;
  return el('span', { class: `delta ${good ? 'up' : 'down'}` }, `${d > 0 ? '▲' : '▼'} ${Math.abs(d * 100).toFixed(0)}%`);
}
function kpi(l: string, value: string, cur?: number | null, prev?: number | null, sub?: string, lowerIsBetter = false, title?: string) {
  return el('div', { class: 'kpi', title: title ?? null }, el('span', { class: 'kpi-l' }, l), el('strong', { class: 'kpi-v' }, value),
    el('span', { class: 'kpi-s' }, delta(cur, prev, lowerIsBetter), sub ? ' ' + sub : ''));
}

type Col = [string, (r: Row) => string | Node | null, string?];
function table(cols: Col[], rows: Row[], empty = 'No data for this period.') {
  if (!rows.length) return emptyState(empty);
  return el('div', { class: 'table-scroll' }, el('table', { class: 'table' },
    el('thead', {}, el('tr', {}, cols.map(([h, , c]) => el('th', { class: c ?? null }, h)))),
    el('tbody', {}, rows.map((r) => el('tr', {}, cols.map(([, f, c]) => el('td', { class: c ?? null }, f(r))))))));
}
const rate = (a: unknown, b: unknown) => (Number(b) ? Number(a) / Number(b) : null);
const pageLink = (path: string) => el('a', { href: path, target: '_blank', rel: 'noopener', class: 'mono' }, path);

/** Multi-series line chart over the range (days, or hours for a single day). */
function lineChart(points: Row[], series: { key: string; name: string; cls: string }[], unit: string) {
  const W = 720, H = 200, P = 28;
  const max = Math.max(1, ...points.flatMap((p) => series.map((s) => Number(p[s.key]) || 0)));
  const x = (i: number) => P + (points.length < 2 ? 0 : (i * (W - P * 2)) / (points.length - 1));
  const y = (v: number) => H - P - (v / max) * (H - P * 2);
  const g = svg('g');
  for (const t of [0, 0.5, 1]) {
    g.appendChild(svg('line', { x1: P, x2: W - P, y1: y(max * t), y2: y(max * t), class: 'grid' }));
    g.appendChild(svg('text', { x: 2, y: y(max * t) + 4, class: 'axis' }, String(Math.round(max * t))));
  }
  for (const s of series) {
    const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(Number(p[s.key]) || 0).toFixed(1)}`).join('');
    g.appendChild(svg('path', { d, class: `line ${s.cls}` }));
    points.forEach((p, i) => {
      const c = svg('circle', { cx: x(i).toFixed(1), cy: y(Number(p[s.key]) || 0).toFixed(1), r: points.length > 40 ? 1.5 : 3, class: `dot ${s.cls}` });
      c.appendChild(svg('title', {}, `${unit === 'hour' ? p.label : fmtDay(p.label)} · ${s.name}: ${p[s.key]}`));
      g.appendChild(c);
    });
  }
  const first = points[0]?.label, last = points[points.length - 1]?.label;
  return el('figure', { class: 'chart-wrap' },
    svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': series.map((s) => `${s.name}: ${points.reduce((a, p) => a + (Number(p[s.key]) || 0), 0)}`).join(', ') }, g),
    el('figcaption', {}, el('span', {}, unit === 'hour' ? first : fmtDay(first)),
      el('span', { class: 'legend' }, series.map((s) => el('span', { class: `key ${s.cls}` }, s.name))),
      el('span', {}, unit === 'hour' ? last : fmtDay(last))));
}

function noDataYet(total: number) {
  return total
    ? emptyState('No visits in this period', 'Try a longer period or remove filters.')
    : emptyState('No visitor data recorded yet',
      'Visits are recorded only for visitors who choose “Allow” in the website’s analytics notice. Figures appear here as soon as consenting visitors browse the site.');
}

// ---- Visitor analytics -----------------------------------------------------------------------

export async function analyticsView(host: HTMLElement, q: URLSearchParams) {
  const p = params(q);
  host.append(el('div', { class: 'page-head' }, el('div', {}, el('h1', {}, 'Visitor analytics'),
    el('p', { class: 'muted' }, 'First-party statistics from visitors who allowed analytics. Compared with the previous period of the same length.')),
    el('div', { class: 'head-actions' }, el('a', { class: 'btn', href: '#/reports?' + q.toString() }, 'Reports & exports'))),
  filterBar('analytics', q, { device: true, channel: true }));
  const body = el('div');
  host.appendChild(body);
  loading(body);
  let d: Row;
  try { d = await api<Row>('GET', '/analytics/overview?' + query(p)); } catch (e) { return errorState(body, e, () => { clear(host); analyticsView(host, q); }); }
  clear(body);
  const k = d.kpis, v = d.previous, r = d.range as Range;
  body.appendChild(el('p', { class: 'muted small' }, `${rangeText(r)} compared with ${rangeText({ ...r, from: r.prev.from, to: r.prev.to })}.`));
  if (!k.sessions) { body.appendChild(el('div', { class: 'card' }, noDataYet(d.everRecorded))); return; }
  body.appendChild(el('section', { class: 'kpis' },
    kpi('Visitors', num(k.visitors), k.visitors, v.visitors, 'unique browsers'),
    kpi('New visitors', num(k.new_visitors), k.new_visitors, v.new_visitors),
    kpi('Returning visitors', num(k.returning_visitors), k.returning_visitors, v.returning_visitors),
    kpi('Sessions', num(k.sessions), k.sessions, v.sessions),
    kpi('Page views', num(k.pageviews), k.pageviews, v.pageviews),
    kpi('Pages per session', k.pages_per_session.toFixed(2), k.pages_per_session, v.pages_per_session),
    kpi('Avg. session duration', fmtDur(k.avg_duration_ms), k.avg_duration_ms, v.avg_duration_ms, '', false, 'From the first to the last recorded activity in the session.'),
    kpi('Avg. engaged time', fmtDur(k.avg_engaged_ms), k.avg_engaged_ms, v.avg_engaged_ms, '', false, 'Time the page was visible in the foreground.'),
    kpi('Engagement rate', pct(k.engagement_rate), k.engagement_rate, v.engagement_rate, '', false, 'Sessions that were not bounces.'),
    kpi('Bounce rate', pct(k.bounce_rate), k.bounce_rate, v.bounce_rate, '', true, 'One page view, under 10 seconds engaged, no booking-button click and no enquiry.'),
    kpi('Enquiries sent', num(k.conversions), k.conversions, v.conversions, 'from tracked visits'),
    kpi('Conversion rate', pct(k.conversion_rate), k.conversion_rate, v.conversion_rate, '', false, 'Sessions that sent a reservation or contact enquiry.')));
  body.appendChild(el('section', { class: 'kpis compact' },
    el('p', { class: 'kpis-cap muted' }, 'Clicks and forms'),
    kpi('Booking-button clicks', num(k.booking_clicks), k.booking_clicks, v.booking_clicks),
    kpi('Phone clicks', num(k.phone_clicks), k.phone_clicks, v.phone_clicks),
    kpi('Email clicks', num(k.email_clicks), k.email_clicks, v.email_clicks),
    kpi('WhatsApp clicks', num(k.whatsapp_clicks), k.whatsapp_clicks, v.whatsapp_clicks),
    kpi('Form views', num(k.form_views), k.form_views, v.form_views, 'sessions'),
    kpi('Form starts', num(k.form_starts), k.form_starts, v.form_starts, 'sessions'),
    kpi('Form submissions', num(k.conversions), k.conversions, v.conversions, 'accepted by the server')));

  body.appendChild(el('section', { class: 'card' }, el('h2', {}, d.series.unit === 'hour' ? 'Activity by hour' : 'Activity by day'),
    lineChart(d.series.points, [{ key: 'sessions', name: 'Sessions', cls: 's1' }, { key: 'pageviews', name: 'Page views', cls: 's2' }, { key: 'conversions', name: 'Enquiries', cls: 's3' }], d.series.unit)));

  const grid = el('div', { class: 'grid2' });
  body.appendChild(grid);
  grid.append(
    el('section', { class: 'card' }, el('h2', {}, 'Traffic channels'),
      shareBars(d.channels.map((c: Row) => ({ label: chan(c.k), n: c.sessions, extra: `${pct(rate(c.conversions, c.sessions))} conv.` }))),
      el('p', { class: 'small' }, el('a', { href: '#/analytics/sources?' + q.toString() }, 'Sources, campaigns and UTM details →'))),
    el('section', { class: 'card' }, el('h2', {}, 'Devices'),
      shareBars(d.devices.map((c: Row) => ({ label: label(DEVICES, c.k), n: c.sessions, extra: `${pct(rate(c.conversions, c.sessions))} conv.` })))),
  );
  body.appendChild(el('section', { class: 'card' }, el('h2', {}, 'Top pages'),
    table([['Page', (r) => pageLink(r.path)], ['Views', (r) => num(r.views), 'num'], ['Sessions', (r) => num(r.sessions), 'num'],
      ['Avg. time on page', (r) => (r.avg_time_ms === null ? '—' : fmtDur(r.avg_time_ms)), 'num'], ['Avg. scroll', (r) => (r.avg_scroll === null ? '—' : `${Math.round(r.avg_scroll)}%`), 'num'],
      ['Heatmap', (r) => el('a', { href: `#/heatmaps?${query(p, { path: r.path })}` }, 'Open')]], d.topPages),
    el('p', { class: 'small' }, el('a', { href: '#/analytics/pages?' + q.toString() }, 'All pages, landing and exit pages →'))));
  const grid2 = el('div', { class: 'grid2' });
  body.appendChild(grid2);
  const lp = (rows: Row[], name: string) => table([[name, (r) => pageLink(r.k)], ['Sessions', (r) => num(r.sessions), 'num'],
    ['Bounce', (r) => pct(rate(r.bounces, r.sessions)), 'num'], ['Conv.', (r) => pct(rate(r.conversions, r.sessions)), 'num']], rows);
  grid2.append(el('section', { class: 'card' }, el('h2', {}, 'Landing pages'), lp(d.landing, 'Landing page')),
    el('section', { class: 'card' }, el('h2', {}, 'Exit pages'), lp(d.exit, 'Exit page')));
}

export async function pagesView(host: HTMLElement, q: URLSearchParams) {
  const p = params(q);
  host.append(el('div', { class: 'page-head' }, el('div', {}, el('a', { class: 'back', href: '#/analytics?' + q.toString() }, '← Visitor analytics'), el('h1', {}, 'Pages'))),
    filterBar('analytics/pages', q, { device: true, channel: true }));
  const body = el('div'); host.appendChild(body); loading(body);
  let d: Row;
  try { d = await api<Row>('GET', '/analytics/pages?' + query(p)); } catch (e) { return errorState(body, e); }
  clear(body);
  body.append(
    el('section', { class: 'card table-card' }, el('div', { class: 'card-head' }, el('h2', {}, 'All pages'), exportLink(p, 'pages')),
      table([['Page', (r) => pageLink(r.path)], ['Views', (r) => num(r.views), 'num'], ['Sessions', (r) => num(r.sessions), 'num'], ['Clicks', (r) => num(r.clicks), 'num'],
        ['Avg. time', (r) => (r.avg_time_ms === null ? '—' : fmtDur(r.avg_time_ms)), 'num'], ['Avg. scroll', (r) => (r.avg_scroll === null ? '—' : `${Math.round(r.avg_scroll)}%`), 'num'],
        ['', (r) => el('a', { href: `#/heatmaps?${query(p, { path: r.path })}` }, 'Heatmap')]], d.pages)),
    el('div', { class: 'grid2' },
      ...[['Landing pages', d.landing, 'landing'], ['Exit pages', d.exit, 'exit']].map(([t, rows, key]) => el('section', { class: 'card' },
        el('div', { class: 'card-head' }, el('h2', {}, t as string), exportLink(p, key as string)),
        table([['Page', (r) => pageLink(r.k)], ['Sessions', (r) => num(r.sessions), 'num'], ['Bounce', (r) => pct(rate(r.bounces, r.sessions)), 'num'],
          ['Conv.', (r) => pct(rate(r.conversions, r.sessions)), 'num'], ['', (r) => el('a', { href: `#/journeys?${query(p, { [key as string]: r.k })}` }, 'Journeys')]], rows as Row[])))));
}

const DIMS: [string, string][] = [['channel', 'Channel'], ['source', 'Source (utm_source / site)'], ['medium', 'Medium (utm_medium)'], ['campaign', 'Campaign'],
  ['content', 'Content (utm_content)'], ['term', 'Term (utm_term)'], ['referrer', 'Referring website'], ['locale', 'Site language']];

export async function sourcesView(host: HTMLElement, q: URLSearchParams) {
  const p = params(q);
  const dim = q.get('dim') ?? 'channel';
  const dimSel = el('select', { onchange: () => go('analytics/sources', q, { dim: dimSel.value }) }, DIMS.map(([k, l]) => el('option', { value: k, selected: k === dim }, l)));
  host.append(el('div', { class: 'page-head' }, el('div', {}, el('a', { class: 'back', href: '#/analytics?' + q.toString() }, '← Visitor analytics'), el('h1', {}, 'Traffic sources'),
    el('p', { class: 'muted' }, 'Channel rules: UTM tags win (paid, email, social, organic, other campaign); otherwise the referring site (search engine → organic, social network → social, other site → referral); no referrer → direct.'))),
  filterBar('analytics/sources', q, { device: true, channel: dim !== 'channel', extra: [el('label', { class: 'filter' }, 'Group by', dimSel)] }));
  const body = el('div'); host.appendChild(body); loading(body);
  let d: Row;
  try { d = await api<Row>('GET', '/analytics/sources?' + query(p, { dim })); } catch (e) { return errorState(body, e); }
  clear(body);
  const prev = new Map((d.previous as Row[]).map((r) => [r.k, r]));
  const name = (k: string) => (dim === 'channel' ? chan(k) : dim === 'locale' ? (k === 'ar' ? 'Arabic' : 'English') : k || '(none)');
  body.appendChild(el('section', { class: 'card table-card' }, el('div', { class: 'card-head' }, el('h2', {}, DIMS.find((x) => x[0] === dim)?.[1] ?? dim), exportLink(p, dim)),
    table([[DIMS.find((x) => x[0] === dim)?.[1] ?? '', (r) => name(r.k)], ['Sessions', (r) => el('span', {}, num(r.sessions), ' ', delta(r.sessions, prev.get(r.k)?.sessions ?? 0)), 'num'],
      ['Visitors', (r) => num(r.visitors), 'num'], ['Page views', (r) => num(r.pageviews), 'num'], ['Bounce rate', (r) => pct(rate(r.bounces, r.sessions)), 'num'],
      ['Avg. engaged', (r) => fmtDur(r.avg_engaged_ms), 'num'], ['Enquiries', (r) => num(r.conversions), 'num'], ['Conv. rate', (r) => pct(rate(r.conversions, r.sessions)), 'num'],
      ['', (r) => (dim === 'channel' || dim === 'source' || dim === 'campaign' ? el('a', { href: `#/journeys?${query(p, { [dim]: r.k })}` }, 'Journeys') : null)]], d.rows)));
}

function exportLink(p: URLSearchParams, report: string) {
  return el('a', { class: 'btn small', href: `/api/admin/analytics/export?${query(p, { report })}`, download: '' }, icon('download', 16), 'CSV');
}

// ---- User journeys ---------------------------------------------------------------------------

const endLabel: Record<string, string> = { active: 'Still active', exit: 'Left (page closed)', timeout: 'Ended by inactivity (estimated)' };

function sessionsTable(items: Row[], base: string) {
  return table([
    ['Started (Cairo)', (r) => el('a', { href: `#/${base}/${r.id}` }, fmtDateTime(r.started_at)), 'nowrap'],
    ['Visitor', (r) => el('span', {}, el('span', { class: 'mono' }, String(r.visitor_id).slice(0, 6)), r.is_new ? el('span', { class: 'tag' }, 'new') : el('span', { class: 'tag' }, 'returning'))],
    ['Source', (r) => `${chan(r.channel)}${r.source ? ' · ' + r.source : ''}${r.campaign ? ' · ' + r.campaign : ''}`],
    ['Device', (r) => label(DEVICES, r.device)],
    ['Landing → exit', (r) => el('span', { class: 'mono small' }, r.landing_path, r.exit_path !== r.landing_path ? ` → ${r.exit_path}` : '')],
    ['Pages', (r) => String(r.pageviews), 'num'],
    ['Duration', (r) => fmtDur(r.last_at - r.started_at), 'num'],
    ['Outcome', (r) => r.converted ? el('span', { class: 'pill st-confirmed' }, 'Enquiry sent') : r.form_started ? el('span', { class: 'pill st-pending' }, 'Form abandoned') : r.cta_clicks ? el('span', { class: 'pill st-new' }, 'Clicked booking') : el('span', { class: 'muted' }, '—')],
    ['End', (r) => el('span', { class: `end end-${r.end}`, title: endLabel[r.end] }, r.end === 'active' ? 'active' : r.end === 'exit' ? 'exit signal' : 'timeout')],
  ], items, 'No sessions match these filters.');
}

export async function journeysView(host: HTMLElement, q: URLSearchParams) {
  const p = params(q);
  const text = (name: string, l: string, ph: string) => {
    const i = el('input', { type: 'text', value: q.get(name) ?? '', placeholder: ph, onchange: () => go('journeys', q, { [name]: i.value.trim() }) });
    return el('label', { class: 'filter' }, l, i);
  };
  const outcome = el('select', { onchange: () => {
    const v = outcome.value;
    go('journeys', q, { converted: v === 'converted' ? '1' : v === 'not' ? '0' : null, abandoned: v === 'abandoned' ? '1' : null });
  } }, el('option', { value: '' }, 'All'), el('option', { value: 'converted', selected: q.get('converted') === '1' }, 'Sent an enquiry'),
  el('option', { value: 'not', selected: q.get('converted') === '0' }, 'Did not convert'), el('option', { value: 'abandoned', selected: q.get('abandoned') === '1' }, 'Abandoned a form'));
  host.append(el('div', { class: 'page-head' }, el('div', {}, el('h1', {}, 'User journeys'),
    el('p', { class: 'muted' }, 'How individual visitors moved through the website, step by step. Visitors are anonymous: no names, no IP addresses.'))),
  filterBar('journeys', q, { device: true, channel: true, extra: [
    el('label', { class: 'filter' }, 'Outcome', outcome), text('landing', 'Landing page', '/accommodation'), text('exit', 'Exit page', '/reservations'), text('source', 'Source', 'google'),
  ] }));
  const body = el('div'); host.appendChild(body); loading(body);
  let list: Row, paths: Row;
  try {
    [list, paths] = await Promise.all([api<Row>('GET', '/analytics/sessions?' + query(p)), api<Row>('GET', '/analytics/paths?' + query(p))]);
  } catch (e) { return errorState(body, e); }
  clear(body);
  const maxPath = Math.max(1, ...paths.paths.map((x: Row) => x.sessions));
  body.appendChild(el('section', { class: 'card' }, el('h2', {}, 'Most common paths'),
    el('p', { class: 'muted small' }, `First four pages of each session (${num(paths.sessions)} sessions).`),
    paths.paths.length ? el('ol', { class: 'paths' }, paths.paths.map((x: Row) => el('li', {},
      el('span', { class: 'path-steps' }, x.pages.map((pg: string, i: number) => [i ? el('span', { class: 'arrow', 'aria-hidden': 'true' }, '→') : null, el('span', { class: 'step' }, pg)])),
      el('span', { class: 'share-bar' }, el('span', { style: `width:${((x.sessions / maxPath) * 100).toFixed(1)}%` })),
      el('span', { class: 'share-n' }, `${x.sessions} · ${x.conversions} enq.`)))) : emptyState('No journeys in this period')));
  body.appendChild(el('section', { class: 'card table-card' },
    el('div', { class: 'card-head' }, el('h2', {}, `Sessions (${num(list.total)})`), exportLink(p, 'sessions')),
    sessionsTable(list.items, 'journeys'), pager(list, q, 'journeys')));
}

function pager(list: Row, q: URLSearchParams, base: string) {
  const pages = Math.max(1, Math.ceil(list.total / list.size));
  if (pages <= 1) return null;
  return el('div', { class: 'pager' }, el('span', { class: 'muted' }, `Page ${list.page} of ${pages}`),
    el('span', { class: 'inline' },
      el('button', { class: 'btn small', disabled: list.page <= 1, onclick: () => go(base, q, { p: String(list.page - 1) }) }, 'Previous'),
      el('button', { class: 'btn small', disabled: list.page >= pages, onclick: () => go(base, q, { p: String(list.page + 1) }) }, 'Next')));
}

function eventText(e: Row): [string, string] {
  switch (e.type) {
    case 'click': return ['click', e.label ? label(CLICK_LABEL, e.label) + (e.item ? ` (${e.item})` : '') : 'Clicked on the page'];
    case 'scroll': return ['scroll', `Scrolled ${e.label}% of the page`];
    case 'track': return [e.label === 'form_submit' || e.label === 'form_start' || e.label === 'form_view' ? 'form' : 'track', label(TRACK_LABEL, e.label) + (e.item ? ` · ${e.item === 'booking' ? 'reservation form' : e.item === 'contact' ? 'contact form' : e.item}` : '')];
    case 'conversion': return ['conv', e.label === 'contact_enquiry' ? 'Contact enquiry received' : 'Reservation enquiry received'];
    case 'leave': return ['leave', `Left the page${e.scroll !== null ? ` after scrolling ${Math.round(e.scroll)}%` : ''}`];
    default: return [e.type, e.type];
  }
}

export async function journeyDetailView(host: HTMLElement, id: string, back = 'journeys') {
  loading(host);
  let d: Row;
  try { d = await api<Row>('GET', `/analytics/sessions/${id}`); } catch (e) { return errorState(host, e); }
  clear(host);
  const s = d.session;
  const enq = d.enquiry;
  host.appendChild(el('div', { class: 'page-head' }, el('div', {},
    can('analytics.view') ? el('a', { class: 'back', href: `#/${back}` }, back === 'sessions' ? '← Sessions' : '← User journeys') : null,
    el('h1', {}, `Journey · ${fmtDateTime(s.started_at)}`),
    el('p', { class: 'muted' }, `${chan(s.channel)}${s.source ? ' · ' + s.source : ''} · ${label(DEVICES, s.device)} · ${s.locale === 'ar' ? 'Arabic' : 'English'} site · ${s.is_new ? 'first visit' : 'returning visitor'}`))));
  const meta = el('dl', { class: 'dl' },
    el('dt', {}, 'Started'), el('dd', {}, fmtDateTime(s.started_at)),
    el('dt', {}, 'Last activity'), el('dd', {}, fmtDateTime(s.last_at)),
    el('dt', {}, 'Duration'), el('dd', {}, fmtDur(s.last_at - s.started_at), ` (engaged ${fmtDur(s.engaged_ms)})`),
    el('dt', {}, 'Ended'), el('dd', {}, endLabel[s.end] ?? s.end),
    el('dt', {}, 'Landing page'), el('dd', { class: 'mono' }, s.landing_path),
    el('dt', {}, 'Exit page'), el('dd', { class: 'mono' }, s.exit_path),
    el('dt', {}, 'Referrer'), el('dd', {}, s.referrer_host ?? 'none (direct)'),
    s.medium || s.campaign || s.content || s.term ? [el('dt', {}, 'UTM'), el('dd', {}, [s.source && `source ${s.source}`, s.medium && `medium ${s.medium}`, s.campaign && `campaign ${s.campaign}`, s.content && `content ${s.content}`, s.term && `term ${s.term}`].filter(Boolean).join(' · '))] : null,
    el('dt', {}, 'Pages viewed'), el('dd', {}, String(s.pageviews)),
    el('dt', {}, 'Outcome'), el('dd', {}, s.converted ? 'Sent an enquiry' : s.form_started ? 'Started a form but did not send it' : s.cta_clicks ? 'Clicked a booking button, no enquiry' : 'No enquiry'));
  const side = el('div', {},
    el('section', { class: 'card' }, el('h2', {}, 'Session'), meta,
      el('p', { class: 'muted small' }, `A session ends after ${d.timeoutMin} minutes without activity. “Page closed” means the browser sent an exit signal; otherwise the end time is the last activity (estimated).`)),
    s.enquiry_id ? el('section', { class: 'card' }, el('h2', {}, 'Linked enquiry'),
      enq ? el('p', {}, el('a', { href: `#/${enq.kind === 'contact' ? 'enquiries' : 'reservations'}/${enq.id}` }, enq.ref), ` · ${enq.status} · received ${fmtDateTime(enq.created_at)}`)
        : el('p', { class: 'muted' }, can('reservations.view') ? 'The enquiry has been deleted.' : 'This visit led to an enquiry. Guest details are visible to reservation staff only.')) : null,
    d.otherSessions.length ? el('section', { class: 'card' }, el('h2', {}, 'Other visits by this browser'),
      el('ul', { class: 'list' }, d.otherSessions.map((o: Row) => el('li', {}, el('a', { href: `#/${back}/${o.id}` }, el('span', {}, fmtDateTime(o.started_at)), el('span', { class: 'muted' }, `${chan(o.channel)} · ${o.pageviews} pages${o.converted ? ' · enquiry' : ''}`)))))) : null);

  // Group events under the page view they belong to.
  const steps: { path: string; ts: number; dur: number | null; scroll: number | null; events: Row[] }[] = [];
  for (const e of d.events as Row[]) {
    if (e.type === 'pageview' || !steps.length || (e.path !== steps[steps.length - 1].path && e.type !== 'conversion')) steps.push({ path: e.path, ts: e.ts, dur: null, scroll: null, events: [] });
    const cur = steps[steps.length - 1];
    if (e.type === 'pageview') continue;
    if (e.type === 'leave') { cur.dur = (cur.dur ?? 0) + (e.dur ?? 0); cur.scroll = Math.max(cur.scroll ?? 0, e.scroll ?? 0); }
    if (e.type === 'scroll') continue; // summarised as the deepest scroll
    cur.events.push(e);
  }
  const t0 = s.started_at;
  const journey = el('section', { class: 'card' }, el('h2', {}, 'Step by step'),
    steps.length ? el('ol', { class: 'journey' }, steps.map((st, i) => el('li', { class: `step ${st.events.some((e) => e.type === 'conversion') ? 'converted' : ''}` },
      el('div', { class: 'step-head' }, el('span', { class: 'step-n' }, String(i + 1)),
        el('a', { class: 'mono', href: st.path, target: '_blank', rel: 'noopener' }, st.path),
        el('span', { class: 'muted small' }, `+${fmtDur(st.ts - t0)}`, st.dur !== null ? ` · ${fmtDur(st.dur)} on page` : '', st.scroll !== null ? ` · scrolled ${Math.round(st.scroll)}%` : '')),
      st.events.filter((e) => e.type !== 'leave').length ? el('ul', { class: 'step-events' }, st.events.filter((e) => e.type !== 'leave').map((e) => {
        const [cls, txt] = eventText(e);
        return el('li', { class: `ev-${cls}` }, el('time', {}, `+${fmtDur(e.ts - t0)}`), ' ', txt);
      })) : null))) : emptyState('No events recorded for this session'));
  host.appendChild(el('div', { class: 'detail' }, journey, side));
}

// ---- Sessions & live visitors ----------------------------------------------------------------

export async function sessionsView(host: HTMLElement, q: URLSearchParams) {
  const p = params(q);
  const search = el('input', { type: 'search', placeholder: 'Session or visitor id', value: q.get('q') ?? '', onchange: () => go('sessions', q, { q: search.value.trim() }) });
  host.append(el('div', { class: 'page-head' }, el('div', {}, el('h1', {}, 'Sessions & live visitors'),
    el('p', { class: 'muted' }, 'Live view refreshes every 15 seconds. All times are Cairo time.'))));
  const live = el('section', { class: 'card live' }, el('div', { class: 'state' }, el('span', { class: 'spinner' }), 'Loading live visitors…'));
  host.appendChild(live);
  host.appendChild(filterBar('sessions', q, { device: true, channel: true, extra: [el('label', { class: 'filter search-filter' }, 'Search', search)] }));
  const body = el('div'); host.appendChild(body);

  let timer = 0;
  const refresh = async () => {
    if (!live.isConnected) { clearInterval(timer); return; }
    if (document.hidden) return;
    try {
      const d = await api<Row>('GET', '/analytics/live');
      clear(live).append(
        el('div', { class: 'card-head' }, el('h2', {}, el('span', { class: 'live-dot', 'aria-hidden': 'true' }), `${d.active} active now`),
          el('span', { class: 'muted small' }, `active within ${d.windowMin} min · updated ${new Date(d.now).toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo' })}`)),
        el('section', { class: 'kpis compact' },
          el('div', { class: 'kpi' }, el('span', { class: 'kpi-l' }, 'Sessions today'), el('strong', { class: 'kpi-v' }, num(d.today?.sessions ?? 0))),
          el('div', { class: 'kpi' }, el('span', { class: 'kpi-l' }, 'Page views today'), el('strong', { class: 'kpi-v' }, num(d.today?.pageviews ?? 0))),
          el('div', { class: 'kpi' }, el('span', { class: 'kpi-l' }, 'Enquiries today (tracked)'), el('strong', { class: 'kpi-v' }, num(d.today?.conversions ?? 0)))),
        d.items.length ? el('div', { class: 'grid2' },
          el('div', {}, el('h3', {}, 'Visitors'), el('ul', { class: 'list' }, d.items.slice(0, 30).map((s: Row) => el('li', {}, el('a', { href: `#/sessions/${s.id}` },
            el('span', {}, el('span', { class: `pill ${s.state === 'active' ? 'st-confirmed' : ''}` }, s.state === 'active' ? 'active' : 'left'), ' ',
              el('span', { class: 'mono' }, s.exit_path)),
            el('span', { class: 'muted small' }, `${label(DEVICES, s.device)} · ${chan(s.channel)} · ${s.pageviews} pages · ${ago(s.last_at)}`)))))),
          el('div', {}, el('h3', {}, 'Recent activity'), d.feed.length ? el('ul', { class: 'feed' }, d.feed.map((e: Row) => {
            const [cls, txt] = e.type === 'pageview' ? ['pv', 'Viewed'] : eventText(e);
            return el('li', { class: `ev-${cls}` }, el('time', {}, new Date(e.ts).toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo' })), ' ',
              el('a', { href: `#/sessions/${e.session_id}` }, txt), ' ', el('span', { class: 'mono small' }, e.path), el('span', { class: 'muted small' }, ` · ${e.device}`));
          })) : el('p', { class: 'muted' }, 'Nothing in the last few minutes.')))
          : emptyState('Nobody is on the website right now', 'Only visitors who allowed analytics are counted.'));
    } catch (e) {
      clear(live).appendChild(el('div', { class: 'state error' }, el('strong', {}, 'Live view unavailable'), el('p', {}, e instanceof Error ? e.message : 'Error')));
    }
  };
  await refresh();
  timer = window.setInterval(refresh, 15_000);

  loading(body);
  let list: Row;
  try { list = await api<Row>('GET', '/analytics/sessions?' + query(p)); } catch (e) { return errorState(body, e); }
  clear(body).appendChild(el('section', { class: 'card table-card' },
    el('div', { class: 'card-head' }, el('h2', {}, `Sessions (${num(list.total)})`), exportLink(p, 'sessions')),
    el('p', { class: 'muted small pad' }, `A session ends after ${list.timeoutMin} minutes without activity (change in Settings). “exit signal” = the browser reported the page closing; “timeout” = the session expired, so its end is the last recorded activity (an estimate).`),
    sessionsTable(list.items, 'sessions'), pager(list, q, 'sessions')));
}

// ---- Heatmaps --------------------------------------------------------------------------------

const DEVICE_WIDTH: Record<string, number> = { desktop: 1280, tablet: 820, mobile: 390 };
const KEY_ATTRS = ['data-cms', 'data-cms-img', 'data-cms-link', 'data-cms-item', 'data-cms-section'];

function findEl(doc: Document, key: string): Element | null {
  if (key.startsWith('_')) { const byId = doc.getElementById(key.slice(1)); if (byId) return byId; }
  const esc = key.replace(/["\\]/g, '');
  return doc.querySelector(KEY_ATTRS.map((a) => `[${a}="${esc}"]`).join(','));
}

/** Colours an alpha-intensity canvas into a blue → yellow → red heatmap. */
function colorize(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255;
    if (!a) continue;
    const t = Math.min(1, a * 1.4);
    const r = t < 0.5 ? t * 2 * 255 : 255, g = t < 0.5 ? 120 + t * 2 * 135 : 255 - (t - 0.5) * 2 * 255, b = t < 0.5 ? 255 - t * 2 * 255 : 0;
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = Math.min(220, 70 + t * 170);
  }
  ctx.putImageData(img, 0, 0);
}

function heatPane(path: string, device: string, mode: string, data: Row) {
  const width = DEVICE_WIDTH[device] ?? 1280;
  const frame = el('iframe', { src: path, title: `${path} at ${width}px`, sandbox: 'allow-same-origin', loading: 'eager', width, height: 900, tabindex: -1 });
  const canvas = el('canvas', { class: 'heat-canvas', 'aria-hidden': 'true' });
  const marks = el('div', { class: 'heat-marks' });
  const stage = el('div', { class: 'heat-stage' }, frame, canvas, marks);
  const scaler = el('div', { class: 'heat-scale' }, stage);
  const status = el('p', { class: 'muted small' }, 'Loading the page…');
  const sections = el('div');
  const pane = el('div', { class: 'heat-pane' }, el('h3', {}, `${label(DEVICES, device)} · ${width}px`), status, scaler, sections);

  const fit = () => {
    const avail = scaler.clientWidth || width;
    const k = Math.min(1, avail / width);
    stage.style.transform = `scale(${k})`;
    scaler.style.height = `${stage.offsetHeight * k}px`;
  };
  frame.addEventListener('load', () => {
    const doc = frame.contentDocument;
    if (!doc) { status.textContent = 'The page could not be inspected.'; return; }
    const H = Math.min(20_000, Math.max(doc.documentElement.scrollHeight, doc.body?.scrollHeight ?? 0, 600));
    frame.height = String(H);
    stage.style.width = `${width}px`; stage.style.height = `${H}px`;
    canvas.width = width; canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, width, H);
    clear(marks);
    let placed = 0, approx = 0;
    if (mode === 'click') {
      const R = device === 'mobile' ? 18 : 24;
      for (const pt of data.points as Row[]) {
        let x: number | null = null, y: number | null = null;
        const target = pt.el ? findEl(doc, pt.el) : null;
        if (target && pt.ex !== null && pt.ey !== null) {
          const r = target.getBoundingClientRect();
          if (r.width && r.height) { x = r.left + pt.ex * r.width; y = r.top + (doc.defaultView?.scrollY ?? 0) + pt.ey * r.height; placed++; }
        }
        if (x === null && pt.x !== null && pt.y !== null) { x = pt.x * width; y = pt.y * H; approx++; }
        if (x === null || y === null) continue;
        const g = ctx.createRadialGradient(x, y, 0, x, y, R);
        g.addColorStop(0, 'rgba(0,0,0,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2);
      }
      colorize(ctx, width, H);
      status.textContent = data.points.length
        ? `${num(data.points.length)} clicks · ${num(placed)} placed on the element that was clicked${approx ? `, ${num(approx)} by page position (element changed since)` : ''}.`
        : 'No clicks recorded on this page for the selected period and device.';
    } else if (mode === 'scroll') {
      const reach = data.scroll.reach as { pct: number; share: number }[];
      for (let i = 0; i < reach.length - 1; i++) {
        const y0 = (reach[i].pct / 100) * H, y1 = (reach[i + 1].pct / 100) * H, s = reach[i].share;
        ctx.fillStyle = `hsla(${Math.round(s * 120)}, 85%, 50%, ${0.18 + (1 - s) * 0.32})`;
        ctx.fillRect(0, y0, width, y1 - y0 + 1);
      }
      for (const m of [25, 50, 75, 90]) {
        const y = (m / 100) * H;
        const share = reach.find((r) => r.pct === m)?.share ?? 0;
        marks.appendChild(el('div', { class: 'scroll-line', style: `top:${y}px` }, el('span', {}, `${m}% of the page · reached by ${pct(share)}`)));
      }
      status.textContent = data.scroll.measured
        ? `${num(data.scroll.measured)} page views measured · average deepest scroll ${Math.round(data.scroll.avg)}%. Red = few visitors got this far.`
        : 'No scroll data yet for this page, period and device.';
      // Drop-off by section: share of page views that reached the top of each section.
      const secs = [...doc.querySelectorAll<HTMLElement>('main > [data-cms-section], main > section')].slice(0, 30);
      if (data.scroll.measured && secs.length) {
        const reachAt = (p: number) => { const r = reach.filter((x) => x.pct <= p).pop(); return r ? r.share : 1; };
        clear(sections).append(el('h4', {}, 'Who reached each section'), el('ol', { class: 'sec-list' }, secs.map((s, i) => {
          const top = ((s.getBoundingClientRect().top + (doc.defaultView?.scrollY ?? 0)) / H) * 100;
          const name = s.querySelector('h1, h2, h3')?.textContent?.trim().slice(0, 60) || `Section ${i + 1}`;
          const share = reachAt(top);
          return el('li', {}, el('span', {}, name), el('span', { class: 'share-bar' }, el('span', { style: `width:${(share * 100).toFixed(1)}%` })), el('span', { class: 'share-n' }, pct(share)));
        })));
      }
    } else {
      const max = Math.max(1, ...data.elements.map((e: Row) => e.clicks));
      for (const e of data.elements as Row[]) {
        const t = findEl(doc, e.el);
        if (!t) continue;
        const r = t.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        placed++;
        marks.appendChild(el('div', { class: 'el-box', style: `left:${r.left}px;top:${r.top + (doc.defaultView?.scrollY ?? 0)}px;width:${r.width}px;height:${r.height}px;--k:${(e.clicks / max).toFixed(2)}` },
          el('span', {}, `${e.clicks}${e.label ? ' · ' + label(CLICK_LABEL, e.label) : ''}`)));
      }
      status.textContent = data.elements.length ? `${placed} of the ${data.elements.length} most-clicked elements are on the page now. Numbers = clicks.` : 'No interactions recorded on this page for the selected period and device.';
    }
    fit();
  });
  new ResizeObserver(fit).observe(scaler);
  return pane;
}

export async function heatmapsView(host: HTMLElement, q: URLSearchParams) {
  const p = params(q);
  const mode = q.get('mode') ?? 'click';
  const device = q.get('device') ?? 'desktop';
  const compare = q.get('compare') === '1';
  host.append(el('div', { class: 'page-head' }, el('div', {}, el('h1', {}, 'Heatmaps'),
    el('p', { class: 'muted' }, 'Where visitors click, how far they scroll and which elements they use, drawn on the live page. Positions are recorded relative to the element that was clicked, so they stay accurate across screen sizes.'))));
  const body = el('div'); host.appendChild(body); loading(body);
  let pages: Row;
  try { pages = await api<Row>('GET', '/analytics/heatmap/pages?' + query(p)); } catch (e) { return errorState(body, e); }
  const path = q.get('path') ?? pages.pages[0]?.path ?? '/';
  const pageSel = el('select', { onchange: () => go('heatmaps', q, { path: pageSel.value }) },
    pages.pages.some((x: Row) => x.path === path) ? null : el('option', { value: path, selected: true }, path),
    pages.pages.map((x: Row) => el('option', { value: x.path, selected: x.path === path }, `${x.path} (${x.views} views)`)));
  const seg = (name: string, cur: string, opts: [string, string][]) => el('div', { class: 'seg', role: 'group' },
    opts.map(([v, l]) => el('button', { type: 'button', class: v === cur ? 'on' : '', 'aria-pressed': String(v === cur), onclick: () => go('heatmaps', q, { [name]: v }) }, l)));
  clear(body).append(
    filterBar('heatmaps', q, { extra: [el('label', { class: 'filter' }, 'Page', pageSel)] }),
    el('div', { class: 'card heat-bar' },
      seg('mode', mode, [['click', 'Clicks'], ['scroll', 'Scroll depth'], ['elements', 'Interactions']]),
      compare ? null : seg('device', device, [['desktop', 'Desktop'], ['tablet', 'Tablet'], ['mobile', 'Mobile']]),
      el('button', { type: 'button', class: `btn small ${compare ? 'primary' : ''}`, onclick: () => go('heatmaps', q, { compare: compare ? null : '1' }) }, compare ? 'Single view' : 'Compare desktop vs mobile')));
  const panes = el('div', { class: `heat-panes ${compare ? 'two' : ''}` });
  const summary = el('div');
  body.append(summary, panes);
  loading(panes);
  const devices = compare ? ['desktop', 'mobile'] : [device];
  let data: Row[];
  try { data = await Promise.all(devices.map((dv) => api<Row>('GET', '/analytics/heatmap?' + query(p, { path, device: dv })))); } catch (e) { return errorState(panes, e); }
  const byDev = data[0].devices as Row[];
  summary.appendChild(el('section', { class: 'kpis compact' },
    ['desktop', 'tablet', 'mobile'].map((dv) => {
      const r = byDev.find((x) => x.device === dv);
      return el('div', { class: 'kpi' }, el('span', { class: 'kpi-l' }, label(DEVICES, dv)), el('strong', { class: 'kpi-v' }, num(r?.views ?? 0)),
        el('span', { class: 'kpi-s' }, `views · ${num(r?.clicks ?? 0)} clicks · avg scroll ${r?.avg_scroll === null || r?.avg_scroll === undefined ? '—' : Math.round(r.avg_scroll) + '%'}`));
    })));
  clear(panes);
  devices.forEach((dv, i) => panes.appendChild(heatPane(path, dv, mode, data[i])));
  if (mode === 'elements' || mode === 'click') {
    panes.after(el('section', { class: 'card' }, el('h2', {}, 'Most-used elements'),
      table([['Element', (r) => (r.label ? label(CLICK_LABEL, r.label) : el('span', { class: 'mono small' }, r.el))], ['Clicks', (r) => num(r.clicks), 'num'], ['Sessions', (r) => num(r.sessions), 'num']], data[0].elements)));
  }
}

// ---- Reports ---------------------------------------------------------------------------------

export async function reportsView(host: HTMLElement, q: URLSearchParams) {
  const p = params(q);
  host.append(el('div', { class: 'page-head' }, el('div', {}, el('h1', {}, 'Reports'),
    el('p', { class: 'muted' }, 'Website, conversion and reservation reports. CSV exports contain no guest names or contact details.'))),
  filterBar('reports', q, { device: true, channel: true }));
  const body = el('div'); host.appendChild(body); loading(body);
  let d: Row;
  try { d = await api<Row>('GET', '/analytics/reports?' + query(p)); } catch (e) { return errorState(body, e); }
  clear(body);
  const k = d.kpis;
  const ex = (report: string) => exportLink(p, report);
  body.appendChild(el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', {}, `Website summary · ${rangeText(d.range)}`), el('span', { class: 'inline' }, ex('summary'), ex('daily'))),
    el('dl', { class: 'dl cols' },
      ...[['Visitors', num(k.visitors)], ['Sessions', num(k.sessions)], ['Page views', num(k.pageviews)], ['Avg. session', fmtDur(k.avg_duration_ms)],
        ['Bounce rate', pct(k.bounce_rate)], ['Enquiries (tracked visits)', num(k.conversions)], ['Conversion rate', pct(k.conversion_rate)],
        ['Phone / email / WhatsApp clicks', `${k.phone_clicks} / ${k.email_clicks} / ${k.whatsapp_clicks}`]].flatMap(([a, b]) => [el('dt', {}, a), el('dd', {}, b)]))));

  const top = Math.max(1, d.funnel[0].sessions);
  body.appendChild(el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', {}, 'Conversion funnel'), ex('funnel')),
    k.sessions ? el('ol', { class: 'funnel' }, d.funnel.map((f: Row, i: number) => el('li', {},
      el('span', { class: 'f-l' }, f.step),
      el('span', { class: 'share-bar' }, el('span', { style: `width:${((f.sessions / top) * 100).toFixed(1)}%` })),
      el('span', { class: 'share-n' }, `${num(f.sessions)} · ${pct(f.sessions / top)}${i ? ` · ${pct(rate(f.sessions, d.funnel[i - 1].sessions))} of previous` : ''}`)))) : emptyState('No sessions in this period'),
    el('p', { class: 'muted small' }, 'Each step counts sessions. “Clicked a booking button” is not required to reach the form, so later steps can be higher.')));

  // Homepage journey ("A day by the Red Sea"): how far visitors travel through the day.
  if (d.journey?.length) {
    const jTop = Math.max(1, k.sessions);
    body.appendChild(el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', {}, 'Story journey (homepage)')),
      el('ol', { class: 'funnel' }, d.journey.map((f: Row) => el('li', {},
        el('span', { class: 'f-l' }, f.step),
        el('span', { class: 'share-bar' }, el('span', { style: `width:${Math.min(100, (f.sessions / jTop) * 100).toFixed(1)}%` })),
        el('span', { class: 'share-n' }, `${num(f.sessions)} · ${pct(f.sessions / jTop)}`)))),
      el('p', { class: 'muted small' }, 'Sessions (of all sessions in the period) that reached each moment. Intro skipped = the visitor ended the sunrise early with the button, a scroll, a key or a tap.')));
  }

  body.appendChild(el('div', { class: 'grid2' },
    el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', {}, 'Form completion & abandonment'), ex('forms')),
      table([['Form', (r) => (r.kind === 'booking' ? 'Reservation form' : 'Contact form')], ['Viewed', (r) => num(r.viewed), 'num'], ['Started', (r) => num(r.started), 'num'],
        ['Sent', (r) => num(r.submitted), 'num'], ['Abandoned', (r) => num(r.abandoned), 'num'], ['Completion', (r) => pct(r.completion), 'num']], d.forms)),
    el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', {}, 'Calls to action'), ex('cta')),
      table([['Button / link', (r) => label(CLICK_LABEL, r.label)], ['Where', (r) => r.item || '—'], ['Clicks', (r) => num(r.clicks), 'num'],
        ['Sessions', (r) => num(r.sessions), 'num'], ['Then enquired', (r) => pct(rate(r.converted_sessions, r.sessions)), 'num']], d.cta))));

  const conv = (rows: Row[], name: string, fmt: (k: string) => string, report: string) => el('section', { class: 'card' },
    el('div', { class: 'card-head' }, el('h2', {}, `Conversion by ${name}`), ex(report)),
    table([[name[0].toUpperCase() + name.slice(1), (r) => fmt(r.k)], ['Sessions', (r) => num(r.sessions), 'num'], ['Enquiries', (r) => num(r.conversions), 'num'], ['Rate', (r) => pct(rate(r.conversions, r.sessions)), 'num']], rows));
  body.appendChild(el('div', { class: 'grid2' },
    conv(d.devices, 'device', (x) => label(DEVICES, x), 'device'), conv(d.channels, 'channel', chan, 'channel'),
    conv(d.landing, 'landing page', (x) => x, 'landing'), conv(d.campaigns.filter((c: Row) => c.k), 'campaign', (x) => x, 'campaign')));

  if (d.reservations) {
    const r = d.reservations;
    const statusCount = (kind: string) => (r.byStatus as Row[]).filter((x) => x.kind === kind);
    body.appendChild(el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', {}, 'Reservation report'), can('reservations.export') ? ex('reservations') : null),
      el('p', { class: 'muted small' }, `${num(r.linked?.linked ?? 0)} of ${num(r.linked?.total ?? 0)} enquiries in this period are linked to a tracked visit (the visitor allowed analytics).`),
      el('div', { class: 'grid2' },
        el('div', {}, el('h3', {}, 'Reservation enquiries by status'), shareBars(statusCount('booking').map((x) => ({ label: x.status, n: x.n })))),
        el('div', {}, el('h3', {}, 'Contact enquiries by status'), shareBars(statusCount('contact').map((x) => ({ label: x.status, n: x.n }))))),
      el('div', { class: 'grid2' },
        el('div', {}, el('h3', {}, 'Reservation enquiries by traffic source'), table([['Source', (x) => x.source], ['Enquiries', (x) => num(x.enquiries), 'num'], ['Confirmed', (x) => num(x.confirmed), 'num']], r.bySource)),
        el('div', {}, el('h3', {}, 'By apartment'), table([['Apartment', (x) => x.apartment], ['Enquiries', (x) => num(x.enquiries), 'num'], ['Confirmed', (x) => num(x.confirmed), 'num']], r.byApartment)))));
  }
  body.appendChild(el('section', { class: 'card' }, el('h2', {}, 'More exports'),
    el('div', { class: 'inline wrap' }, ...[['pages', 'Pages'], ['sessions', 'Sessions'], ['source', 'Sources'], ['medium', 'Mediums'], ['campaign', 'Campaigns'], ['referrer', 'Referrers'], ['landing', 'Landing pages'], ['exit', 'Exit pages']]
      .map(([rep, l]) => el('a', { class: 'btn small', href: `/api/admin/analytics/export?${query(p, { report: rep })}`, download: '' }, icon('download', 16), l))),
    el('p', { class: 'muted small' }, 'Every export is recorded in the activity log.')));
}

