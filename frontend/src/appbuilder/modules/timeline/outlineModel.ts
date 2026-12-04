import { browserTimeZone } from '../../../utils/timeZones';
/**
 * Rules of the outline look of the vertical timeline (timelineStyle = 'outline'): which instant a time
 * value stands for, the local day it falls on (day headers), and its clock time. No React.
 */

const LOCAL = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/;

export interface OutlineTime {
  time: number;
  zone: string;
}

/** The instant of a value and the zone to read it in; null when it is no time. */
export function outlineTime(value: unknown, displayZone?: string): OutlineTime | null {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const raw = String(value).trim();
  const numeric = typeof value === 'number' ? value : /^-?\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : null;
  if (numeric !== null) {
    const time = Math.abs(numeric) < 10_000_000_000 ? numeric * 1000 : numeric;
    return Number.isFinite(time) && Number.isFinite(new Date(time).getTime()) ? { time, zone: displayZone || browserTimeZone() } : null;
  }
  const local = LOCAL.test(raw);
  const time = Date.parse(local ? raw.replace(' ', 'T') + 'Z' : raw);
  if (!Number.isFinite(time)) return null;
  return { time, zone: local ? 'UTC' : displayZone || browserTimeZone() };
}

const formatters = new Map<string, Intl.DateTimeFormat>();
const fmt = (locale: string, zone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => {
  const key = `${locale}|${zone}|${JSON.stringify(options)}`;
  let f = formatters.get(key);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat(locale, { timeZone: zone, ...options });
    } catch {
      f = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options });
    }
    formatters.set(key, f);
  }
  return f;
};

/** "2026-07-31" of the local day (grouping key). */
export const dayKey = (t: OutlineTime): string => {
  const parts = Object.fromEntries(
    fmt('en-CA', t.zone, { year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(t.time)
      .map(p => [p.type, p.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
};

/** "Fri 31 July" (with the year when it is not the current one). */
export const dayLabel = (t: OutlineTime, locale: string, now = Date.now()): string => {
  const sameYear = new Date(now).getUTCFullYear() === new Date(t.time).getUTCFullYear();
  return fmt(locale, t.zone, { weekday: 'short', day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) }).format(t.time);
};

/** "18:24". */
export const clockText = (t: OutlineTime, locale: string): string =>
  fmt(locale, t.zone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t.time);

/**
 * Rows in the order given, with a day header in front of the first row of
 * each local day. Rows without a readable time stay in place, under no
 * header of their own.
 */
export function withDayHeaders<T>(
  rows: T[],
  timeOf: (row: T) => OutlineTime | null,
  locale: string,
  now = Date.now()
): Array<{ kind: 'day'; key: string; label: string } | { kind: 'row'; row: T; index: number; time: OutlineTime | null }> {
  const out: Array<{ kind: 'day'; key: string; label: string } | { kind: 'row'; row: T; index: number; time: OutlineTime | null }> = [];
  let last: string | null = null;
  rows.forEach((row, index) => {
    const time = timeOf(row);
    if (time) {
      const key = dayKey(time);
      if (key !== last) {
        out.push({ kind: 'day', key: `${key}#${index}`, label: dayLabel(time, locale, now) });
        last = key;
      }
    }
    out.push({ kind: 'row', row, index, time });
  });
  return out;
}
