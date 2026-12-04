import { toNumber } from '../../viz/format';
import { aggregate, timeMs } from '../vizkit';
import type { Agg } from '../vizkit';

/**
 * Time-series table model: one row per entity (store, tenant, rule ...) with its series over time, the
 * current value (last point), the value it is compared with and the change. Pure.
 */
export type CompareMode = 'previous' | 'first' | 'column';

export interface TsPoint {
  t: number;
  raw: unknown;
  v: number | null;
}

export interface TsRow {
  key: string;
  /** raw entity value (groups of the click) or the column name in wide mode */
  raw: unknown;
  label: string;
  points: TsPoint[];
  current: number | null;
  previous: number | null;
  change: number | null;
  /** relative change (0.1 = +10 %), null when previous is 0 or missing */
  changePct: number | null;
  /** raw time of the last point (the click's point.x) */
  lastRaw: unknown;
}

export interface TsModel {
  rows: TsRow[];
  skipped: number;
}

const fold = (points: Map<number, { raw: unknown; vals: number[]; n: number; cmp: number[] }>, agg: Agg) =>
  [...points.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([t, p]) => ({ t, raw: p.raw, v: aggregate(p.vals, p.n, agg), cmp: aggregate(p.cmp, p.cmp.length, 'sum') }));

const finish = (key: string, raw: unknown, label: string, folded: Array<TsPoint & { cmp: number | null }>, mode: CompareMode): TsRow => {
  const last = folded[folded.length - 1];
  const current = last?.v ?? null;
  const previous = !last
    ? null
    : mode === 'column'
      ? last.cmp
      : mode === 'first'
        ? folded.length > 1
          ? folded[0].v
          : null
        : folded.length > 1
          ? folded[folded.length - 2].v
          : null;
  const change = current !== null && previous !== null ? current - previous : null;
  const changePct = change !== null && previous !== null && previous !== 0 ? change / Math.abs(previous) : null;
  return { key, raw, label, points: folded.map(({ t, raw: r, v }) => ({ t, raw: r, v })), current, previous, change, changePct, lastRaw: last?.raw };
};

export const buildLong = (rows: any[], entityField: string, timeField: string, valueField: string, agg: Agg, mode: CompareMode, compareField = ''): TsModel => {
  const byEntity = new Map<string, { raw: unknown; points: Map<number, { raw: unknown; vals: number[]; n: number; cmp: number[] }> }>();
  let skipped = 0;
  rows.forEach(r => {
    const t = timeMs(r?.[timeField]);
    if (t === null) {
      skipped++;
      return;
    }
    const raw = r?.[entityField];
    const key = raw === null || raw === undefined ? '–' : String(raw);
    const e = byEntity.get(key) || { raw, points: new Map() };
    const p = e.points.get(t) || { raw: r?.[timeField], vals: [], n: 0, cmp: [] };
    p.n += 1;
    const v = toNumber(r?.[valueField]);
    if (v !== null) p.vals.push(v);
    const c = compareField ? toNumber(r?.[compareField]) : null;
    if (c !== null) p.cmp.push(c);
    e.points.set(t, p);
    byEntity.set(key, e);
  });
  return { rows: [...byEntity.entries()].map(([key, e]) => finish(key, e.raw, key, fold(e.points, agg), mode)), skipped };
};

export const buildWide = (
  rows: any[],
  timeField: string,
  valueFields: string[],
  labels: Record<string, string>,
  mode: CompareMode,
  compareFields: Record<string, string> = {}
): TsModel => {
  let skipped = 0;
  const points = valueFields.map(() => new Map<number, { raw: unknown; vals: number[]; n: number; cmp: number[] }>());
  rows.forEach(r => {
    const t = timeMs(r?.[timeField]);
    if (t === null) {
      skipped++;
      return;
    }
    valueFields.forEach((f, i) => {
      const p = points[i].get(t) || { raw: r?.[timeField], vals: [], n: 0, cmp: [] };
      p.n += 1;
      const v = toNumber(r?.[f]);
      if (v !== null) p.vals.push(v);
      const c = compareFields[f] ? toNumber(r?.[compareFields[f]]) : null;
      if (c !== null) p.cmp.push(c);
      points[i].set(t, p);
    });
  });
  return { rows: valueFields.map((f, i) => finish(f, f, labels[f] || f, fold(points[i], 'sum'), mode)), skipped };
};

export type SortKey = 'label' | 'current' | 'change' | 'changePct';

export const sortRows = (rows: TsRow[], by: SortKey, desc: boolean): TsRow[] => {
  const val = (r: TsRow): number | string | null => (by === 'label' ? r.label : r[by]);
  return [...rows].sort((a, b) => {
    const x = val(a);
    const y = val(b);
    if (x === null && y === null) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    const c = typeof x === 'string' ? x.localeCompare(String(y), undefined, { numeric: true }) : (x as number) - (y as number);
    return desc ? -c : c;
  });
};

export type ChangeTone = 'up' | 'down' | 'flat';
export const toneOf = (change: number | null): ChangeTone => (change === null || change === 0 ? 'flat' : change > 0 ? 'up' : 'down');
