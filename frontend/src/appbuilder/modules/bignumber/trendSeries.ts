import { formatDateTime, toDate, toNumber } from '../../viz';
import { aggregate } from '../../utils/aggregate';

export const SPARK_POINTS = 12;

export interface TrendPoint {
  label: string;
  value: number;
}

/**
 * History of a key-figure tile: rows with a numeric trend value, sorted by the time column, the last 12 points.
 * With a time column and an aggregation other than 'first' the rows of one point in time are combined first (e.g. one
 * row per tenant and month), so a share is the ratio of the sums; pointCount counts the points after grouping.
 */
export const trendSeries = (
  rows: any[],
  trendField: string,
  timeField: string,
  agg: string,
  denominatorField?: string
): { series: TrendPoint[]; pointCount: number } => {
  if (!trendField) return { series: [], pointCount: 0 };
  const grouped =
    timeField && agg !== 'first'
      ? Array.from(
          rows.reduce((m: Map<string, any[]>, r: any) => {
            const key = String(r?.[timeField] ?? '');
            m.set(key, [...(m.get(key) || []), r]);
            return m;
          }, new Map<string, any[]>())
        ).map(([key, group]) => ({
          [timeField]: group[0]?.[timeField] ?? key,
          [trendField]: aggregate(group, trendField, agg, denominatorField)
        }))
      : rows;
  const points = grouped
    .map(r => {
      const value = toNumber(r?.[trendField]);
      if (value === null) return null;
      const raw = timeField ? r?.[timeField] : null;
      const date = toDate(raw);
      return { raw, date, label: date ? formatDateTime(date, 'date') : String(raw ?? ''), value };
    })
    .filter((p): p is { raw: any; date: Date | null; label: string; value: number } => p !== null);
  if (timeField) {
    points.sort((a, b) => (a.date && b.date ? a.date.getTime() - b.date.getTime() : String(a.raw).localeCompare(String(b.raw))));
  }
  const tail = points.slice(-SPARK_POINTS);
  return { series: tail.map((p, i) => ({ label: p.label || `#${i + 1}`, value: p.value })), pointCount: points.length };
};
