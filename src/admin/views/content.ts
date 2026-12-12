// Website content: a visual editor on the real pages (text, links, photos/videos, sections,
// cards), page SEO, adding pages from a template (apartments, experiences …), archiving pages,
// and site-wide settings (contact details, WhatsApp, promotion bar). Every change is a draft
// until published; each publish is kept as a revision that can be restored.
import { api, ApiError, el, clear, icon, loading, errorState, emptyState, field, dialog, confirmDialog, toast, fail, fmtDateTime, ago } from '../core';
import { pickMedia, builtinPhotos, scopeName } from './media';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Doc = Record<string, any>;
interface DocView { scope: string; doc: Doc; published: Doc | null; hasDraft: boolean; version: number; draftUpdatedAt: number | null; draftUpdatedBy: string | null; publishedAt: number | null; publishedBy: string | null }
interface Status { scopes: { scope: string; has_draft: number; version: number; draft_updated_at: number | null; published_at: number | null; live: number }[]; site: DocView }

const go = (params: Record<string, string>) => { location.hash = '#/content' + (Object.keys(params).length ? '?' + new URLSearchParams(params) : ''); };
const isAr = (p: string) => p === '/ar' || p.startsWith('/ar/');
const twin = (p: string) => (isAr(p) ? p.replace(/^\/ar(?=\/|$)/, '') || '/' : p === '/' ? '/ar' : '/ar' + p);

async function sitePaths(): Promise<string[]> {
  try {
    const xml = await (await fetch('/sitemap.xml', { credentials: 'same-origin', cache: 'no-store' })).text();
    return [...xml.matchAll(/<loc>https?:\/\/[^/<]+([^<]*)<\/loc>/g)].map((m) => (m[1].replace(/\/$/, '') || '/')).filter((p, i, a) => a.indexOf(p) === i);
  } catch { return []; }
}

function draftBadge(s: { has_draft?: number | boolean; hasDraft?: boolean; version: number }) {
  const draft = !!(s.has_draft ?? s.hasDraft);
  return el('span', { class: 'inline' }, draft ? el('span', { class: 'pill st-pending' }, 'Unpublished changes') : null,
    s.version ? el('span', { class: 'pill st-confirmed' }, `Published v${s.version}`) : null);
}

async function revisionsDialog(scope: string, after: () => void) {
  const list = el('div', {}, el('p', { class: 'muted' }, 'Loading…'));
  dialog({ title: `History · ${scopeName(scope)}`, confirm: 'Close', body: list, onSubmit: () => {} });
  try {
    const r = await api<{ revisions: { id: number; version: number; created_at: number; user_name: string | null; note: string | null; size: number }[] }>('GET', `/cms/revisions?scope=${encodeURIComponent(scope)}`);
    clear(list).appendChild(r.revisions.length ? el('ul', { class: 'list' }, r.revisions.map((v) => el('li', {},
      el('span', {}, el('strong', {}, `Version ${v.version}`), ` · ${fmtDateTime(v.created_at)}${v.user_name ? ' · ' + v.user_name : ''}`, v.note ? el('span', { class: 'muted' }, ` — ${v.note}`) : null),
      el('button', { class: 'btn small', type: 'button', onclick: async () => {
        if (!(await confirmDialog(`Restore version ${v.version}?`, 'Its content becomes your draft. Nothing changes on the live website until you publish.', 'Restore as draft'))) return;
        try { await api('POST', `/cms/revisions/${v.id}/restore`); toast(`Version ${v.version} restored as a draft.`); document.querySelectorAll<HTMLDialogElement>('dialog.dlg').forEach((d) => d.close()); after(); } catch (e) { fail(e); }
      } }, 'Restore'))))
      : emptyState('No published versions yet'));
  } catch (e) { errorState(list, e); }
}

async function publishScopes(scopes: string[]): Promise<boolean> {
  if (!scopes.length) { toast('There are no unpublished changes.'); return false; }
  const note = el('input', { type: 'text', maxlength: 200, placeholder: 'e.g. New summer prices text' });
  return dialog({ title: 'Publish to the live website?', confirm: 'Publish',
    body: [el('p', {}, 'These changes go live within a few seconds:'), el('ul', { class: 'ticks' }, scopes.map((s) => el('li', {}, scopeName(s)))), field('Note for the history (optional)', note)],
    onSubmit: async () => { for (const s of scopes) await api('POST', `/cms/publish?scope=${encodeURIComponent(s)}`, { note: note.value.trim() || undefined }); toast('Published.'); } });
}

export async function contentView(host: HTMLElement, q: URLSearchParams) {
  const page = q.get('page');
  if (page) return editorView(host, page);
  const tab = q.get('tab') ?? 'pages';
  host.append(el('div', { class: 'page-head' }, el('div', {}, el('h1', {}, 'Website content'),
    el('p', { class: 'muted' }, 'Edit the real pages: click any text, photo, button, card or section. Changes stay as a draft until you publish them; every published version can be restored.'))),
  el('div', { class: 'seg tabs', role: 'tablist' }, ([['pages', 'Pages'], ['add', 'Add a page'], ['site', 'Site settings']] as const).map(([id, l]) =>
    el('button', { type: 'button', role: 'tab', class: id === tab ? 'on' : '', 'aria-selected': String(id === tab), onclick: () => go(id === 'pages' ? {} : { tab: id }) }, l))));
  const body = el('div');
  host.appendChild(body);
  loading(body);
  let status: Status, paths: string[];
  try { [status, paths] = await Promise.all([api<Status>('GET', '/cms/status'), sitePaths()]); } catch (e) { return errorState(body, e, () => { clear(host); contentView(host, q); }); }
  clear(body);
  if (tab === 'site') return siteSettings(body, status.site);
  if (tab === 'add') return addPage(body, status.site, paths);
  return pageList(body, status, paths);
}

async function saveSite(site: DocView, doc: Doc) {
  return api<DocView>('PUT', '/cms/doc?scope=site', { doc, base: site.draftUpdatedAt });
}

function pageList(body: HTMLElement, status: Status, paths: string[]) {
  const site = status.site;
  const sd = site.doc;
  const archived: string[] = sd.archived ?? [];
  const added: { path: string; template: string; label: string }[] = sd.pages ?? [];
  const all = [...new Set([...paths, ...added.map((p) => p.path), ...archived])].sort((a, b) => a.localeCompare(b));
  const byScope = new Map(status.scopes.map((s) => [s.scope, s]));
  const pendingSite = site.hasDraft;
  const pendingAll = status.scopes.filter((s) => s.has_draft).map((s) => s.scope);
  if (pendingAll.length) body.appendChild(el('div', { class: 'card notice' },
    el('p', {}, el('strong', {}, `${pendingAll.length} part${pendingAll.length === 1 ? '' : 's'} of the website ha${pendingAll.length === 1 ? 's' : 've'} unpublished changes: `), pendingAll.map(scopeName).join(', ')),
    el('button', { class: 'btn primary small', type: 'button', onclick: async () => { if (await publishScopes(pendingAll)) go({}); } }, 'Publish all')));

  const archive = async (p: string, on: boolean) => {
    const both = [p, twin(p)].filter((x) => all.includes(x));
    if (on && !(await confirmDialog('Take this page offline?', `${both.join(' and ')} will show “page not found”, and links to it in lists will disappear. You can bring it back at any time. The change goes live when you publish site settings.`, 'Archive page', true))) return;
    const next = new Set(archived);
    for (const x of both) { if (on) next.add(x); else next.delete(x); }
    try { await saveSite(site, { ...sd, archived: [...next] }); toast(on ? 'Archived (draft). Publish site settings to apply.' : 'Restored (draft). Publish site settings to apply.'); go({}); } catch (e) { fail(e); }
  };
  const row = (p: string) => {
    const s = byScope.get(p);
    const isAdded = added.find((a) => a.path === p);
    const off = archived.includes(p);
    return el('tr', { class: off ? 'inactive' : '' },
      el('td', {}, el('a', { href: `#/content?page=${encodeURIComponent(p)}`, class: 'mono' }, p), isAdded ? el('span', { class: 'tag' }, 'added') : null, off ? el('span', { class: 'tag' }, 'archived') : null),
      el('td', {}, isAdded?.label ?? ''),
      el('td', {}, s ? draftBadge(s) : el('span', { class: 'muted small' }, 'as built')),
      el('td', { class: 'row-actions' },
        el('a', { class: 'btn small', href: `#/content?page=${encodeURIComponent(p)}` }, icon('content', 14), 'Edit'),
        el('a', { class: 'btn small ghost', href: p, target: '_blank', rel: 'noopener' }, 'View'),
        p === '/' || p === '/ar' ? null : el('button', { class: 'btn small ghost', type: 'button', onclick: () => archive(p, !off) }, off ? 'Restore' : 'Archive')));
  };
  const section = (title: string, list: string[]) => el('section', { class: 'card table-card' }, el('div', { class: 'card-head' }, el('h2', {}, title)),
    el('div', { class: 'table-scroll' }, el('table', { class: 'table' }, el('thead', {}, el('tr', {}, el('th', {}, 'Page'), el('th', {}, 'Name'), el('th', {}, 'Status'), el('th', {}))),
      el('tbody', {}, list.map(row)))));
  const shared = ['*en', '*ar'].map((s) => el('li', {}, el('a', { href: `#/content?page=${encodeURIComponent(s === '*en' ? '/' : '/ar')}&focus=chrome` }, scopeName(s)), ' ', byScope.get(s) ? draftBadge(byScope.get(s)!) : el('span', { class: 'muted small' }, 'as built')));
  body.append(
    el('section', { class: 'card' }, el('h2', {}, 'Header, menu, footer and phone bar'),
      el('p', { class: 'muted small' }, 'These appear on every page. Edit them on any page of the right language — click the menu or footer text in the editor.'), el('ul', { class: 'list' }, shared),
      pendingSite ? el('p', { class: 'warn small' }, 'Site settings have unpublished changes (pages added or archived, contact details, WhatsApp or the promotion bar).') : null),
    section('English pages', all.filter((p) => !isAr(p))),
    section('Arabic pages', all.filter(isAr)));
}

// ---- add a page --------------------------------------------------------------------------------

const KINDS: [string, string, string][] = [
  ['/accommodation', 'Apartment', 'Copies an existing apartment page; the new page also appears in the apartment lists.'],
  ['/experiences', 'Experience', 'Copies an existing experience page; it also appears in experience lists.'],
  ['', 'Other page', 'Copies any page.'],
];

function addPage(body: HTMLElement, site: DocView, paths: string[]) {
  const sd = site.doc;
  const added: { path: string; template: string; label: string; created_at: number }[] = sd.pages ?? [];
  const kind = el('select', { name: 'kind' }, KINDS.map(([v, l]) => el('option', { value: v }, l)));
  const template = el('select', { name: 'template', required: true });
  const slug = el('input', { type: 'text', name: 'slug', required: true, pattern: '[a-z0-9]+(-[a-z0-9]+)*', maxlength: 60, placeholder: 'e.g. garden-studio' });
  const name = el('input', { type: 'text', name: 'label', required: true, maxlength: 120, placeholder: 'e.g. Garden Studio' });
  const hint = el('p', { class: 'muted small' });
  const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
  const fill = () => {
    const dir = kind.value;
    hint.textContent = KINDS.find((k) => k[0] === dir)![2];
    const options = paths.filter((p) => !isAr(p) && (dir ? p.startsWith(dir + '/') : true));
    clear(template).append(...options.map((p) => el('option', { value: p }, p)));
  };
  kind.addEventListener('change', fill);
  fill();
  const form = el('form', { class: 'card narrow' }, el('h2', {}, 'Add a page'),
    el('p', { class: 'muted small' }, 'The new page starts as a copy of the page you choose, in English and Arabic. Then change its text and photos in the editor. It goes live when you publish site settings and the page.'),
    field('Type', kind), hint, field('Copy of', template), field('Name (for the admin)', name), field('Web address', slug, 'Lower-case letters, numbers and hyphens.'), err,
    el('div', { class: 'form-actions' }, el('button', { class: 'btn primary', type: 'submit' }, 'Create draft page')));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    const dir = kind.value || template.value.replace(/\/[^/]*$/, '');
    const en = `${dir}/${slug.value.trim()}`.replace(/^\/\//, '/');
    const pages = [{ path: en, template: template.value, label: name.value.trim(), created_at: Date.now() }];
    const arTemplate = twin(template.value);
    if (paths.includes(arTemplate)) pages.push({ path: twin(en), template: arTemplate, label: name.value.trim() + ' (Arabic)', created_at: Date.now() });
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug.value.trim())) { err.textContent = 'Use lower-case letters, numbers and hyphens for the web address.'; err.hidden = false; return; }
    if (pages.some((p) => paths.includes(p.path) || added.some((a) => a.path === p.path))) { err.textContent = 'A page with this address already exists.'; err.hidden = false; return; }
    try {
      await saveSite(site, { ...sd, pages: [...added, ...pages] });
      toast('Page created as a draft. Edit it now, then publish.');
      go({ page: en });
    } catch (ex) { err.textContent = ex instanceof ApiError ? `Could not create the page (${ex.code}).` : 'Could not create the page.'; err.hidden = false; }
  });
  body.append(form, el('section', { class: 'card' }, el('h2', {}, 'Pages added here'),
    added.length ? el('ul', { class: 'list' }, added.map((p) => el('li', {},
      el('span', {}, el('a', { class: 'mono', href: `#/content?page=${encodeURIComponent(p.path)}` }, p.path), ` · ${p.label} · copy of ${p.template}`),
      el('button', { class: 'btn small danger-ghost', type: 'button', onclick: async () => {
        if (!(await confirmDialog('Delete this added page?', `${p.path} will be removed (its edits are kept in the history). The change goes live when you publish site settings.`, 'Delete page', true))) return;
        try { await saveSite(site, { ...sd, pages: added.filter((a) => a.path !== p.path) }); toast('Removed (draft). Publish site settings to apply.'); go({ tab: 'add' }); } catch (ex) { fail(ex); }
      } }, 'Delete')))) : emptyState('No pages added yet')));
}

// ---- site settings -----------------------------------------------------------------------------

function siteSettings(body: HTMLElement, site: DocView) {
  const d = site.doc;
  const rows = el('div', { class: 'repl' });
  const addRow = (from = '', to = '') => rows.appendChild(el('div', { class: 'row2 repl-row' },
    el('input', { type: 'text', value: from, placeholder: 'Current text, e.g. +20 69 360 0000', maxlength: 120, 'data-from': '' }),
    el('span', { class: 'inline' }, el('input', { type: 'text', value: to, placeholder: 'New text', maxlength: 120, 'data-to': '' }),
      el('button', { class: 'btn small ghost', type: 'button', 'aria-label': 'Remove', onclick: (e: Event) => (e.currentTarget as HTMLElement).closest('.repl-row')!.remove() }, icon('close', 16)))));
  for (const r of d.replace ?? []) addRow(r.from, r.to);
  const wa = el('input', { type: 'text', inputmode: 'numeric', value: d.whatsapp ?? '', placeholder: 'e.g. 201001234567', pattern: '[1-9][0-9]{7,14}', maxlength: 15 });
  const p = d.promo ?? {};
  const active = el('input', { type: 'checkbox', checked: !!p.active });
  const from = el('input', { type: 'date', value: p.from ?? '' }), to = el('input', { type: 'date', value: p.to ?? '' });
  const lang = (l: 'en' | 'ar') => {
    const v = p[l] ?? {};
    return {
      text: el('input', { type: 'text', value: v.text ?? '', maxlength: 200, dir: l === 'ar' ? 'rtl' : null }),
      label: el('input', { type: 'text', value: v.label ?? '', maxlength: 40, dir: l === 'ar' ? 'rtl' : null }),
      href: el('input', { type: 'text', value: v.href ?? '', maxlength: 500, placeholder: l === 'ar' ? '/ar/offers' : '/offers' }),
    };
  };
  const en = lang('en'), ar = lang('ar');
  const err = el('p', { class: 'form-error', role: 'alert', hidden: true });
  const collect = (): Doc => ({
    ...d,
    replace: [...rows.querySelectorAll('.repl-row')].map((r) => ({ from: (r.querySelector('[data-from]') as HTMLInputElement).value.trim(), to: (r.querySelector('[data-to]') as HTMLInputElement).value.trim() })).filter((r) => r.from || r.to),
    whatsapp: wa.value.replace(/\D/g, '') || null,
    promo: { active: active.checked, from: from.value || undefined, to: to.value || undefined,
      en: en.text.value.trim() ? { text: en.text.value.trim(), label: en.label.value.trim() || undefined, href: en.href.value.trim() || undefined } : undefined,
      ar: ar.text.value.trim() ? { text: ar.text.value.trim(), label: ar.label.value.trim() || undefined, href: ar.href.value.trim() || undefined } : undefined },
  });
  const save = async () => {
    err.hidden = true;
    try { await saveSite(site, collect()); toast('Saved as a draft.'); go({ tab: 'site' }); return true; } catch (e) {
      err.textContent = e instanceof ApiError && e.code === 'invalid' ? `Please check “${String(e.data.field ?? 'the values')}”. Contact replacements need at least 5 characters; WhatsApp is digits only with the country code; links must start with /, https://, tel: or mailto:.` : e instanceof ApiError ? `Could not save (${e.code}).` : 'Could not save.';
      err.hidden = false; return false;
    }
  };
  body.append(el('form', { class: 'card', onsubmit: (e: Event) => { e.preventDefault(); save(); } },
    el('div', { class: 'card-head' }, el('h2', {}, 'Site settings'), draftBadge(site)),
    site.hasDraft ? el('p', { class: 'warn small' }, `Unpublished changes saved ${site.draftUpdatedAt ? ago(site.draftUpdatedAt) : ''}${site.draftUpdatedBy ? ' by ' + site.draftUpdatedBy : ''}.`) : null,
    el('h3', {}, 'Contact details'),
    el('p', { class: 'muted small' }, 'Replace a phone number, email address or other contact text everywhere on the website (both languages, including phone links). Enter it exactly as it appears now.'),
    rows, el('button', { class: 'btn small', type: 'button', onclick: () => addRow() }, '+ Add a replacement'),
    el('h3', {}, 'WhatsApp'),
    field('WhatsApp number', wa, 'International format, digits only (country code first). When set, WhatsApp buttons appear in the footer and the phone action bar. Leave empty to hide them. Only use a number someone answers.'),
    el('h3', {}, 'Promotion bar'),
    el('label', { class: 'chk' }, active, 'Show the promotion bar'),
    el('div', { class: 'row2' }, field('From (optional)', from), field('Until (optional)', to)),
    el('div', { class: 'row2' },
      el('div', {}, el('h4', {}, 'English'), field('Message', en.text), field('Link text', en.label), field('Link', en.href)),
      el('div', {}, el('h4', {}, 'Arabic'), field('Message', ar.text), field('Link text', ar.label), field('Link', ar.href))),
    err,
    el('div', { class: 'inline wrap form-actions' },
      el('button', { class: 'btn ghost', type: 'button', onclick: () => revisionsDialog('site', () => go({ tab: 'site' })) }, 'History'),
      site.hasDraft ? el('button', { class: 'btn ghost', type: 'button', onclick: async () => {
        if (!(await confirmDialog('Discard unpublished changes?', 'Site settings go back to what is live now.', 'Discard', true))) return;
        try { await api('POST', '/cms/discard?scope=site'); go({ tab: 'site' }); } catch (e) { fail(e); }
      } }, 'Discard changes') : null,
      el('button', { class: 'btn', type: 'submit' }, 'Save draft'),
      el('button', { class: 'btn primary', type: 'button', onclick: async () => { if (await save() && await publishScopes(['site'])) go({ tab: 'site' }); } }, 'Save and publish'))));
}

// ---- visual editor -------------------------------------------------------------------------------

const EDITOR_CSS = `
[data-cms-hover]{outline:2px dashed #10aceb!important;outline-offset:2px;cursor:pointer}
[data-cms-selected]{outline:3px solid #0b6fa4!important;outline-offset:2px}
[contenteditable=true]{outline:3px solid #f95521!important;outline-offset:3px;cursor:text;background:rgb(255 255 255/.6)}
.cms-hidden-preview{opacity:.25!important}`;
const SELECTOR = '[data-cms],[data-cms-img],[data-cms-link],[data-cms-item],[data-cms-section]';
const WIDTH: Record<string, number> = { desktop: 1280, tablet: 820, mobile: 390 };

async function editorView(host: HTMLElement, path: string) {
  const locale = isAr(path) ? 'ar' : 'en';
  const scopes = { page: path, chrome: '*' + locale };
  const docs: Record<string, DocView> = {};
  const dirty = new Set<string>();
  loading(host, 'Opening the editor…');
  try {
    const [a, b] = await Promise.all([api<DocView>('GET', `/cms/doc?scope=${encodeURIComponent(scopes.page)}`), api<DocView>('GET', `/cms/doc?scope=${encodeURIComponent(scopes.chrome)}`)]);
    docs[scopes.page] = a; docs[scopes.chrome] = b;
  } catch (e) { return errorState(host, e); }
  clear(host);

  let device = 'desktop';
  const frame = el('iframe', { class: 'ed-frame', title: `Editing ${path}`, src: `${path}?cms_preview=1` });
  const stage = el('div', { class: 'ed-stage' }, frame);
  const panel = el('aside', { class: 'ed-panel card' });
  const saveBtn = el('button', { class: 'btn', type: 'button', disabled: true, onclick: () => save() }, 'Save draft');
  const pubBtn = el('button', { class: 'btn primary', type: 'button', onclick: () => publish() }, 'Publish');
  const state = el('span', { class: 'muted small ed-state' });
  const deviceSeg = el('div', { class: 'seg' }, Object.keys(WIDTH).map((d) => el('button', { type: 'button', class: d === device ? 'on' : '', onclick: (e: Event) => {
    device = d; deviceSeg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); fit();
  } }, d[0].toUpperCase() + d.slice(1))));
  host.append(
    el('div', { class: 'ed-bar card' },
      el('a', { class: 'btn small ghost', href: '#/content' }, '← Pages'),
      el('strong', { class: 'mono ed-path' }, path), state,
      el('span', { class: 'ed-actions' }, deviceSeg,
        el('a', { class: 'btn small ghost', href: `${path}?cms_preview=1`, target: '_blank', rel: 'noopener', title: 'Open the draft in a new tab' }, 'Preview'),
        el('button', { class: 'btn small ghost', type: 'button', onclick: () => history() }, 'History'),
        el('button', { class: 'btn small ghost', type: 'button', onclick: () => discard() }, 'Discard'),
        saveBtn, pubBtn)),
    el('div', { class: 'ed-layout' }, stage, panel));

  const refreshState = () => {
    const pending = Object.values(docs).filter((d) => d.hasDraft).length;
    saveBtn.disabled = !dirty.size;
    state.textContent = dirty.size ? 'Unsaved changes' : pending ? 'Draft saved · not published yet' : 'Everything is published';
  };
  refreshState();
  const onUnload = (e: BeforeUnloadEvent) => { if (dirty.size && frame.isConnected) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', onUnload);
  window.addEventListener('hashchange', function off() {
    if (dirty.size && !frame.isConnected) toast('Unsaved changes on the previous page were not saved.', 'err');
    window.removeEventListener('hashchange', off); window.removeEventListener('beforeunload', onUnload);
  });

  const fit = () => {
    const w = WIDTH[device];
    const k = Math.min(1, (stage.clientWidth - 2) / w);
    frame.style.width = `${w}px`;
    frame.style.height = `${Math.round((stage.clientHeight || 800) / k)}px`;
    frame.style.transform = `scale(${k})`;
  };
  new ResizeObserver(fit).observe(stage);

  const docFor = (scope: string) => docs[scope].doc;
  const change = (scope: string, fn: (d: Doc) => void) => { fn(docFor(scope)); dirty.add(scope); refreshState(); };
  const scopeOf = (n: Element) => (n.closest('main') ? scopes.page : scopes.chrome);
  let selected: HTMLElement | null = null;

  async function save(reload = true) {
    for (const s of [...dirty]) {
      try {
        docs[s] = await api<DocView>('PUT', `/cms/doc?scope=${encodeURIComponent(s)}`, { doc: docs[s].doc, base: docs[s].draftUpdatedAt });
        dirty.delete(s);
      } catch (e) {
        if (e instanceof ApiError && e.code === 'stale') {
          toast(`Someone else saved ${scopeName(s)} meanwhile. Reloading their version — please repeat your change.`, 'err');
          docs[s] = await api<DocView>('GET', `/cms/doc?scope=${encodeURIComponent(s)}`); dirty.delete(s);
        } else { fail(e); refreshState(); return false; }
      }
    }
    refreshState();
    if (reload) reloadFrame();
    return true;
  }
  async function publish() {
    if (dirty.size && !(await save(false))) return;
    if (await publishScopes(Object.values(docs).filter((d) => d.hasDraft).map((d) => d.scope))) {
      for (const s of Object.keys(docs)) docs[s] = await api<DocView>('GET', `/cms/doc?scope=${encodeURIComponent(s)}`);
      refreshState(); reloadFrame();
    }
  }
  async function discard() {
    const withDrafts = Object.values(docs).filter((d) => d.hasDraft).map((d) => d.scope);
    if (!withDrafts.length && !dirty.size) { toast('There are no unpublished changes.'); return; }
    if (!(await confirmDialog('Discard all unpublished changes?', `This resets ${[...new Set([...withDrafts, ...dirty])].map(scopeName).join(' and ')} to what is live now.`, 'Discard', true))) return;
    try {
      for (const s of withDrafts) await api('POST', `/cms/discard?scope=${encodeURIComponent(s)}`);
      for (const s of Object.keys(docs)) docs[s] = await api<DocView>('GET', `/cms/doc?scope=${encodeURIComponent(s)}`);
      dirty.clear(); refreshState(); reloadFrame();
    } catch (e) { fail(e); }
  }
  function history() {
    const pick = el('div', { class: 'inline wrap' }, [scopes.page, scopes.chrome].map((s) => el('button', { class: 'btn', type: 'button', onclick: () => {
      document.querySelectorAll<HTMLDialogElement>('dialog.dlg').forEach((d) => d.close());
      revisionsDialog(s, async () => { docs[s] = await api<DocView>('GET', `/cms/doc?scope=${encodeURIComponent(s)}`); refreshState(); reloadFrame(); });
    } }, scopeName(s))));
    dialog({ title: 'Which history?', confirm: 'Close', body: pick });
  }

  let scrollY = 0;
  function reloadFrame() {
    try { scrollY = frame.contentWindow?.scrollY ?? 0; } catch { scrollY = 0; }
    selected = null;
    frame.src = `${path}?cms_preview=1&t=${Date.now()}`;
  }

  frame.addEventListener('load', () => {
    const doc = frame.contentDocument;
    if (!doc) return;
    fit();
    const style = doc.createElement('style'); style.textContent = EDITOR_CSS; doc.head.appendChild(style);
    frame.contentWindow?.scrollTo(0, scrollY);
    let hover: Element | null = null;
    doc.addEventListener('mouseover', (e) => {
      const t = (e.target as Element).closest?.(SELECTOR);
      if (hover && hover !== t) hover.removeAttribute('data-cms-hover');
      if (t && !t.closest('[contenteditable=true]')) { t.setAttribute('data-cms-hover', ''); hover = t; }
    });
    doc.addEventListener('click', (e) => {
      const target = e.target as Element;
      if (target.closest?.('[contenteditable=true]')) return; // typing inside the text being edited
      e.preventDefault(); e.stopPropagation();
      const t = target.closest?.<HTMLElement>(SELECTOR);
      if (t) select(t);
    }, true);
    doc.addEventListener('submit', (e) => e.preventDefault(), true);
    showPanel();
  });

  function select(t: HTMLElement) {
    finishEditing();
    selected?.removeAttribute('data-cms-selected');
    selected = t;
    t.setAttribute('data-cms-selected', '');
    showPanel();
  }

  let editing: { el: HTMLElement; scope: string; key: string } | null = null;
  function finishEditing() {
    if (!editing) return;
    const { el: n, scope, key } = editing;
    n.contentEditable = 'false'; n.removeAttribute('contenteditable');
    change(scope, (d) => { d.text = { ...(d.text ?? {}), [key]: n.innerHTML.trim() }; });
    editing = null;
  }

  function showPanel() {
    clear(panel);
    const pdoc = docFor(scopes.page);
    const fdoc = frame.contentDocument;
    if (!selected || !fdoc) {
      panel.append(el('h2', {}, 'How to edit'),
        el('ul', { class: 'ticks small' }, el('li', {}, 'Click any text, photo, button, card or section on the page.'),
          el('li', {}, 'Options for what you clicked appear here.'), el('li', {}, '“Save draft” keeps your changes without publishing; “Publish” puts them live.')),
        seoBox(pdoc), hiddenBox(pdoc));
      return;
    }
    const t = selected;
    const textEl = t.closest<HTMLElement>('[data-cms]');
    const linkEl = t.closest<HTMLAnchorElement>('a[data-cms-link]') ?? (t.matches('[data-cms-link]') ? t as HTMLAnchorElement : null);
    const imgEl = t.closest<HTMLElement>('[data-cms-img]');
    const itemEl = t.closest<HTMLElement>('[data-cms-item]');
    const secEl = t.closest<HTMLElement>('[data-cms-section]');
    const blocks: HTMLElement[] = [];

    if (textEl) {
      const key = textEl.dataset.cms!, scope = scopeOf(textEl);
      const custom = docFor(scope).text?.[key] !== undefined;
      const tools = el('div', { class: 'inline wrap', hidden: true },
        ...([['bold', 'B'], ['italic', 'I']] as const).map(([cmd, l]) => el('button', { class: 'btn small', type: 'button', onmousedown: (e: Event) => { e.preventDefault(); fdoc.execCommand(cmd); } }, l)),
        el('button', { class: 'btn small', type: 'button', onmousedown: (e: Event) => {
          e.preventDefault();
          const href = prompt('Link address (https://…, /page, tel:… or mailto:…)');
          if (href) fdoc.execCommand('createLink', false, href);
        } }, 'Link'),
        el('button', { class: 'btn small', type: 'button', onmousedown: (e: Event) => { e.preventDefault(); fdoc.execCommand('removeFormat'); fdoc.execCommand('unlink'); } }, 'Clear formatting'),
        el('button', { class: 'btn small primary', type: 'button', onclick: () => { finishEditing(); tools.hidden = true; } }, 'Done'));
      blocks.push(el('section', {}, el('h3', {}, 'Text'), el('p', { class: 'muted small' }, scope === scopes.chrome ? 'Shared header/footer text: the change applies to every page in this language.' : 'Only this page.'),
        el('div', { class: 'inline wrap' },
          el('button', { class: 'btn small primary', type: 'button', onclick: () => {
            textEl.contentEditable = 'true'; textEl.focus(); editing = { el: textEl, scope, key }; tools.hidden = false;
          } }, 'Edit text'),
          custom ? el('button', { class: 'btn small ghost', type: 'button', onclick: () => { change(scope, (d) => { delete d.text[key]; }); save(); } }, 'Back to original') : null),
        tools));
    }
    if (imgEl) {
      const key = imgEl.dataset.cmsImg!, scope = scopeOf(imgEl);
      const ref = docFor(scope).img?.[key];
      const w = imgEl.getBoundingClientRect().width * (1280 / (frame.contentWindow?.innerWidth || 1280));
      blocks.push(el('section', {}, el('h3', {}, 'Photo / video'),
        ref ? el('p', { class: 'muted small' }, `Changed: ${ref.m ? 'media library file' : 'website photo “' + ref.b + '”'}.`) : null,
        el('div', { class: 'inline wrap' },
          el('button', { class: 'btn small primary', type: 'button', onclick: async () => {
            const p = await pickMedia({ allowVideo: true, slotWidth: w });
            if (!p) return;
            change(scope, (d) => { d.img = { ...(d.img ?? {}), [key]: 'm' in p ? { m: p.m } : { b: p.b } }; });
            await save();
          } }, 'Choose…'),
          ref ? el('button', { class: 'btn small ghost', type: 'button', onclick: () => { change(scope, (d) => { delete d.img[key]; }); save(); } }, 'Back to original') : null)));
    }
    if (linkEl) {
      const key = linkEl.dataset.cmsLink!, scope = scopeOf(linkEl);
      const input = el('input', { type: 'text', value: docFor(scope).link?.[key] ?? linkEl.getAttribute('href') ?? '', maxlength: 500 });
      blocks.push(el('section', {}, el('h3', {}, 'Button / link destination'),
        field('Goes to', input, '/page, https://…, tel:+20…, mailto:…'),
        el('div', { class: 'inline wrap' },
          el('button', { class: 'btn small primary', type: 'button', onclick: () => {
            const v = input.value.trim();
            if (!/^(\/(?!\/)|https:\/\/|tel:|mailto:|#|\?)/i.test(v)) { toast('Links must start with /, https://, tel:, mailto: or #.', 'err'); return; }
            change(scope, (d) => { d.link = { ...(d.link ?? {}), [key]: v }; }); linkEl.setAttribute('href', v);
          } }, 'Apply'),
          docFor(scope).link?.[key] ? el('button', { class: 'btn small ghost', type: 'button', onclick: () => { change(scope, (d) => { delete d.link[key]; }); save(); } }, 'Back to original') : null)));
    }
    if (itemEl && itemEl.closest('main')) {
      const key = itemEl.dataset.cmsItem!;
      const list = itemEl.closest<HTMLElement>('[data-cms-list]')!;
      const listKey = list.dataset.cmsList!;
      const siblings = () => [...list.children].filter((c): c is HTMLElement => c instanceof fdoc.defaultView!.HTMLElement && !!(c as HTMLElement).dataset.cmsItem);
      const move = (dir: -1 | 1) => {
        const sib = siblings(); const i = sib.indexOf(itemEl); const j = i + dir;
        if (j < 0 || j >= sib.length) return;
        if (dir < 0) sib[j].before(itemEl); else sib[j].after(itemEl);
        change(scopes.page, (d) => { d.order = { ...(d.order ?? {}), [listKey]: siblings().map((s) => s.dataset.cmsItem!) }; });
      };
      const isClone = key.includes('~');
      blocks.push(el('section', {}, el('h3', {}, 'Card / list item'),
        el('div', { class: 'inline wrap' },
          el('button', { class: 'btn small', type: 'button', onclick: () => move(-1) }, '↑ Move up'),
          el('button', { class: 'btn small', type: 'button', onclick: () => move(1) }, '↓ Move down'),
          isClone ? null : el('button', { class: 'btn small', type: 'button', onclick: () => {
            change(scopes.page, (d) => { const c = { ...(d.clones ?? {}) }; c[listKey] = [...(c[listKey] ?? []), { id: 'c' + Math.random().toString(36).slice(2, 8), from: key }]; d.clones = c; });
            save();
          } }, 'Duplicate'),
          isClone ? el('button', { class: 'btn small danger-ghost', type: 'button', onclick: async () => {
            if (!(await confirmDialog('Delete this copy?', 'The duplicated card is removed (when you publish).', 'Delete', true))) return;
            const id = key.split('~').pop();
            change(scopes.page, (d) => { for (const l of Object.keys(d.clones ?? {})) d.clones[l] = d.clones[l].filter((c: Doc) => c.id !== id); });
            save();
          } }, 'Delete copy') : el('button', { class: 'btn small danger-ghost', type: 'button', onclick: async () => {
            if (!(await confirmDialog('Hide this item?', 'It is removed from the page when you publish. You can show it again from the editor panel.', 'Hide', true))) return;
            change(scopes.page, (d) => { d.hide = [...new Set([...(d.hide ?? []), key])]; }); itemEl.classList.add('cms-hidden-preview');
          } }, 'Hide'))));
    }
    if (secEl) {
      const key = secEl.dataset.cmsSection!;
      const main = secEl.parentElement!;
      const secs = () => [...main.children].filter((c) => (c as HTMLElement).dataset?.cmsSection) as HTMLElement[];
      const move = (dir: -1 | 1) => {
        const sib = secs(); const i = sib.indexOf(secEl); const j = i + dir;
        if (j < 0 || j >= sib.length) return;
        if (dir < 0) sib[j].before(secEl); else sib[j].after(secEl);
        secEl.scrollIntoView({ block: 'center' });
        change(scopes.page, (d) => { d.order = { ...(d.order ?? {}), main: secs().map((s) => s.dataset.cmsSection!) }; });
      };
      const heading = secEl.querySelector('h1, h2, h3')?.textContent?.trim().slice(0, 50);
      blocks.push(el('section', {}, el('h3', {}, 'Section'), heading ? el('p', { class: 'muted small' }, `“${heading}”`) : null,
        el('div', { class: 'inline wrap' },
          el('button', { class: 'btn small', type: 'button', onclick: () => move(-1) }, '↑ Move up'),
          el('button', { class: 'btn small', type: 'button', onclick: () => move(1) }, '↓ Move down'),
          el('button', { class: 'btn small danger-ghost', type: 'button', onclick: async () => {
            if (!(await confirmDialog('Hide this section?', 'The whole section is removed from the page when you publish. You can show it again later.', 'Hide section', true))) return;
            change(scopes.page, (d) => { d.hide = [...new Set([...(d.hide ?? []), key])]; }); secEl.classList.add('cms-hidden-preview');
          } }, 'Hide section'))));
    }
    panel.append(el('div', { class: 'card-head' }, el('h2', {}, 'Selected'), el('button', { class: 'btn small ghost', type: 'button', onclick: () => { finishEditing(); selected?.removeAttribute('data-cms-selected'); selected = null; showPanel(); } }, 'Close')),
      ...(blocks.length ? blocks : [el('p', { class: 'muted' }, 'This element cannot be edited here.')]),
      seoBox(pdoc), hiddenBox(pdoc));
  }

  function seoBox(d: Doc) {
    const fdoc = frame.contentDocument;
    const title = el('input', { type: 'text', maxlength: 90, value: d.seo?.title ?? fdoc?.title ?? '' });
    const desc = el('textarea', { rows: 3, maxlength: 300 }, d.seo?.description ?? fdoc?.querySelector('meta[name="description"]')?.getAttribute('content') ?? '');
    return el('details', { class: 'ed-box' }, el('summary', {}, 'Search engines (SEO)'),
      field('Page title', title, 'Shown in Google results and the browser tab. About 50–60 characters.'),
      field('Description', desc, 'About 150 characters.'),
      el('button', { class: 'btn small', type: 'button', onclick: () => change(scopes.page, (x) => { x.seo = { title: title.value.trim() || undefined, description: desc.value.trim() || undefined }; }) }, 'Apply'));
  }
  function hiddenBox(d: Doc) {
    const hidden: string[] = d.hide ?? [];
    if (!hidden.length) return el('div', { hidden: true });
    return el('details', { class: 'ed-box', open: true }, el('summary', {}, `Hidden on this page (${hidden.length})`),
      el('ul', { class: 'list' }, hidden.map((k) => el('li', {}, el('span', { class: 'mono small' }, k.startsWith('s') ? 'Section ' + k : 'Item ' + k),
        el('button', { class: 'btn small', type: 'button', onclick: () => { change(scopes.page, (x) => { x.hide = x.hide.filter((h: string) => h !== k); }); save(); } }, 'Show again')))));
  }

  // Warm the built-in photo list so the picker opens instantly.
  builtinPhotos();
}
