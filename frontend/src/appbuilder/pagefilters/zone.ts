/**
 * Wall-clock arithmetic in one IANA zone without a date library, so "today" starts at local midnight in the page's zone
 * like the chart server's TimeWindow. Only what the header needs: instant to wall time, back, and start of day/month.
 */

export interface Wall {
  y: number;
  /** 1..12 */
  m: number;
  d: number;
  h: number;
  min: number;
  s: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
const formatter = (zone: string): Intl.DateTimeFormat => {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    formatters.set(zone, f);
  }
  return f;
};

/** The wall time of an instant in the zone. An unknown zone falls back to UTC. */
export const wallOf = (instant: number, zone: string): Wall => {
  let parts: Intl.DateTimeFormatPart[];
  try { parts = formatter(zone).formatToParts(new Date(instant)); } catch { parts = formatter('UTC').formatToParts(new Date(instant)); }
  const get = (type: string) => Number(parts.find(p => p.type === type)?.value || 0);
  return { y: get('year'), m: get('month'), d: get('day'), h: get('hour') % 24, min: get('minute'), s: get('second') };
};

const asUtc = (w: Wall): number => Date.UTC(w.y, w.m - 1, w.d, w.h, w.min, w.s);

/** The instant at which the zone shows this wall time (the earlier one in the autumn overlap). */
export const instantOf = (w: Wall, zone: string): number => {
  const guess = asUtc(w);
  // two rounds settle the offset, also across a daylight-saving switch
  let instant = guess - (asUtc(wallOf(guess, zone)) - guess);
  instant = guess - (asUtc(wallOf(instant, zone)) - instant);
  return instant;
};

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** "2026-10-01T08:30" - the form of <input type="datetime-local"> and of the server's "between A and B". */
export const wallText = (w: Wall): string => `${pad(w.y, 4)}-${pad(w.m)}-${pad(w.d)}T${pad(w.h)}:${pad(w.min)}`;

/** "2026-10-01" */
export const dateText = (w: Wall): string => `${pad(w.y, 4)}-${pad(w.m)}-${pad(w.d)}`;

/** Reads "2026-10-01T08:30" (seconds optional) or "2026-10-01"; null when it is not one of them. */
export const parseWall = (text: unknown): Wall | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(String(text ?? '').trim());
  if (!m) return null;
  const w: Wall = { y: +m[1], m: +m[2], d: +m[3], h: +(m[4] || 0), min: +(m[5] || 0), s: +(m[6] || 0) };
  if (w.m < 1 || w.m > 12 || w.d < 1 || w.d > 31 || w.h > 23 || w.min > 59 || w.s > 59) return null;
  return w;
};

/** Midnight of the local day `daysBack` days before the one `instant` falls on. */
export const startOfDay = (instant: number, zone: string, daysBack = 0): number => {
  const w = wallOf(instant, zone);
  const day = new Date(Date.UTC(w.y, w.m - 1, w.d - daysBack));
  return instantOf({ y: day.getUTCFullYear(), m: day.getUTCMonth() + 1, d: day.getUTCDate(), h: 0, min: 0, s: 0 }, zone);
};

/** The first of the local month `monthsBack` months before the one `instant` falls in (negative = later). */
export const startOfMonth = (instant: number, zone: string, monthsBack = 0): number => {
  const w = wallOf(instant, zone);
  const first = new Date(Date.UTC(w.y, w.m - 1 - monthsBack, 1));
  return instantOf({ y: first.getUTCFullYear(), m: first.getUTCMonth() + 1, d: 1, h: 0, min: 0, s: 0 }, zone);
};

/** Monday 00:00 of the local week. */
export const startOfWeek = (instant: number, zone: string): number => {
  const w = wallOf(instant, zone);
  const weekday = (new Date(Date.UTC(w.y, w.m - 1, w.d)).getUTCDay() + 6) % 7;
  return startOfDay(instant, zone, weekday);
};

/** An instant as UTC ISO text without milliseconds: "2026-11-05T09:00:00Z" - what SQL placeholders get. */
export const isoUtc = (instant: number): string => new Date(Math.floor(instant / 1000) * 1000).toISOString().replace('.000Z', 'Z');
