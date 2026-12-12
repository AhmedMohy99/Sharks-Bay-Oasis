// Admin → Settings. Each setting has a default and a validator; unknown keys are refused.
import { HttpError } from './http';

interface Def { def: unknown; check: (v: unknown) => boolean; label: string }
const int = (min: number, max: number) => (v: unknown) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

export const SETTINGS: Record<string, Def> = {
  'analytics.sessionTimeoutMin': { def: 30, check: int(5, 120), label: 'Session ends after this many minutes without activity' },
  'analytics.liveWindowMin': { def: 5, check: int(1, 30), label: '“Live” means active within this many minutes' },
  'retention.enabled': { def: false, check: (v) => typeof v === 'boolean', label: 'Delete old enquiries and audit entries automatically (visitor analytics is always pruned)' },
  'retention.eventsDays': { def: 90, check: int(30, 730), label: 'Raw analytics events kept (days)' },
  'retention.sessionsMonths': { def: 13, check: int(1, 25), label: 'Sessions and visitor profiles kept (months)' },
  'retention.enquiriesMonths': { def: 24, check: int(6, 120), label: 'Enquiries kept after the stay or submission (months)' },
  'retention.auditMonths': { def: 24, check: int(6, 60), label: 'Audit log kept (months)' },
};

export async function getSettings(db: D1Database): Promise<Record<string, unknown>> {
  const rows = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>();
  const out: Record<string, unknown> = Object.fromEntries(Object.entries(SETTINGS).map(([k, d]) => [k, d.def]));
  for (const r of rows.results) if (r.key in SETTINGS) { try { out[r.key] = JSON.parse(r.value); } catch { /* keep default */ } }
  return out;
}

export async function saveSettings(db: D1Database, userId: number, changes: Record<string, unknown>) {
  const keys = Object.keys(changes);
  if (!keys.length) return [];
  for (const k of keys) if (!(k in SETTINGS) || !SETTINGS[k].check(changes[k])) throw new HttpError(422, 'invalid_setting', { key: k });
  const now = Date.now();
  await db.batch(keys.map((k) => db.prepare(
    'INSERT INTO settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by',
  ).bind(k, JSON.stringify(changes[k]), now, userId)));
  return keys;
}

const MONTH = 30.44 * 86_400_000;

/** Daily housekeeping, run opportunistically from the admin (Pages has no scheduler). */
export async function maintenance(db: D1Database): Promise<Record<string, number> | null> {
  const now = Date.now();
  const last = await db.prepare("SELECT value FROM settings WHERE key = 'maintenance.lastRun'").first<{ value: string }>();
  if (last && now - Number(JSON.parse(last.value)) < 86_400_000) return null;
  await db.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('maintenance.lastRun', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
    .bind(JSON.stringify(now), now).run();
  const s = await getSettings(db);
  const removed: Record<string, number> = {};
  const r1 = await db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?').bind(now).run();
  const r2 = await db.prepare('DELETE FROM login_attempts WHERE ts < ?').bind(now - 86_400_000).run();
  removed.sessions = r1.meta.changes ?? 0;
  removed.loginAttempts = r2.meta.changes ?? 0;
  // Visitor analytics is always pruned (the privacy policy promises it), whatever retention.enabled says.
  // Sessions linked to an enquiry keep their summary row so the enquiry's attribution survives.
  const r4 = await db.prepare('DELETE FROM a_events WHERE ts < ?').bind(now - (s['retention.eventsDays'] as number) * 86_400_000).run();
  const sessCut = now - (s['retention.sessionsMonths'] as number) * MONTH;
  const r5 = await db.prepare('DELETE FROM a_sessions WHERE last_at < ? AND enquiry_id IS NULL').bind(sessCut).run();
  await db.prepare('DELETE FROM a_visitors WHERE last_seen < ? AND id NOT IN (SELECT visitor_id FROM a_sessions)').bind(sessCut).run();
  removed.analyticsEvents = r4.meta.changes ?? 0;
  removed.analyticsSessions = r5.meta.changes ?? 0;
  if (s['retention.enabled'] === true) {
    const cutoffDay = new Date(now - (s['retention.enquiriesMonths'] as number) * MONTH).toISOString().slice(0, 10);
    const cutoffMs = now - (s['retention.enquiriesMonths'] as number) * MONTH;
    const old = await db.prepare(
      'SELECT id FROM enquiries WHERE (check_out IS NOT NULL AND check_out < ?) OR (check_out IS NULL AND created_at < ?) LIMIT 500',
    ).bind(cutoffDay, cutoffMs).all<{ id: number }>();
    const ids = old.results.map((r) => r.id);
    if (ids.length) {
      const ph = ids.map(() => '?').join(',');
      await db.batch([
        db.prepare(`DELETE FROM notifications WHERE enquiry_id IN (${ph})`).bind(...ids),
        db.prepare(`DELETE FROM enquiry_events WHERE enquiry_id IN (${ph})`).bind(...ids),
        db.prepare(`DELETE FROM enquiries WHERE id IN (${ph})`).bind(...ids),
      ]);
    }
    removed.enquiries = ids.length;
    const r3 = await db.prepare('DELETE FROM audit_log WHERE ts < ?').bind(now - (s['retention.auditMonths'] as number) * MONTH).run();
    removed.audit = r3.meta.changes ?? 0;
    await db.prepare("INSERT INTO audit_log (ts, action, detail) VALUES (?, 'retention.purge', ?)").bind(now, JSON.stringify(removed)).run();
  }
  return removed;
}
