import type { PointClick } from './chartOptions';

/**
 * A click on a point (bar, line point, pie slice) as the page event `appbuilder-chart-point` (contract v1 in the widget
 * catalog), which drill and cross-filter build on. `point` has exactly the shape the chart drill endpoint takes as
 * body.point.
 */
export const CHART_POINT_EVENT = 'appbuilder-chart-point';

export interface ChartPointDetail {
  version: 1;
  componentId: string;
  pageId: number | null;
  queryName: string | null;
  intent: Exclude<PointClick, ''>;
  point: { x: unknown; groups: Record<string, string> };
  series: { key: string; label: string; axis: 'left' | 'right' } | null;
  value: number | null;
  row: Record<string, any>;
  chartType: string;
  /** only for the client-side "Other" bundle: the series keys it sums */
  bundled?: string[];
}

export interface PointInput {
  componentId: string;
  pageId?: number | null;
  queryName?: string | null;
  intent: Exclude<PointClick, ''>;
  chartType: string;
  xKey: string;
  /** long format: the column whose values are the series */
  seriesField?: string;
  row: Record<string, any>;
  series?: { key: string; label: string; axis: 'left' | 'right' } | null;
  /** pie: the raw slice value is the x */
  x?: unknown;
  otherKey?: string;
  bundled?: string[];
}

const numberOrNull = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
};

export const buildPointDetail = (i: PointInput): ChartPointDetail => {
  const series = i.series ?? null;
  const isOther = !!series && !!i.otherKey && series.key === i.otherKey;
  const groups: Record<string, string> = {};
  if (i.seriesField && series && !isOther) groups[i.seriesField] = series.key;
  // the plotted row without recharts' own helper keys
  const row: Record<string, any> = {};
  Object.entries(i.row || {}).forEach(([k, v]) => { if (!k.includes('\u001f')) row[k] = v; });
  return {
    version: 1,
    componentId: i.componentId,
    pageId: i.pageId ?? null,
    queryName: i.queryName || null,
    intent: i.intent,
    point: { x: i.x !== undefined ? i.x : i.row?.[i.xKey], groups },
    series,
    value: series ? numberOrNull(i.row?.[series.key]) : null,
    row,
    chartType: i.chartType,
    ...(isOther && i.bundled ? { bundled: i.bundled } : {})
  };
};

export const dispatchPoint = (detail: ChartPointDetail): void => {
  if (typeof document === 'undefined') return;
  document.dispatchEvent(new CustomEvent(CHART_POINT_EVENT, { detail }));
};
