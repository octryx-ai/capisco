import { toNumber } from '../../viz/format';
import { aggregate, dayKey, dayNumber, keyOfDay, weekdayOf } from '../vizkit';
import type { Agg } from '../vizkit';

/**
 * Calendar heatmap model: one value per calendar day, laid out GitHub-style as week columns with seven
 * weekday rows (Monday on top). Pure, so the test reads it directly.
 */
export const MAX_DAYS = 3 * 366;

export interface DayCell {
  day: number;
  key: string;
  value: number | null;
  rows: number;
  /** raw x of the first row of that day (the chart query's local text) - the click's point.x */
  raw: unknown;
}

export interface Strip {
  /** label (the year when the range is cut by years) */
  label: string;
  /** Monday of the first column */
  start: number;
  weeks: number;
  firstDay: number;
  lastDay: number;
}

export interface CalendarModel {
  cells: Map<number, DayCell>;
  strips: Strip[];
  first: number;
  last: number;
  /** rows without a readable date */
  skipped: number;
  /** days before the drawn range (cut to MAX_DAYS) */
  cutDays: number;
  values: number[];
  total: number;
}

export const buildCalendar = (rows: any[], dateField: string, valueField: string, agg: Agg): CalendarModel => {
  const acc = new Map<number, { values: number[]; rows: number; raw: unknown }>();
  let skipped = 0;
  rows.forEach(r => {
    const key = dayKey(r?.[dateField]);
    if (!key) { skipped++; return; }
    const day = dayNumber(key);
    const slot = acc.get(day) || { values: [], rows: 0, raw: r?.[dateField] };
    slot.rows += 1;
    const v = toNumber(r?.[valueField]);
    if (v !== null) slot.values.push(v);
    acc.set(day, slot);
  });
  const empty: CalendarModel = { cells: new Map(), strips: [], first: 0, last: -1, skipped, cutDays: 0, values: [], total: 0 };
  if (acc.size === 0) return empty;
  const days = [...acc.keys()].sort((a, b) => a - b);
  const last = days[days.length - 1];
  let first = days[0];
  let cutDays = 0;
  if (last - first + 1 > MAX_DAYS) {
    cutDays = last - MAX_DAYS + 1 - first;
    first = last - MAX_DAYS + 1;
  }
  const cells = new Map<number, DayCell>();
  const values: number[] = [];
  let total = 0;
  acc.forEach((slot, day) => {
    if (day < first) return;
    const value = aggregate(slot.values, slot.rows, agg);
    cells.set(day, { day, key: keyOfDay(day), value, rows: slot.rows, raw: slot.raw });
    if (value !== null) { values.push(value); total += value; }
  });
  return { cells, strips: stripsOf(first, last), first, last, skipped, cutDays, values, total };
};

const mondayOf = (day: number) => day - weekdayOf(day);

export const stripsOf = (first: number, last: number): Strip[] => {
  const weeks = (a: number, b: number) => Math.floor((mondayOf(b) - mondayOf(a)) / 7) + 1;
  if (weeks(first, last) <= 54) return [{ label: '', start: mondayOf(first), weeks: weeks(first, last), firstDay: first, lastDay: last }];
  const strips: Strip[] = [];
  let y = Number(keyOfDay(first).slice(0, 4));
  const lastYear = Number(keyOfDay(last).slice(0, 4));
  for (; y <= lastYear; y++) {
    const a = Math.max(first, dayNumber(`${y}-01-01`));
    const b = Math.min(last, dayNumber(`${y}-12-31`));
    strips.push({ label: String(y), start: mondayOf(a), weeks: weeks(a, b), firstDay: a, lastDay: b });
  }
  return strips;
};

/** Column (week) and row (weekday) of a day within a strip. */
export const cellPos = (strip: Strip, day: number) => ({ col: Math.floor((day - strip.start) / 7), row: weekdayOf(day) });

/** First days of the months within a strip (for labels and month borders). */
export const monthStarts = (strip: Strip): number[] => {
  const out: number[] = [];
  let [y, m] = keyOfDay(strip.firstDay).split('-').map(Number);
  for (;;) {
    const d = dayNumber(`${y}-${String(m).padStart(2, '0')}-01`);
    if (d > strip.lastDay) break;
    out.push(Math.max(d, strip.firstDay));
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out;
};

/**
 * Border between the month that starts on `day` and the one before it, as an
 * SVG path in pixels (a staircase when the month does not start on a Monday).
 */
export const monthBorder = (strip: Strip, day: number, cell: number): string => {
  const { col, row } = cellPos(strip, day);
  return row === 0
    ? `M${col * cell},0V${7 * cell}`
    : `M${(col + 1) * cell},0V${row * cell}H${col * cell}V${7 * cell}`;
};
