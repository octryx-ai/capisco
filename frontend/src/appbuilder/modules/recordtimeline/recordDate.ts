import { dateLocale } from '../../../utils/intlLocale';
/** JDBC local timestamps already describe wall-clock time in the source zone.
 * Offset ISO/epochs describe instants; only those are converted to display zone. */
export function recordDate(value: unknown, locale: string, timeZone?: string, includeYear = false): string {
  if (value === null || value === undefined || String(value).trim() === '') return '—';
  const raw = String(value).trim();
  const local = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(raw);
  const numeric = /^-?\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : null;
  const time = numeric === null ? Date.parse(local ? raw.replace(' ', 'T') + 'Z' : raw) : Math.abs(numeric) < 10000000000 ? numeric * 1000 : numeric;
  if (!Number.isFinite(time) || !Number.isFinite(new Date(time).getTime())) return '—';
  return new Intl.DateTimeFormat(/^[a-z]{2,3}$/i.test(locale) ? dateLocale(locale) : locale, {
    ...(includeYear ? { year: 'numeric' as const } : {}),
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    ...(local ? { timeZone: 'UTC' } : timeZone ? { timeZone } : {})
  }).format(time);
}
