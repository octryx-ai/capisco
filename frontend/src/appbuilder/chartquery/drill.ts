import { getAppBuilderStore } from '../store/storeRegistry';
import { fetchChartDrill, errorDetail } from './api';
import { chartValuesOf } from './chartQueryBindings';
import type { ChartPoint } from './types';

/**
 * The rows behind one point of a chart: an `appbuilder-chart-point` click with intent 'drill' on a 'chart' page query
 * asks the server for them with the chart's filters, range and page values plus the point's x and group values. The
 * answer is masked and tenant-filtered like any page query.
 */
export const CHART_POINT_EVENT = 'appbuilder-chart-point';

export interface ChartPointDetail {
  version: 1;
  componentId: string;
  pageId: number | null;
  queryName: string | null;
  intent: 'drill' | 'select' | 'param' | 'crossfilter';
  point: ChartPoint;
  series?: { key: string; label: string; axis?: string } | null;
  value?: number | null;
  row?: Record<string, unknown>;
  chartType?: string;
  bundled?: string[];
}

export interface DrillAnswer {
  columns: Array<{ name: string; label?: string | null }>;
  rows: Array<Record<string, unknown>>;
}

/** Can this query be drilled? Only chart queries know the rows behind their points. */
export const drillable = (queryName: string | null | undefined): boolean => {
  if (!queryName) return false;
  const def = getAppBuilderStore()?.getState().pageQueries?.[queryName];
  return def?.kind === 'chart' && !!def.chart;
};

/**
 * Column names of a page-query answer: plain names or {name,label} objects. The drill answer names its headers in
 * `columnLabels` (dataset field labels); columns without one keep their name.
 */
export const drillColumns = (raw: unknown, rows: Array<Record<string, unknown>>, labels?: unknown): DrillAnswer['columns'] => {
  const named = labels && typeof labels === 'object' && !Array.isArray(labels) ? labels as Record<string, unknown> : {};
  const labelOf = (name: string, own: unknown): string | null => {
    const v = own ?? named[name];
    return typeof v === 'string' && v.trim() ? v : null;
  };
  if (Array.isArray(raw) && raw.length) {
    return raw.map(c => typeof c === 'string' ? { name: c, label: labelOf(c, null) }
      : { name: String((c as any)?.name ?? ''), label: labelOf(String((c as any)?.name ?? ''), (c as any)?.label) })
      .filter(c => c.name);
  }
  return Object.keys(rows[0] || {}).map(name => ({ name, label: labelOf(name, null) }));
};

export const drillRows = async (queryName: string, point: ChartPoint, signal?: AbortSignal): Promise<DrillAnswer> => {
  const def = getAppBuilderStore()?.getState().pageQueries?.[queryName];
  if (!def || def.kind !== 'chart') throw new Error(`"${queryName}" is not a chart query.`);
  const values = chartValuesOf(def as any, (window as any).capiscoSelectedRow);
  const resp = await fetchChartDrill(def, values, point, undefined, signal);
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(errorDetail(text) || `HTTP ${resp.status}`);
  }
  const payload = await resp.json();
  const rows: Array<Record<string, unknown>> = Array.isArray(payload?.rows) ? payload.rows : Array.isArray(payload?.data) ? payload.data : [];
  return { columns: drillColumns(payload?.columns, rows, payload?.columnLabels), rows };
};
