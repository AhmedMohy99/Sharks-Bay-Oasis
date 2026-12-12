// Administration: admin users & permissions, audit log, settings, own account.
import {
  api, state, el, clear, loading, errorState, emptyState, field, dialog, formValues, toast, errText,
  fmtDateTime, ago, num, ROLE_LABEL, ApiError,
} from '../core';

interface User { id: number; email: string; name: string; role: string; active: number; must_change: number; created_at: number; last_login_at: number | null }

const PERM_LABEL: Record<string, string> = {
  'content.edit': 'Edit website content', 'media.edit': 'Manage media', 'analytics.view': 'View analytics',
  'analytics.journeys.linked': 'See journeys linked to enquiries', 'reservations.view': 'View reservations & enquiries',
  'reservations.edit': 'Update reservations & enquiries', 'reservations.export': 'Export CSV', 'reservations.delete': 'Erase enquiries permanently',
  'users.manage': 'Manage admin users', 'settings.manage': 'Change settings', 'audit.view': 'View the audit log',
};
const ROLE_NOTE: Record<string, string> = {
  super_admin: 'Full access, including users, settings, the audit log and permanent deletion.',
  website_manager: 'Website content and media, and read-only analytics.',
  reservation_manager: 'Reservations and customer enquiries: view, update, assign and export.',
  analytics_viewer: 'Read-only analytics. No guest contact details.',
};

/** A random temporary password the Super Admin passes on privately; the user must change it at first sign-in. */
function tempPassword() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const s = Array.from(bytes, (b) => abc[b % abc.length]).join('');
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12)}7`;
}

function passwordField(name: string, label: string, value: string) {
  const input = el('input', { name, value, required: true, minlength: 12, autocomplete: 'off', spellcheck: 'false', class: 'mono' });
  const copy = el('button', { class: 'btn small ghost', type: 'button', onclick: async () => {
    try { await navigator.clipboard.writeText(input.value); toast('Copied.'); } catch { input.select(); }
  } }, 'Copy');
  return field(label, el('div', { class: 'inline' }, input, copy), 'Share it privately (not by email together with the address). They must replace it when they first sign in.');
}

export async function usersView(host: HTMLElement) {
  loading(host);
  let d: { users: User[]; roles: { id: string; perms: string[] }[] };
  try { d = await api('GET', '/users'); } catch (e) { return errorState(host, e, () => usersView(host)); }
  const reload = () => usersView(host);
  const roleSelect = (value: string) => el('select', { name: 'role', required: true }, d.roles.map((r) => el('option', { value: r.id, selected: r.id === value }, ROLE_LABEL[r.id])));

  const addUser = () => dialog({
    title: 'Add an admin user', confirm: 'Create user',
    body: el('div', {},
      field('Full name', el('input', { name: 'name', required: true, maxlength: 80 })),
      field('Email', el('input', { name: 'email', type: 'email', required: true, maxlength: 254, autocomplete: 'off' })),
      field('Role', roleSelect('reservation_manager')),
      passwordField('password', 'Temporary password', tempPassword())),
    onSubmit: async (f) => { await api('POST', '/users', formValues(f)); toast('User created. Give them the temporary password privately.'); reload(); },
  });
  const edit = (u: User) => {
    const active = el('input', { type: 'checkbox', name: 'active', checked: !!u.active });
    dialog({
      title: `Edit ${u.name}`, confirm: 'Save',
      body: el('div', {},
        el('p', { class: 'muted small' }, u.email),
        field('Full name', el('input', { name: 'name', required: true, maxlength: 80, value: u.name })),
        field('Role', roleSelect(u.role), 'Changing the role or deactivating signs the user out everywhere.'),
        el('label', { class: 'chk' }, active, 'Account active (can sign in)')),
      onSubmit: async (f) => {
        const v = formValues(f);
        const body: Record<string, unknown> = {};
        if (v.name !== u.name) body.name = v.name;
        if (v.role !== u.role) body.role = v.role;
        if (active.checked !== !!u.active) body.active = active.checked;
        if (Object.keys(body).length) { await api('PATCH', `/users/${u.id}`, body); toast('User updated.'); reload(); }
      },
    });
  };
  const reset = (u: User) => dialog({
    title: `Reset password for ${u.name}`, confirm: 'Reset password', danger: true,
    body: el('div', {}, el('p', {}, 'Signs them out everywhere. They must choose a new password when they next sign in.'), passwordField('password', 'New temporary password', tempPassword())),
    onSubmit: async (f) => { await api('POST', `/users/${u.id}/password`, formValues(f)); toast('Password reset.'); reload(); },
  });

  clear(host).append(
    el('div', { class: 'page-head' },
      el('div', {}, el('h1', {}, 'Admin users & permissions'), el('p', { class: 'muted' }, 'Each person gets their own account. Accounts are never shared and are deactivated, not deleted, so the audit log stays complete.')),
      el('div', { class: 'head-actions' }, el('button', { class: 'btn primary', type: 'button', onclick: addUser }, 'Add user'))),
    el('section', { class: 'card table-card' }, el('div', { class: 'table-scroll' }, el('table', { class: 'table' },
      el('thead', {}, el('tr', {}, ['Name', 'Role', 'Status', 'Last sign-in', 'Created', ''].map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, d.users.map((u) => el('tr', { class: u.active ? '' : 'inactive' },
        el('td', {}, el('strong', {}, u.name), u.id === state.me!.user.id ? el('span', { class: 'tag' }, 'You') : null, el('div', { class: 'muted small' }, u.email)),
        el('td', {}, ROLE_LABEL[u.role] ?? u.role),
        el('td', {}, !u.active ? el('span', { class: 'pill st-cancelled' }, 'Deactivated') : u.must_change ? el('span', { class: 'pill st-pending' }, 'Awaiting first sign-in') : el('span', { class: 'pill st-confirmed' }, 'Active')),
        el('td', { class: 'nowrap' }, u.last_login_at ? ago(u.last_login_at) : 'Never'),
        el('td', { class: 'nowrap' }, fmtDateTime(u.created_at)),
        el('td', { class: 'row-actions' },
          el('button', { class: 'btn small ghost', type: 'button', onclick: () => edit(u) }, 'Edit'),
          u.id !== state.me!.user.id ? el('button', { class: 'btn small ghost', type: 'button', onclick: () => reset(u) }, 'Reset password') : null))))))),
    el('section', { class: 'card' }, el('h2', {}, 'What each role can do'),
      el('div', { class: 'roles' }, d.roles.map((r) => el('div', { class: 'role' },
        el('h3', {}, ROLE_LABEL[r.id]), el('p', { class: 'muted small' }, ROLE_NOTE[r.id] ?? ''),
        el('ul', { class: 'ticks' }, r.perms.map((p) => el('li', {}, PERM_LABEL[p] ?? p))))))));
}

// ---- audit log -----------------------------------------------------------------------------

const ACTION_LABEL: Record<string, string> = {
  'login': 'Signed in', 'login_failed': 'Failed sign-in', 'logout': 'Signed out', 'login_locked': 'Sign-in locked',
  'user.password_changed': 'Changed own password', 'user.create': 'Created user', 'user.update': 'Updated user', 'user.password_reset': 'Reset a password',
  'enquiry.view': 'Viewed enquiry', 'enquiry.status': 'Changed status', 'enquiry.edit': 'Edited enquiry', 'enquiry.note': 'Added note',
  'enquiry.assign': 'Assigned enquiry', 'enquiry.contact': 'Logged contact', 'enquiry.followup': 'Added follow-up', 'enquiry.followup_done': 'Completed follow-up', 'enquiry.export': 'Exported CSV',
  'enquiry.erase': 'Erased enquiry', 'settings.update': 'Changed settings',
};
const FILTERS: [string, string][] = [['', 'All activity'], ['log', 'Sign-ins'], ['user.', 'User management'], ['enquiry.', 'Enquiries'], ['enquiry.export', 'Exports'], ['enquiry.erase', 'Erasures'], ['settings.', 'Settings']];

export async function auditView(host: HTMLElement, q: URLSearchParams) {
  const sel = el('select', { 'aria-label': 'Activity type' }, FILTERS.map(([v, l]) => el('option', { value: v, selected: v === (q.get('action') ?? '') }, l)));
  sel.addEventListener('change', () => { location.hash = `#/audit${sel.value ? `?action=${encodeURIComponent(sel.value)}` : ''}`; });
  host.append(
    el('div', { class: 'page-head' }, el('div', {}, el('h1', {}, 'Activity & audit log'),
      el('p', { class: 'muted' }, 'Who did what, and when (Cairo time). Entries cannot be edited or deleted from the admin.'))),
    el('section', { class: 'filters card' }, el('label', { class: 'filter' }, el('span', {}, 'Show'), sel)));
  const box = el('section', { class: 'card table-card' });
  host.appendChild(box);
  loading(box);
  const page = Math.max(1, Number(q.get('page')) || 1);
  const p = new URLSearchParams(); if (q.get('action')) p.set('action', q.get('action')!); p.set('page', String(page));
  let d: { rows: { id: number; ts: number; user_name: string | null; action: string; target_type: string | null; target_id: string | null; detail: string | null }[]; total: number; page: number; size: number };
  try { d = await api('GET', `/audit?${p}`); } catch (e) { return errorState(box, e, () => auditView(clear(host) as HTMLElement, q)); }
  clear(box);
  if (!d.rows.length) { box.appendChild(emptyState('No activity recorded yet')); return; }
  const go = (n: number) => { const x = new URLSearchParams(q); x.set('page', String(n)); location.hash = `#/audit?${x}`; };
  const pages = Math.max(1, Math.ceil(d.total / d.size));
  box.append(
    el('div', { class: 'table-scroll' }, el('table', { class: 'table audit' },
      el('thead', {}, el('tr', {}, ['When', 'Who', 'Action', 'Item', 'Details'].map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, d.rows.map((r) => el('tr', { class: r.action.includes('failed') || r.action.includes('locked') ? 'warn' : '' },
        el('td', { class: 'nowrap' }, fmtDateTime(r.ts)),
        el('td', {}, r.user_name ?? el('span', { class: 'muted' }, '—')),
        el('td', {}, ACTION_LABEL[r.action] ?? r.action),
        el('td', { class: 'mono small' }, r.target_id ? `${r.target_type ?? ''} ${r.target_id}` : ''),
        el('td', { class: 'mono small detail-cell' }, r.detail ?? '')))))),
    el('div', { class: 'pager' }, el('span', { class: 'muted' }, `${num(d.total)} entries`),
      el('div', {},
        el('button', { class: 'btn small', type: 'button', disabled: d.page <= 1, onclick: () => go(d.page - 1) }, 'Newer'),
        el('span', { class: 'muted' }, ` Page ${d.page} of ${pages} `),
        el('button', { class: 'btn small', type: 'button', disabled: d.page >= pages, onclick: () => go(d.page + 1) }, 'Older'))));
}

// ---- settings --------------------------------------------------------------------------------

export async function settingsView(host: HTMLElement) {
  loading(host);
  let d: { values: Record<string, number | boolean>; labels: Record<string, string> };
  try { d = await api('GET', '/settings'); } catch (e) { return errorState(host, e, () => settingsView(host)); }
  const numInput = (k: string, min: number, max: number) => field(d.labels[k], el('input', { name: k, type: 'number', min, max, step: 1, required: true, value: String(d.values[k]) }), `${min}–${max}`);
  const retention = el('input', { type: 'checkbox', name: 'retention.enabled', checked: d.values['retention.enabled'] === true });
  const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
  const form = el('form', { class: 'settings' },
    el('section', { class: 'card' }, el('h2', {}, 'Data retention'),
      el('p', { class: 'muted small' }, 'Visitor analytics is always cleaned up daily using the two analytics periods below (the privacy policy promises it). Deleting old enquiries and audit entries stays off until the hotel has agreed how long they are kept.'),
      el('label', { class: 'chk' }, retention, d.labels['retention.enabled']),
      numInput('retention.enquiriesMonths', 6, 120), numInput('retention.auditMonths', 6, 60),
      numInput('retention.eventsDays', 30, 730), numInput('retention.sessionsMonths', 1, 25)),
    el('section', { class: 'card' }, el('h2', {}, 'Visitor analytics'),
      el('p', { class: 'muted small' }, 'Applies to visitors who allowed analytics on the website. Session and live-visitor definitions use these values.'),
      numInput('analytics.sessionTimeoutMin', 5, 120), numInput('analytics.liveWindowMin', 1, 30)),
    el('section', { class: 'card' }, el('h2', {}, 'Email notifications'),
      el('p', { class: 'muted small' }, 'New enquiries are always saved here first. An email copy to the reservations inbox is sent only when an email provider (Resend) API key is set as a secret on the Cloudflare project. Each enquiry shows whether its email was sent.')),
    err, el('div', { class: 'form-actions' }, el('button', { class: 'btn primary', type: 'submit' }, 'Save settings')));
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault(); err.hidden = true;
    const values: Record<string, unknown> = { 'retention.enabled': retention.checked };
    form.querySelectorAll<HTMLInputElement>('input[type=number]').forEach((i) => { values[i.name] = Number(i.value); });
    const changed = Object.fromEntries(Object.entries(values).filter(([k, v]) => d.values[k] !== v));
    if (!Object.keys(changed).length) return toast('Nothing changed.');
    try {
      const r = await api<{ values: typeof d.values }>('PUT', '/settings', { values: changed });
      d.values = r.values; toast('Settings saved.');
    } catch (e) {
      err.textContent = e instanceof ApiError && e.code === 'invalid_setting' ? `“${d.labels[String(e.data.key)] ?? e.data.key}” is out of range.` : errText(e);
      err.hidden = false;
    }
  });
  clear(host).append(el('div', { class: 'page-head' }, el('div', {}, el('h1', {}, 'Settings'), el('p', { class: 'muted' }, 'Changes are recorded in the audit log.'))), form);
}

// ---- own account -----------------------------------------------------------------------------

export function accountView(host: HTMLElement) {
  const me = state.me!.user;
  const cur = el('input', { type: 'password', name: 'current', autocomplete: 'current-password', required: true });
  const next = el('input', { type: 'password', name: 'next', autocomplete: 'new-password', required: true, minlength: 12 });
  const again = el('input', { type: 'password', name: 'again', autocomplete: 'new-password', required: true });
  const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
  const form = el('form', { class: 'card narrow' }, el('h2', {}, 'Change your password'),
    field('Current password', cur), field('New password', next, 'At least 12 characters, mixing letters with numbers or symbols.'), field('Repeat new password', again),
    err, el('button', { class: 'btn primary', type: 'submit' }, 'Change password'),
    el('p', { class: 'muted small' }, 'Changing your password signs you out on every other device.'));
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault(); err.hidden = true;
    if (next.value !== again.value) { err.textContent = 'The new passwords do not match.'; err.hidden = false; return; }
    try { await api('POST', '/me/password', { current: cur.value, next: next.value }); form.reset(); toast('Password changed.'); }
    catch (e) { err.textContent = errText(e); err.hidden = false; }
  });
  clear(host).append(
    el('div', { class: 'page-head' }, el('div', {}, el('h1', {}, 'Your account'))),
    el('section', { class: 'card narrow' }, el('dl', { class: 'dl' },
      el('dt', {}, 'Name'), el('dd', {}, me.name), el('dt', {}, 'Email'), el('dd', {}, me.email), el('dt', {}, 'Role'), el('dd', {}, ROLE_LABEL[me.role] ?? me.role)),
      el('p', { class: 'muted small' }, 'Ask a Super Admin to change your name, email or role.')),
    form);
}
