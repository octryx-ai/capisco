import { browserTimeZone } from '../../../utils/timeZones';
/**
 * Time axis of the event timeline: ticks on whole local hours, days and months of a time zone (default: the
 * browser's zone), whatever zone the browser is in. The browser's own Date only knows UTC and the machine's
 * zone.
 */

export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

export type TickUnit = 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year';
export interface TickStep {
  unit: TickUnit;
  count: number;
  approx: number;
}

/** Candidate steps, finest first. */
export const TICK_STEPS: TickStep[] = [
  { unit: 'minute', count: 5, approx: 5 * MINUTE },
  { unit: 'minute', count: 15, approx: 15 * MINUTE },
  { unit: 'minute', count: 30, approx: 30 * MINUTE },
  { unit: 'hour', count: 1, approx: HOUR },
  { unit: 'hour', count: 2, approx: 2 * HOUR },
  { unit: 'hour', count: 3, approx: 3 * HOUR },
  { unit: 'hour', count: 4, approx: 4 * HOUR },
  { unit: 'hour', count: 6, approx: 6 * HOUR },
  { unit: 'hour', count: 12, approx: 12 * HOUR },
  { unit: 'day', count: 1, approx: DAY },
  { unit: 'day', count: 2, approx: 2 * DAY },
  { unit: 'week', count: 1, approx: 7 * DAY },
  { unit: 'month', count: 1, approx: 30 * DAY },
  { unit: 'month', count: 3, approx: 91 * DAY },
  { unit: 'year', count: 1, approx: 365 * DAY }
];

const partsFormatters = new Map<string, Intl.DateTimeFormat>();
const partsFormatter = (timeZone: string): Intl.DateTimeFormat => {
  let f = partsFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    partsFormatters.set(timeZone, f);
  }
  return f;
};

/** A usable IANA zone, else UTC (a typo must not break the widget). */
export const safeTimeZone = (zone: unknown, fallback = browserTimeZone()): string => {
  const wanted = String(zone || '').trim() || fallback;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: wanted });
    return wanted;
  } catch {
    return 'UTC';
  }
};

/** Offset of the zone at instant t in ms (wall clock minus UTC). */
export const zoneOffset = (t: number, timeZone: string): number => {
  const parts: Record<string, number> = {};
  partsFormatter(timeZone)
    .formatToParts(new Date(t))
    .forEach(p => {
      if (p.type !== 'literal') parts[p.type] = Number(p.value);
    });
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute, parts.second);
  return wall - Math.floor(t / 1000) * 1000;
};

/** Wall clock time of t in the zone, as a UTC-based number (read it with getUTC*). */
export const toWall = (t: number, timeZone: string): number => t + zoneOffset(t, timeZone);

/** The instant at which the zone's wall clock shows `wall`. */
export const fromWall = (wall: number, timeZone: string): number => {
  let t = wall - zoneOffset(wall, timeZone);
  t = wall - zoneOffset(t, timeZone);
  return t;
};

/** The finest step that keeps ticks at least minPx apart. */
export const chooseStep = (span: number, widthPx: number, minPx = 56): TickStep => {
  if (!(span > 0) || !(widthPx > 0)) return TICK_STEPS[TICK_STEPS.length - 1];
  const perPx = span / widthPx;
  return TICK_STEPS.find(step => step.approx / perPx >= minPx) ?? TICK_STEPS[TICK_STEPS.length - 1];
};

/** First wall time >= wallLo on the grid of the step. */
const alignWall = (wallLo: number, step: TickStep): number => {
  const d = new Date(wallLo);
  if (step.unit === 'minute' || step.unit === 'hour') {
    const size = step.count * (step.unit === 'minute' ? MINUTE : HOUR);
    const dayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    return dayStart + Math.ceil((wallLo - dayStart) / size) * size;
  }
  if (step.unit === 'day' || step.unit === 'week') {
    let day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    if (day < wallLo) day += DAY;
    if (step.unit === 'week') {
      // weeks start on Monday
      while (new Date(day).getUTCDay() !== 1) day += DAY;
    } else if (step.count > 1) {
      while (Math.round(day / DAY) % step.count !== 0) day += DAY;
    }
    return day;
  }
  const months = step.unit === 'year' ? 12 : step.count;
  let year = d.getUTCFullYear(),
    month = d.getUTCMonth();
  month = Math.floor(month / months) * months;
  let start = Date.UTC(year, month, 1);
  while (start < wallLo) {
    month += months;
    start = Date.UTC(year, month, 1);
  }
  return start;
};

const nextWall = (wall: number, step: TickStep): number => {
  if (step.unit === 'minute') return wall + step.count * MINUTE;
  if (step.unit === 'hour') return wall + step.count * HOUR;
  if (step.unit === 'day') return wall + step.count * DAY;
  if (step.unit === 'week') return wall + 7 * DAY;
  const d = new Date(wall);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + (step.unit === 'year' ? 12 : step.count), 1);
};

/**
 * Tick instants in [lo, hi] on whole local units of the step. Hour ticks across
 * a daylight-saving change stay on whole local hours (no duplicate, no
 * "01:59"); at most `limit` ticks.
 */
export const timeTicks = (lo: number, hi: number, step: TickStep, timeZone: string, limit = 400): number[] => {
  if (!(hi > lo)) return [];
  const ticks: number[] = [];
  let wall = alignWall(toWall(lo, timeZone), step);
  const wallHi = toWall(hi, timeZone);
  while (wall <= wallHi && ticks.length < limit) {
    const t = fromWall(wall, timeZone);
    if (t >= lo && t <= hi && (ticks.length === 0 || t > ticks[ticks.length - 1])) ticks.push(t);
    wall = nextWall(wall, step);
  }
  return ticks;
};

/** The coarser band above the ticks: days under hour ticks, months under day ticks, years above. */
export const majorStep = (step: TickStep): TickStep => {
  if (step.unit === 'minute' || step.unit === 'hour') return { unit: 'day', count: 1, approx: DAY };
  if (step.unit === 'day' || step.unit === 'week') return { unit: 'month', count: 1, approx: 30 * DAY };
  return { unit: 'year', count: 1, approx: 365 * DAY };
};

const labelFormatters = new Map<string, Intl.DateTimeFormat>();
const formatter = (locale: string, timeZone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => {
  const key = `${locale}|${timeZone}|${JSON.stringify(options)}`;
  let f = labelFormatters.get(key);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat(locale, { timeZone, ...options });
    } catch {
      f = new Intl.DateTimeFormat('en-GB', { timeZone, ...options });
    }
    labelFormatters.set(key, f);
  }
  return f;
};

/** Label of a tick: "08:00" for hours, "27" / "Mon 27" for days, "Jul" for months. */
export const tickLabel = (t: number, step: TickStep, timeZone: string, locale: string): string => {
  if (step.unit === 'minute' || step.unit === 'hour') return formatter(locale, timeZone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t);
  if (step.unit === 'day' || step.unit === 'week') return formatter(locale, timeZone, { weekday: 'short', day: 'numeric' }).format(t);
  if (step.unit === 'month') return formatter(locale, timeZone, { month: 'short' }).format(t);
  return formatter(locale, timeZone, { year: 'numeric' }).format(t);
};

/** Label of a band: "Mon 27 July" for a day, "July 2026" for a month, "2026" for a year. */
export const majorLabel = (t: number, major: TickStep, timeZone: string, locale: string): string => {
  if (major.unit === 'day') return formatter(locale, timeZone, { weekday: 'short', day: 'numeric', month: 'long' }).format(t);
  if (major.unit === 'month') return formatter(locale, timeZone, { month: 'long', year: 'numeric' }).format(t);
  return formatter(locale, timeZone, { year: 'numeric' }).format(t);
};

/** Full date and time for tooltips. */
export const instantLabel = (t: number, timeZone: string, locale: string): string =>
  formatter(locale, timeZone, { dateStyle: 'medium', timeStyle: 'short' } as Intl.DateTimeFormatOptions).format(t);

/** Compact date and time for cards and chips: "Fri 31 Jul, 18:12". */
export const shortInstantLabel = (t: number, timeZone: string, locale: string): string =>
  formatter(locale, timeZone, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t);

/** Time of day only: "18:12". */
export const clockLabel = (t: number, timeZone: string, locale: string): string =>
  formatter(locale, timeZone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t);

/** "YYYY-MM-DD" of the local day of t (date inputs, page parameters). */
export const localDate = (t: number, timeZone: string): string => {
  const d = new Date(toWall(t, timeZone));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
};

/** Start of the local day "YYYY-MM-DD" (+ days) as an instant; null for an unreadable date. */
export const startOfLocalDate = (text: string, timeZone: string, addDays = 0): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(text || '').trim());
  if (!m) return null;
  const wall = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + addDays);
  return Number.isFinite(wall) ? fromWall(wall, timeZone) : null;
};

/** Zoom the domain by `factor` (<1 = in) around the instant `at`, within span limits. */
export const zoomDomain = (lo: number, hi: number, factor: number, at: number, minSpan = 10 * MINUTE, maxSpan = 5 * 365 * DAY): [number, number] => {
  const span = hi - lo;
  const next = Math.min(maxSpan, Math.max(minSpan, span * factor));
  const ratio = span > 0 ? (at - lo) / span : 0.5;
  const newLo = at - ratio * next;
  return [newLo, newLo + next];
};
