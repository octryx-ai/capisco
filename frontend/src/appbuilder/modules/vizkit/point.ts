import { CHART_POINT_EVENT } from '../chart/pointClick';
import type { ChartPointDetail } from '../chart/pointClick';
import { announceSelection } from '../../utils/selection';
import { setPageParam } from '../../utils/pageParams';
import type { VizOptions } from './options';

/**
 * A click on a mark of this family as the page event the chart widget already
 * emits (`appbuilder-chart-point`, detail v1).
 * `point` is exactly body.point of POST /pages/{id}/chart/drill: x = the raw
 * value of the answer's x column, groups = the split columns of the mark.
 */
export interface PointArgs {
  componentId: string;
  pageId?: number | null;
  queryName?: string | null;
  chartType: string;
  x: unknown;
  groups?: Record<string, string>;
  value?: number | null;
  series?: { key: string; label: string } | null;
  row?: Record<string, unknown>;
}

export const pointDetail = (opts: VizOptions, a: PointArgs): ChartPointDetail | null => {
  if (!opts.pointClick) return null;
  return {
    version: 1,
    componentId: a.componentId,
    pageId: a.pageId ?? null,
    queryName: a.queryName || null,
    intent: opts.pointClick,
    point: { x: a.x, groups: { ...(a.groups || {}) } },
    series: a.series ? { key: a.series.key, label: a.series.label, axis: 'left' } : null,
    value: typeof a.value === 'number' && Number.isFinite(a.value) ? a.value : null,
    row: { ...(a.row || {}) },
    chartType: a.chartType
  };
};

/** Emit (and for select / param do the page side as the chart does). Returns the detail, null when clicks are off. */
export const emitPoint = (opts: VizOptions, a: PointArgs): ChartPointDetail | null => {
  const detail = pointDetail(opts, a);
  if (!detail) return null;
  if (detail.intent === 'select') announceSelection({ ...detail.row, ...detail.point.groups }, a.componentId);
  if (detail.intent === 'param' && opts.pointParam) setPageParam(opts.pointParam, detail.point.x);
  if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent(CHART_POINT_EVENT, { detail }));
  return detail;
};
