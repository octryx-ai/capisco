import type { Aggregate, FilterOp, Grain } from '../../chartquery/types';
import { browserTimeZone } from '../../../utils/timeZones';

/**
 * What the builder window holds while someone builds a chart. It is deliberately richer than one chart type needs:
 * switching the type keeps every field (a KPI tile has no x axis, but going back to the line chart finds it again);
 * only the spec built from it (spec.ts) leaves out what the chosen type cannot show.
 */

export type BuilderTypeId =
  | 'line'
  | 'bar'
  | 'barStacked'
  | 'area'
  | 'pie'
  | 'bignumber'
  | 'stat'
  | 'table'
  | 'heatmap'
  | 'scatter'
  | 'funnel'
  | 'treemap'
  | 'sankey'
  | 'geomap'
  | 'calendarheatmap'
  | 'sunburst'
  | 'partition'
  | 'choropleth'
  | 'timeseriestable'
  | 'bullet'
  | 'gantt'
  | 'horizon'
  | 'flowmap'
  | 'densitymap'
  | 'regionmap';

export interface BuilderMetric {
  /** stable within the window (React key); the answer column id is derived in spec.ts */
  key: string;
  /** a dataset metric by name */
  metric?: string;
  column?: string;
  aggregate?: Aggregate;
  label?: string;
  format?: string;
}

export interface BuilderFilter {
  key: string;
  column: string;
  op: FilterOp;
  /** one value; between: the lower bound */
  value?: string;
  /** between: the upper bound */
  value2?: string;
  /** in / not in: comma separated in the UI, a list here */
  values?: string[];
  /** where the value comes from instead: a page filter name ("tenant"), or "param.x" / "input.x" / "row.x" */
  bind?: string;
  required?: boolean;
}

export interface BuilderAnalysis {
  comparison?: { offsets: string[]; output: 'actual' | 'difference' | 'percent' | 'ratio' };
  rolling?: { type: 'mean' | 'sum' | 'std' | 'cumsum'; window?: number };
  contribution?: { orientation: 'row' | 'column' };
  fill?: 'zero' | 'null' | 'previous';
  band?: { weeks: number; stat: 'minmax' | 'quantiles'; quantiles?: [number, number] };
}

export type PointClick = '' | 'select' | 'drill' | 'crossfilter';

/** The widget's part in the page cross-filter (crossfilter/model.ts), written as crossFilter* widget properties. */
export interface BuilderCrossFilter {
  /** '' = x and split of the clicked point, 'fields' = the named fields, 'off' = sends nothing */
  emit: '' | 'fields' | 'off';
  fields: string[];
  /** 'off' = this chart is not filtered by the page (its description says crossFilter: false) */
  receive: '' | 'off';
  ignore: string[];
  /** page field = own field, comma separated */
  map: string;
}

export interface BuilderState {
  datasetId: string;
  type: BuilderTypeId;
  x: { column: string; grain?: Grain } | null;
  metrics: BuilderMetric[];
  groupBy: string[];
  topN: { count: number; metricKey?: string; rest: 'other' | 'drop'; otherLabel?: string } | null;
  filters: BuilderFilter[];
  time: { column?: string; range?: string; bind?: string } | null;
  /** '' = the database's zone */
  timeZone: string;
  sort: { by: string; desc: boolean } | null;
  rowLimit?: number;
  analysis: BuilderAnalysis;
  drill: { columns: string[]; limit?: number };
  /** name of the page query the widget reads */
  queryName: string;
  /** the widget's title (component.content) */
  title?: string;
  /** widget look written to the widget's properties (Aussehen step): axis titles, legend, grid, colours, height ... */
  look: Record<string, string>;
  /** metric keys drawn against the right axis (chart widget, y2Fields) */
  rightAxis: string[];
  /** lines across the chart (Analyse); written to the widget when the renderer supports them */
  thresholds: Array<{ key: string; value: string; label?: string; tone?: 'critical' | 'warning' | 'good' | 'neutral' }>;
  interaction: { pointClick: PointClick; refreshFrom?: string; refreshIntervalMs?: number; crossFilter?: BuilderCrossFilter };
}

export type XNeed = 'required' | 'optional' | 'none';

export interface TypeInfo {
  id: BuilderTypeId;
  /** the widget module that shows it */
  widget: string;
  x: XNeed;
  /** a time x makes sense (false: categories only, e.g. pie, treemap) */
  timeX: boolean;
  groupsMin: number;
  groupsMax: number;
  metricsMin: number;
  metricsMax: number;
  /** comparison / band columns can be shown */
  analysis: boolean;
  /** the widget emits the point event (appbuilder-chart-point) like the chart widget */
  pointClick?: boolean;
  /** the x must be a time field (a day per cell, a time column per row) - buildSpec refuses anything else */
  timeXOnly?: boolean;
}

export const TYPES: TypeInfo[] = [
  { id: 'line', widget: 'chart', x: 'required', timeX: true, groupsMin: 0, groupsMax: 1, metricsMin: 1, metricsMax: 20, analysis: true },
  { id: 'bar', widget: 'chart', x: 'required', timeX: true, groupsMin: 0, groupsMax: 1, metricsMin: 1, metricsMax: 20, analysis: true },
  { id: 'barStacked', widget: 'chart', x: 'required', timeX: true, groupsMin: 0, groupsMax: 1, metricsMin: 1, metricsMax: 20, analysis: true },
  { id: 'area', widget: 'chart', x: 'required', timeX: true, groupsMin: 0, groupsMax: 1, metricsMin: 1, metricsMax: 20, analysis: true },
  { id: 'pie', widget: 'chart', x: 'required', timeX: false, groupsMin: 0, groupsMax: 0, metricsMin: 1, metricsMax: 1, analysis: false },
  { id: 'bignumber', widget: 'bignumber', x: 'none', timeX: false, groupsMin: 0, groupsMax: 0, metricsMin: 1, metricsMax: 1, analysis: true },
  { id: 'stat', widget: 'stat', x: 'none', timeX: false, groupsMin: 0, groupsMax: 0, metricsMin: 1, metricsMax: 1, analysis: false },
  { id: 'table', widget: 'aggrid', x: 'optional', timeX: true, groupsMin: 0, groupsMax: 3, metricsMin: 1, metricsMax: 20, analysis: true },
  { id: 'heatmap', widget: 'heatmap', x: 'required', timeX: true, groupsMin: 1, groupsMax: 1, metricsMin: 1, metricsMax: 1, analysis: false },
  { id: 'scatter', widget: 'scatter', x: 'required', timeX: false, groupsMin: 0, groupsMax: 1, metricsMin: 2, metricsMax: 3, analysis: false },
  { id: 'funnel', widget: 'funnel', x: 'none', timeX: false, groupsMin: 0, groupsMax: 0, metricsMin: 2, metricsMax: 10, analysis: false },
  { id: 'treemap', widget: 'treemap', x: 'required', timeX: false, groupsMin: 0, groupsMax: 1, metricsMin: 1, metricsMax: 1, analysis: false },
  { id: 'sankey', widget: 'sankey', x: 'required', timeX: false, groupsMin: 1, groupsMax: 1, metricsMin: 1, metricsMax: 1, analysis: false },
  { id: 'geomap', widget: 'geomap', x: 'required', timeX: false, groupsMin: 1, groupsMax: 2, metricsMin: 1, metricsMax: 1, analysis: false, pointClick: true },
  // Chart types: x = day / levels / country / time / label as the widget reads it (modules/vizkit fieldOr)
  {
    id: 'calendarheatmap',
    widget: 'calendarheatmap',
    x: 'required',
    timeX: true,
    groupsMin: 0,
    groupsMax: 0,
    metricsMin: 1,
    metricsMax: 1,
    analysis: false,
    pointClick: true,
    timeXOnly: true
  },
  {
    id: 'sunburst',
    widget: 'sunburst',
    x: 'required',
    timeX: false,
    groupsMin: 1,
    groupsMax: 3,
    metricsMin: 1,
    metricsMax: 1,
    analysis: false,
    pointClick: true
  },
  {
    id: 'partition',
    widget: 'partition',
    x: 'required',
    timeX: false,
    groupsMin: 1,
    groupsMax: 3,
    metricsMin: 1,
    metricsMax: 1,
    analysis: false,
    pointClick: true
  },
  {
    id: 'choropleth',
    widget: 'choropleth',
    x: 'required',
    timeX: false,
    groupsMin: 0,
    groupsMax: 0,
    metricsMin: 1,
    metricsMax: 1,
    analysis: false,
    pointClick: true
  },
  {
    id: 'timeseriestable',
    widget: 'timeseriestable',
    x: 'required',
    timeX: true,
    groupsMin: 0,
    groupsMax: 1,
    metricsMin: 1,
    metricsMax: 20,
    analysis: true,
    pointClick: true,
    timeXOnly: true
  },
  { id: 'bullet', widget: 'bullet', x: 'optional', timeX: false, groupsMin: 0, groupsMax: 0, metricsMin: 1, metricsMax: 6, analysis: false, pointClick: true },
  { id: 'gantt', widget: 'gantt', x: 'required', timeX: false, groupsMin: 0, groupsMax: 1, metricsMin: 2, metricsMax: 2, analysis: false, pointClick: true },
  {
    id: 'horizon',
    widget: 'horizon',
    x: 'required',
    timeX: true,
    groupsMin: 0,
    groupsMax: 1,
    metricsMin: 1,
    metricsMax: 20,
    analysis: false,
    pointClick: true,
    timeXOnly: true
  },
  // Map layers - flows (x = from, split = to), density (x = latitude, split = longitude), regions (x = region code)
  { id: 'flowmap', widget: 'geomap', x: 'required', timeX: false, groupsMin: 1, groupsMax: 1, metricsMin: 1, metricsMax: 1, analysis: false, pointClick: true },
  {
    id: 'densitymap',
    widget: 'geomap',
    x: 'required',
    timeX: false,
    groupsMin: 1,
    groupsMax: 1,
    metricsMin: 1,
    metricsMax: 1,
    analysis: false,
    pointClick: true
  },
  {
    id: 'regionmap',
    widget: 'choropleth',
    x: 'required',
    timeX: false,
    groupsMin: 0,
    groupsMax: 0,
    metricsMin: 1,
    metricsMax: 1,
    analysis: false,
    pointClick: true
  }
];

export const typeInfo = (id: BuilderTypeId): TypeInfo => TYPES.find(t => t.id === id) || TYPES[0];

/** Widgets whose panel offers "Chart bauen", with the type the builder starts on. Pivot and histogram are not here:
 * the pivot aggregates over SQL itself, the histogram bins raw values - both need rows, not a chart answer. */
export const BUILDER_WIDGETS: Record<string, BuilderTypeId> = {
  chart: 'bar',
  bignumber: 'bignumber',
  stat: 'stat',
  aggrid: 'table',
  heatmap: 'heatmap',
  scatter: 'scatter',
  funnel: 'funnel',
  treemap: 'treemap',
  sankey: 'sankey',
  geomap: 'geomap',
  calendarheatmap: 'calendarheatmap',
  sunburst: 'sunburst',
  partition: 'partition',
  choropleth: 'choropleth',
  timeseriestable: 'timeseriestable',
  bullet: 'bullet',
  gantt: 'gantt',
  horizon: 'horizon'
};

/** The builder type for an existing widget (the chart widget by its chartType). */
export const typeForWidget = (widget: string, props: Record<string, unknown> = {}): BuilderTypeId => {
  if (widget === 'chart') {
    const ct = String(props.chartType || 'bar');
    if (ct === 'line' || ct === 'area' || ct === 'pie') return ct;
    return props.stacked === 'true' || props.stacked === true ? 'barStacked' : 'bar';
  }
  // one widget, several layers: the layer decides the builder type
  if (widget === 'geomap') return props.mapLayer === 'flows' ? 'flowmap' : props.mapLayer === 'density' ? 'densitymap' : 'geomap';
  if (widget === 'choropleth') return props.mapLevel === 'regions' ? 'regionmap' : 'choropleth';
  return BUILDER_WIDGETS[widget] || 'bar';
};

let counter = 0;
export const newKey = (prefix: string): string => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

export const emptyState = (datasetId: string, type: BuilderTypeId, queryName: string): BuilderState => ({
  datasetId,
  type,
  x: null,
  metrics: [],
  groupBy: [],
  topN: null,
  filters: [],
  time: null,
  timeZone: browserTimeZone(),
  sort: null,
  analysis: {},
  drill: { columns: [] },
  queryName,
  look: {},
  rightAxis: [],
  thresholds: [],
  interaction: { pointClick: '' }
});

/** Relative ranges offered in the time picker (the server's grammar). */
export const RANGES = [
  'last 15 minutes',
  'last 60 minutes',
  'last 24 hours',
  'today',
  'yesterday',
  'last 7 days',
  'last 30 days',
  'last 90 days',
  'this week',
  'this month',
  'last 3 months',
  'last 12 months'
];

export const COMPARISON_OFFSETS = ['1 day', '1 week', '4 weeks', '1 month', '1 year'];
