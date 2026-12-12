// Dashboard time zone. Timestamps are stored as UTC epoch milliseconds; reports and
// date filters use Cairo calendar days. Egypt observes summer time again since 2023
// (UTC+3 from late April to late October), so the offset is looked up, never fixed.
export const TZ = 'Africa/Cairo';

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const partsFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

/** Cairo calendar day (YYYY-MM-DD) of an epoch-ms timestamp. */
export const cairoDay = (ms: number) => dayFmt.format(new Date(ms));

/** Cairo's UTC offset in ms at a given instant. */
export function cairoOffset(ms: number): number {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/** Epoch ms of 00:00 Cairo time on the given day (YYYY-MM-DD). */
export function dayStartMs(d: string): number {
  const utcMidnight = Date.parse(d + 'T00:00:00Z');
  // Egypt is UTC+2 in winter and UTC+3 in summer: pick the offset that is self-consistent.
  for (const o of [2 * 3_600_000, 3 * 3_600_000]) {
    const t = utcMidnight - o;
    if (cairoOffset(t) === o && cairoDay(t) === d) return t;
  }
  return utcMidnight - 2 * 3_600_000; // a day whose midnight was skipped by a clock change
}

/** Today's Cairo date, optionally shifted by whole days. */
export const cairoToday = (shiftDays = 0) => cairoDay(Date.now() + shiftDays * 86_400_000);
