/**
 * The chart description (page query kind 'chart') and the answers of the chart endpoints, as the backend defines
 * them. Wire shapes only - the builder's own state lives in components/chartbuilder/state.ts.
 */

export type Aggregate = 'sum' | 'avg' | 'count' | 'count_distinct' | 'min' | 'max' | 'median' | 'p90' | 'p95' | 'p99';
export const AGGREGATES: Aggregate[] = ['sum', 'avg', 'count', 'count_distinct', 'min', 'max', 'median', 'p90', 'p95', 'p99'];
/** What a personal field may be used for: counted, never shown. */
export const PERSONAL_AGGREGATES: Aggregate[] = ['count', 'count_distinct'];
export const PERSONAL_FILTER_OPS: FilterOp[] = ['is null', 'is not null'];

export type Grain = 'minute' | '5m' | '15m' | 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year';
export const GRAINS: Grain[] = ['minute', '5m', '15m', 'hour', 'day', 'week', 'month', 'quarter', 'year'];

export type FilterOp = '=' | '!=' | 'in' | 'not in' | '>' | '>=' | '<' | '<=' | 'between' | 'like' | 'is null' | 'is not null';

export interface ChartMetricSpec {
  id?: string;
  /** a dataset metric by name */
  metric?: string;
  column?: string;
  aggregate?: Aggregate;
  label?: string;
  format?: string;
}

export interface ChartFilterSpec {
  column: string;
  op: FilterOp;
  value?: string | number | boolean;
  values?: Array<string | number | boolean>;
  /** the page value of this name (values[param]) */
  param?: string;
  required?: boolean;
}

export interface ChartSpec {
  version: 1;
  metrics: ChartMetricSpec[];
  x?: { column: string; grain?: Grain };
  groupBy?: string[];
  seriesLimit?: { count: number; metric?: string; rest?: 'other' | 'drop'; otherLabel?: string };
  filters?: ChartFilterSpec[];
  time?: { column?: string; range?: string; param?: string };
  timeZone?: string;
  sort?: Array<{ by: string; desc?: boolean }>;
  rowLimit?: number;
  analysis?: {
    comparison?: { offsets: string[]; output?: 'actual' | 'difference' | 'percent' | 'ratio' };
    rolling?: { type: 'mean' | 'sum' | 'std' | 'cumsum'; window?: number };
    contribution?: { orientation: 'row' | 'column' };
    fill?: 'zero' | 'null' | 'previous';
    band?: { weeks: number; stat?: 'minmax' | 'quantiles'; quantiles?: [number, number] };
  };
  drill?: { columns?: string[]; limit?: number };
  /** the page's cross-filters (cf.<field> page values) narrow this chart on fields of the same name */
  crossFilter?: boolean;
}

export type ColumnRole = 'x' | 'group' | 'metric' | 'compare' | 'bandLow' | 'bandHigh' | 'share';

export interface ChartColumn {
  name: string;
  role: ColumnRole;
  type?: string;
  grain?: string;
  label?: string;
  format?: string;
  metric?: string;
  offset?: string;
  output?: string;
}

export interface ChartResult {
  columns: ChartColumn[];
  rows: Array<Record<string, unknown>>;
  rowCount: number;
  truncated: boolean;
  executionTimeMs: number;
  range?: { from: string; to: string; timeZone?: string | null } | null;
  /** only with crossFilter: true - the cross-filter fields applied, and the ones the dataset does not have */
  crossFilter?: { applied: string[]; ignored: string[] } | null;
}

export type FieldType = 'time' | 'text' | 'number' | 'boolean';

export interface DatasetField {
  name: string;
  label?: string | null;
  type: FieldType;
  personal: boolean;
  format?: string | null;
  usage: { dimension: boolean; timeAxis: boolean; filterOps: FilterOp[]; aggregates: Aggregate[] };
}

export interface DatasetMetric {
  name: string;
  label?: string | null;
  format?: string | null;
  description?: string | null;
}

/** GET /api/appbuilder/v2/chart/datasets/{id}/fields */
export interface DatasetFields {
  datasetId: number;
  name: string;
  chartable: boolean;
  reason?: string | null;
  dialect?: string | null;
  defaultTimeColumn?: string | null;
  fields: DatasetField[];
  metrics: DatasetMetric[];
  capabilities?: { grains?: Grain[]; approximateQuantiles?: boolean; maxRows?: number };
}

/** POST /api/appbuilder/v2/chart/explain */
export interface ChartExplain {
  dialect: string;
  sql: string;
  seriesSql?: string | null;
  drillSql?: string | null;
  /** the chart as ONE SQL page query with the answer's column names (widget editor "continue in SQL"); null for top N, comparison, band */
  pageSql?: string | null;
  notes?: string[];
}

/** body.point of the drill endpoints */
export interface ChartPoint {
  x?: unknown;
  groups?: Record<string, unknown>;
}
