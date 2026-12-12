// Admin → Website content. Each scope (page, shared header/footer, site settings) has a draft
// and a published version; publishing keeps a revision that can be restored later.
import { HttpError, readJson, cleanText } from './http';
import { audit, need } from './auth';
import { on, ok } from './router';
import { cleanDoc, isScope, type Doc } from './cms-model';

interface DocRow { scope: string; draft: string; has_draft: number; published: string | null; draft_updated_at: number | null; draft_updated_by: string | null; published_at: number | null; published_by: string | null; version: number }

const scopeOf = (url: URL) => {
  const s = url.searchParams.get('scope');
  if (!isScope(s)) throw new HttpError(422, 'invalid', { field: 'scope' });
  return s;
};
const parse = (s: string | null): Doc => { try { return s ? JSON.parse(s) : {}; } catch { return {}; } };
const getRow = (db: D1Database, scope: string) => db.prepare('SELECT * FROM cms_docs WHERE scope = ?').bind(scope).first<DocRow>();

function view(scope: string, r: DocRow | null) {
  const published = r?.published ? parse(r.published) : null;
  return {
    scope,
    doc: r?.has_draft ? parse(r.draft) : published ?? {},
    published,
    hasDraft: !!r?.has_draft,
    version: r?.version ?? 0,
    draftUpdatedAt: r?.draft_updated_at ?? null, draftUpdatedBy: r?.draft_updated_by ?? null,
    publishedAt: r?.published_at ?? null, publishedBy: r?.published_by ?? null,
  };
}

on('GET', '/cms/status', async (ctx, _r, _u, _p, db) => {
  need(ctx, 'content.edit');
  const rows = await db.prepare('SELECT scope, has_draft, version, draft_updated_at, published_at, published IS NOT NULL AS live FROM cms_docs').all();
  const site = await getRow(db, 'site');
  return ok({ scopes: rows.results, site: view('site', site) });
});

on('GET', '/cms/doc', async (ctx, _r, url, _p, db) => {
  need(ctx, 'content.edit');
  const scope = scopeOf(url);
  return ok(view(scope, await getRow(db, scope)));
});

// Save the draft. `base` is the draftUpdatedAt the editor started from (409 if someone else saved since).
on('PUT', '/cms/doc', async (ctx, req, url, _p, db) => {
  need(ctx, 'content.edit');
  const scope = scopeOf(url);
  const b = await readJson(req, 512 * 1024);
  const doc = cleanDoc(scope, b.doc);
  const row = await getRow(db, scope);
  if (row && (b.base ?? null) !== (row.draft_updated_at ?? null)) throw new HttpError(409, 'stale');
  const body = JSON.stringify(doc), now = Date.now();
  const same = row?.published === body;
  await db.prepare(`INSERT INTO cms_docs (scope, draft, has_draft, draft_updated_at, draft_updated_by) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(scope) DO UPDATE SET draft = excluded.draft, has_draft = excluded.has_draft, draft_updated_at = excluded.draft_updated_at, draft_updated_by = excluded.draft_updated_by`)
    .bind(scope, same ? '{}' : body, same ? 0 : 1, now, ctx.user.name).run();
  return ok(view(scope, await getRow(db, scope)));
});

on('POST', '/cms/publish', async (ctx, req, url, _p, db) => {
  need(ctx, 'content.edit');
  const scope = scopeOf(url);
  const b = (await req.clone().text()).trim() ? await readJson(req, 4096) : {}; // the note is optional
  const row = await getRow(db, scope);
  if (!row?.has_draft) throw new HttpError(422, 'nothing_to_publish');
  const doc = cleanDoc(scope, parse(row.draft)); // re-validated at publish time
  const body = JSON.stringify(doc), now = Date.now(), version = row.version + 1;
  const note = cleanText(b.note, 200) ?? null;
  await db.batch([
    db.prepare("UPDATE cms_docs SET published = ?, draft = '{}', has_draft = 0, published_at = ?, published_by = ?, version = ? WHERE scope = ?").bind(body, now, ctx.user.name, version, scope),
    db.prepare('INSERT INTO cms_revisions (scope, version, body, created_at, user_name, note) VALUES (?, ?, ?, ?, ?, ?)').bind(scope, version, body, now, ctx.user.name, note),
  ]);
  await audit(db, ctx.user, 'content.publish', { type: 'content', id: scope }, { version, note }, ctx.ipHash);
  return ok(view(scope, await getRow(db, scope)));
});

on('POST', '/cms/discard', async (ctx, _req, url, _p, db) => {
  need(ctx, 'content.edit');
  const scope = scopeOf(url);
  await db.prepare("UPDATE cms_docs SET draft = '{}', has_draft = 0, draft_updated_at = ?, draft_updated_by = ? WHERE scope = ?").bind(Date.now(), ctx.user.name, scope).run();
  await audit(db, ctx.user, 'content.discard', { type: 'content', id: scope }, undefined, ctx.ipHash);
  return ok(view(scope, await getRow(db, scope)));
});

on('GET', '/cms/revisions', async (ctx, _r, url, _p, db) => {
  need(ctx, 'content.edit');
  const scope = scopeOf(url);
  const rows = await db.prepare('SELECT id, version, created_at, user_name, note, length(body) AS size FROM cms_revisions WHERE scope = ? ORDER BY version DESC LIMIT 100').bind(scope).all();
  return ok({ revisions: rows.results });
});

// Restoring copies an old version into the draft; it goes live when published.
on('POST', '/cms/revisions/:id/restore', async (ctx, _req, _u, [id], db) => {
  need(ctx, 'content.edit');
  const rev = await db.prepare('SELECT scope, version, body FROM cms_revisions WHERE id = ?').bind(Number(id)).first<{ scope: string; version: number; body: string }>();
  if (!rev) throw new HttpError(404, 'not_found');
  const now = Date.now();
  await db.prepare('UPDATE cms_docs SET draft = ?, has_draft = 1, draft_updated_at = ?, draft_updated_by = ? WHERE scope = ?').bind(rev.body, now, ctx.user.name, rev.scope).run();
  await audit(db, ctx.user, 'content.restore', { type: 'content', id: rev.scope }, { version: rev.version }, ctx.ipHash);
  return ok(view(rev.scope, await getRow(db, rev.scope)));
});
