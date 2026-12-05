import { storedISOToUTCInput } from '../../components/ui/utcDateTime';
import { uiDateLocale } from '../../utils/intlLocale';

const zoneFormatters = new Map<string, Intl.DateTimeFormat>();

export function validDisplayTimeZone(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return true;
  if (typeof value !== 'string') return false;
  if (!value.trim()) return true;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value.trim() });
    return true;
  } catch {
    return false;
  }
}

function zoneFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = zoneFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      calendar: 'iso8601',
      numberingSystem: 'latn',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    });
    if (zoneFormatters.size >= 32) zoneFormatters.delete(zoneFormatters.keys().next().value);
    zoneFormatters.set(timeZone, formatter);
  }
  return formatter;
}

const localePatterns = new Map<string, string>();
const TOKENS: Record<string, string> = { year: 'yyyy', month: 'MM', day: 'dd', hour: 'HH', minute: 'mm', second: 'ss' };

/** The default display pattern of a date kind in the order of the UI language (e.g. dd/MM/yyyy, MM/dd/yyyy). */
export function localeDatePattern(kind: 'date' | 'datetime' | 'timestamp', locale: string = uiDateLocale()): string {
  const key = `${locale}|${kind}`;
  let pattern = localePatterns.get(key);
  if (!pattern) {
    const time: Intl.DateTimeFormatOptions =
      kind === 'date' ? {} : { hour: '2-digit', minute: '2-digit', ...(kind === 'timestamp' ? { second: '2-digit' as const } : {}), hourCycle: 'h23' };
    let parts: Intl.DateTimeFormatPart[] = [];
    try {
      parts = new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit', ...time }).formatToParts(
        new Date(Date.UTC(2026, 0, 2, 3, 4, 5))
      );
    } catch {
      /* unknown locale: ISO order below */
    }
    pattern =
      parts.map(part => TOKENS[part.type] ?? (part.type === 'literal' ? part.value.replace(/[yMdHms]/g, ' ') : '')).join('') ||
      (kind === 'date' ? 'yyyy-MM-dd' : kind === 'datetime' ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd HH:mm:ss');
    localePatterns.set(key, pattern);
  }
  return pattern;
}

export type DateParts = { j: number; M: number; t: number; h: number; m: number; s: number };

function validWallClock(parts: DateParts): DateParts | null {
  const check = new Date(0);
  check.setUTCFullYear(parts.j, parts.M - 1, parts.t);
  check.setUTCHours(parts.h, parts.m, parts.s, 0);
  return check.getUTCFullYear() === parts.j &&
    check.getUTCMonth() + 1 === parts.M &&
    check.getUTCDate() === parts.t &&
    check.getUTCHours() === parts.h &&
    check.getUTCMinutes() === parts.m &&
    check.getUTCSeconds() === parts.s
    ? parts
    : null;
}

/** Dotted text "a.b.YYYY[ HH:mm[:ss]]" in the date order of the locale (day first unless the locale writes the month first). */
export function dottedWallClock(raw: string, locale: string = uiDateLocale()): DateParts | null {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(raw.trim());
  if (!m) return null;
  const [, first, second, year, hour = '0', minute = '0', secs = '0'] = m;
  const order = localeDatePattern('date', locale);
  const monthFirst = order.indexOf('MM') < order.indexOf('dd');
  const [day, month] = monthFirst ? [second, first] : [first, second];
  return validWallClock({ j: Number(year), M: Number(month), t: Number(day), h: Number(hour), m: Number(minute), s: Number(secs) });
}

/** Only ISO-like text (YYYY-MM-DD...) is handed to the Date parser; other text stays text. */
const ISO_LIKE = /^[+-]?\d{4,6}-\d{2}-\d{2}(?:$|[T ])/;

/** Numeric values keep UTC decomposition, and a display zone only converts explicit-offset ISO/Date instants (naive dates keep their digits).
 * Dotted text is read in the date order of the UI locale; other non-ISO text is returned unchanged. A converted value
 * names its zone after the pattern unless showZone is false.
 */
export function formatGridDatePattern(rawValue: unknown, pattern: string, configuredZone?: string, showZone = true): string {
  const raw = String(rawValue);
  const timeZone = typeof configuredZone === 'string' ? configuredZone.trim() : '';
  const isEpoch = typeof rawValue === 'number' || /^\d{12,}$/.test(raw);
  let parts: DateParts;
  let zoneLabel = '';
  const p2 = (value: number) => String(value).padStart(2, '0');
  const render = () =>
    pattern
      .replace(/yyyy/g, String(parts.j))
      .replace(/MM/g, p2(parts.M))
      .replace(/dd/g, p2(parts.t))
      .replace(/HH/g, p2(parts.h))
      .replace(/mm/g, p2(parts.m))
      .replace(/ss/g, p2(parts.s)) + zoneLabel;
  if (!isEpoch && !(rawValue instanceof Date)) {
    const dotted = dottedWallClock(raw);
    if (dotted) {
      parts = dotted;
      return render();
    }
    if (!ISO_LIKE.test(raw)) return raw;
  }
  const date = rawValue instanceof Date ? rawValue : new Date(isEpoch ? Number(rawValue) : (raw as string));
  if (!Number.isFinite(date.getTime())) return raw;
  if (timeZone && !isEpoch) {
    if (!validDisplayTimeZone(timeZone)) return raw;
    const explicitInstant = rawValue instanceof Date || !!storedISOToUTCInput(raw);
    if (explicitInstant) {
      const formatter = zoneFormatter(timeZone);
      const values = Object.fromEntries(formatter.formatToParts(date).map(part => [part.type, part.value]));
      parts = {
        j: Number(values.year),
        M: Number(values.month),
        t: Number(values.day),
        h: Number(values.hour),
        m: Number(values.minute),
        s: Number(values.second)
      };
      zoneLabel = showZone ? ' ' + formatter.resolvedOptions().timeZone : '';
    } else {
      const local = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/.exec(raw);
      if (!local) return raw;
      const [, year, month, day, hour = '0', minute = '0', second = '0'] = local;
      const checked = validWallClock({ j: Number(year), M: Number(month), t: Number(day), h: Number(hour), m: Number(minute), s: Number(second) });
      if (!checked) return raw;
      parts = checked;
    }
  } else {
    parts = isEpoch
      ? { j: date.getUTCFullYear(), M: date.getUTCMonth() + 1, t: date.getUTCDate(), h: date.getUTCHours(), m: date.getUTCMinutes(), s: date.getUTCSeconds() }
      : { j: date.getFullYear(), M: date.getMonth() + 1, t: date.getDate(), h: date.getHours(), m: date.getMinutes(), s: date.getSeconds() };
  }
  return render();
}
