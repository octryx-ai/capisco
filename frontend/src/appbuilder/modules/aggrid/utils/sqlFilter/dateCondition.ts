import { Part, SCALAR_COMPARATORS, blankSql, notBlankSql } from './sqlFilterFragments';

/** An instant from the filter model: AG Grid delivers "YYYY-MM-DD HH:mm:ss" (no time for date columns). */
const timestamp = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const matches = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!matches) return null;
  const [, year, month, tag, hour, minute, second] = matches;
  return `${year}-${month}-${tag} ${hour ?? '00'}:${minute ?? '00'}:${second ?? '00'}`;
};

/** Start of day - the basis for day precision on `date` columns. */
const dayStart = (value: unknown): string | null => {
  const time = timestamp(value);
  return time ? `${time.slice(0, 10)} 00:00:00` : null;
};

/** The next start of day. Via UTC, so that daylight saving cannot interfere. */
const nextDay = (dayStartValue: string): string => {
  const tag = new Date(`${dayStartValue.slice(0, 10)}T00:00:00Z`);
  tag.setUTCDate(tag.getUTCDate() + 1);
  return `${tag.toISOString().slice(0, 10)} 00:00:00`;
};

/** Typed parameter: without the cast Postgres would compare `timestamp` with `text`, or order instants alphabetically. */
const asTime = 'CAST(? AS timestamp)';

/**
 * Date condition on the CALENDAR DAY for `date` columns, whose grid comparator drops the cell's time.
 * Expressed as a half-open interval so an index stays usable and text columns fail no differently.
 */
export const dayCondition = (field: string, kind: string, from: unknown, to: unknown): Part | null => {
  if (kind === 'blank') return { sql: blankSql(field), parameter: [] };
  if (kind === 'notBlank') return { sql: notBlankSql(field), parameter: [] };

  const start = dayStart(from);
  if (start === null) return null;
  const nextDayStart = nextDay(start);

  switch (kind) {
    case 'equals':
      return { sql: `(${field} >= ${asTime} AND ${field} < ${asTime})`, parameter: [start, nextDayStart] };
    case 'notEqual':
      // No NULL branch: AG Grid does not let empty date cells through here.
      return { sql: `(${field} < ${asTime} OR ${field} >= ${asTime})`, parameter: [start, nextDayStart] };
    case 'lessThan':
      return { sql: `${field} < ${asTime}`, parameter: [start] };
    case 'lessThanOrEqual':
      return { sql: `${field} < ${asTime}`, parameter: [nextDayStart] };
    case 'greaterThan':
      return { sql: `${field} >= ${asTime}`, parameter: [nextDayStart] };
    case 'greaterThanOrEqual':
      return { sql: `${field} >= ${asTime}`, parameter: [start] };
    case 'inRange': {
      const toStart = dayStart(to);
      if (toStart === null) return null;
      // Exclusive as in AG Grid: the from-day and the to-day themselves are not included.
      return {
        sql: `(${field} >= ${asTime} AND ${field} < ${asTime})`,
        parameter: [nextDayStart, toStart]
      };
    }
    default:
      return null;
  }
};

/** Instant condition including the time, for `datetime`/`timestamp` columns (no own grid comparator). */
export const timeCondition = (field: string, kind: string, from: unknown, to: unknown): Part | null => {
  if (kind === 'blank') return { sql: blankSql(field), parameter: [] };
  if (kind === 'notBlank') return { sql: notBlankSql(field), parameter: [] };

  const start = timestamp(from);
  if (start === null) return null;

  if (kind === 'inRange') {
    const end = timestamp(to);
    if (end === null) return null;
    return {
      sql: `(${field} > ${asTime} AND ${field} < ${asTime})`,
      parameter: [start, end]
    };
  }

  const chars = SCALAR_COMPARATORS[kind];
  return chars ? { sql: `${field} ${chars} ${asTime}`, parameter: [start] } : null;
};
