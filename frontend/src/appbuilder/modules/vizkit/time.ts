import { toDate } from '../../viz/format';

/**
 * Time values as the family reads them. A chart query sends local text (yyyy-MM-ddTHH:mm:ss in its time
 * zone); SQL rows send whatever the database gives.
 */
const DAY = /^(\d{4})-(\d{2})-(\d{2})/;
const MS_DAY = 86_400_000;

const pad = (n: number) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' of a value, or null. */
export const dayKey = (value: unknown): string | null => {
  if (typeof value === 'string') {
    const m = DAY.exec(value.trim());
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  }
  const d = toDate(value);
  return d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : null;
};

/** Days since 1970-01-01 of a day key (calendar arithmetic without zones). */
export const dayNumber = (key: string): number => {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / MS_DAY);
};

export const keyOfDay = (n: number): string => {
  const d = new Date(n * MS_DAY);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/** 0 = Monday ... 6 = Sunday. */
export const weekdayOf = (n: number): number => (new Date(n * MS_DAY).getUTCDay() + 6) % 7;

/** Milliseconds of a time value (local text is read as local time), or null. */
export const timeMs = (value: unknown): number | null => {
  const d = toDate(value);
  return d ? d.getTime() : null;
};
