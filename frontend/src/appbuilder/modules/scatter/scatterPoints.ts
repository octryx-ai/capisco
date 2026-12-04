import { toNumber } from '../../viz';
import { uiLocale } from '../../../utils/intlLocale';

export const SERIES_CEILING = 8;
/** Opaque token for the bundled rest; the word comes from the translation. */
export const OTHER = '__other__';
export const SIZE_MIN = 4;
export const SIZE_MAX = 12;

export interface Point {
  x: number;
  y: number;
  series: string;
  size: number | null;
}

export interface PointFields {
  xField: string;
  yField: string;
  seriesField: string;
  sizeField: string;
  dataLimit: number;
}

/** Reads the value pairs, bundles rare groups into OTHER and thins the points down to dataLimit. */
export const preparePoints = (rows: any[], { xField, yField, seriesField, sizeField, dataLimit }: PointFields) => {
  const valid: Point[] = [];
  rows.forEach((r) => {
    const x = toNumber(r?.[xField]);
    const y = toNumber(r?.[yField]);
    if (x === null || y === null) return;
    const series = seriesField ? String(r?.[seriesField] ?? '-') : '';
    valid.push({ x, y, series, size: sizeField ? toNumber(r?.[sizeField]) : null });
  });

  // The eight most frequent groups stay separate, the rest is bundled.
  // Selection follows frequency but COLOUR follows alphabetical order, so rank never shifts a colour.
  const counts = new Map<string, number>();
  if (seriesField) valid.forEach((p) => counts.set(p.series, (counts.get(p.series) || 0) + 1));
  const ranked = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  const kept = new Set(ranked.slice(0, SERIES_CEILING).map(([name]) => name));
  const dropped = ranked.length - kept.size;
  const points = valid.map((p) =>
    seriesField && !kept.has(p.series) ? { ...p, series: OTHER } : p
  );
  const colorOrder = Array.from(kept).sort((a, b) => a.localeCompare(b, uiLocale()));

  // Truncation by thinning evenly; cutting off the end would show only the start of the sort order.
  let shown = points;
  let stride = 1;
  if (points.length > dataLimit) {
    stride = Math.ceil(points.length / dataLimit);
    shown = points.filter((_p, i) => i % stride === 0);
  }

  return { points, shown, colorOrder, dropped, stride };
};

/** Size mapping: radius linearly between SIZE_MIN and SIZE_MAX px; null without usable sizes. */
export const pointSizeScale = (shown: Point[]) => {
  let lo = Infinity;
  let hi = -Infinity;
  shown.forEach((p) => {
    if (p.size === null) return;
    if (p.size < lo) lo = p.size;
    if (p.size > hi) hi = p.size;
  });
  if (!Number.isFinite(lo)) return null;
  return {
    lo,
    hi,
    radius: (v: number | null): number => {
      if (v === null) return SIZE_MIN;
      if (hi === lo) return (SIZE_MIN + SIZE_MAX) / 2;
      return SIZE_MIN + ((v - lo) / (hi - lo)) * (SIZE_MAX - SIZE_MIN);
    }
  };
};
