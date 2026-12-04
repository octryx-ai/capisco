import { toNumber } from '../../../viz/format';
import { aggregate } from '../../vizkit/format';
import type { Agg } from '../../vizkit/format';

/**
 * Density of many points as hexagons. The binning runs in screen pixels of the current zoom (the widget
 * re-bins on every zoom), so a hexagon is always the same size on screen and zooming in splits a dense cell
 * into its parts.
 */
export const DENSITY_CAP = 20000;

export interface DensityPoint {
  lat: number;
  lon: number;
  weight: number | null;
  /** raw lat / lon of the row: a click on a single-place cell sends them */
  rawLat: unknown;
  rawLon: unknown;
}

export interface DensityInput {
  points: DensityPoint[];
  skipped: number;
  /** rows beyond the cap, left out by even thinning */
  capped: number;
}

export const densityPoints = (rows: any[], latField: string, lonField: string, valueField: string, cap = DENSITY_CAP): DensityInput => {
  const points: DensityPoint[] = [];
  let skipped = 0;
  for (const r of rows) {
    const lat = toNumber(r?.[latField]);
    const lon = toNumber(r?.[lonField]);
    if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) { skipped += 1; continue; }
    points.push({ lat, lon, weight: valueField ? toNumber(r?.[valueField]) : null, rawLat: r?.[latField], rawLon: r?.[lonField] });
  }
  if (points.length <= cap) return { points, skipped, capped: 0 };
  // thinned evenly, never cut at the end - the end of a sort order is not "less dense"
  const stride = Math.ceil(points.length / cap);
  const kept = points.filter((_p, i) => i % stride === 0);
  return { points: kept, skipped, capped: points.length - kept.length };
};

export interface HexCell {
  key: string;
  /** centre in pixels of the binning zoom */
  cx: number;
  cy: number;
  rows: number;
  value: number | null;
  /** distinct places inside (rounded to 5 decimals) */
  places: number;
  /** member indices into the points */
  members: number[];
}

/**
 * Pointy-top hexagon grid of radius r (px): the nearest centre of the two
 * candidate rows, the usual offset-row construction.
 */
export const hexOf = (x: number, y: number, r: number): { i: number; j: number; cx: number; cy: number } => {
  const dx = Math.sqrt(3) * r;
  const dy = 1.5 * r;
  const fy = y / dy;
  let j = Math.round(fy);
  const fx = x / dx - (j & 1) / 2;
  let i = Math.round(fx);
  const ry = fy - j;
  if (Math.abs(ry) * 3 > 1) {
    const rx = fx - i;
    const i2 = i + (fx < i ? -1 : 1) / 2;
    const j2 = j + (fy < j ? -1 : 1);
    const rx2 = fx - i2;
    const ry2 = fy - j2;
    if (rx * rx + ry * ry > rx2 * rx2 + ry2 * ry2) {
      i = i2 + ((j & 1) ? 1 : -1) / 2;
      j = j2;
    }
  }
  return { i, j, cx: (i + (j & 1) / 2) * dx, cy: j * dy };
};

export const hexbin = (pixels: Array<{ x: number; y: number }>, points: DensityPoint[], r: number, agg: Agg, weighted: boolean): HexCell[] => {
  const cells = new Map<string, { cell: HexCell; values: number[]; places: Set<string> }>();
  pixels.forEach((p, idx) => {
    const h = hexOf(p.x, p.y, r);
    const key = `${h.i}:${h.j}`;
    let slot = cells.get(key);
    if (!slot) {
      slot = { cell: { key, cx: h.cx, cy: h.cy, rows: 0, value: null, places: 0, members: [] }, values: [], places: new Set() };
      cells.set(key, slot);
    }
    const pt = points[idx];
    slot.cell.rows += 1;
    slot.cell.members.push(idx);
    slot.places.add(`${pt.lat.toFixed(5)},${pt.lon.toFixed(5)}`);
    if (pt.weight !== null) slot.values.push(pt.weight);
  });
  return [...cells.values()].map(({ cell, values, places }) => ({
    ...cell,
    places: places.size,
    value: aggregate(values, cell.rows, weighted ? agg : 'count')
  }));
};

/** The six corners of a pointy-top hexagon (px). */
export const hexCorners = (cx: number, cy: number, r: number): Array<[number, number]> =>
  Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 3) * k;
    return [cx + r * Math.sin(a), cy - r * Math.cos(a)] as [number, number];
  });
