import type { ChartFilterSpec, ChartMetricSpec, ChartSpec, DatasetField, DatasetFields, FilterOp } from '../../chartquery/types';
import { PERSONAL_AGGREGATES, PERSONAL_FILTER_OPS } from '../../chartquery/types';
import { bindingOf, bindingTemplate, paramNameOf } from '../../chartquery/chartQueryBindings';
import type { ChartParams } from '../../chartquery/chartQueryBindings';
import type { PageQueryDef } from '../../store/slices/pageQuerySlice';
import type { BuilderFilter, BuilderMetric, BuilderState } from './state';
import { emptyState, newKey, typeInfo } from './state';
import type { BuilderTypeId } from './state';

/**
 * Builder state <-> chart description: buildSpec omits what the chosen type cannot show (the state keeps it) and
 * reports every rule the server would refuse. Personal-data rules come first: a personal field is only ever counted or tested for empty.
 */

export type ProblemCode =
  | 'noDataset' | 'noMetrics' | 'tooManyMetrics' | 'tooFewMetrics' | 'needsX' | 'needsGroup'
  | 'personalX' | 'personalGroup' | 'personalAggregate' | 'personalFilter' | 'personalSort'
  | 'unknownField' | 'contributionCombo' | 'needsTimeX' | 'needsTime' | 'bandGrain' | 'filterValue' | 'xNotTime';

export interface Problem {
  code: ProblemCode;
  /** the field or metric concerned */
  subject?: string;
}

export interface Built {
  spec: ChartSpec;
  /** page value name -> placeholder (PageQueryDef.params) */
  params: ChartParams;
  /** answer column id per builder metric key */
  ids: Record<string, string>;
  problems: Problem[];
}

const fieldOf = (fields: DatasetFields | null | undefined, name: string | undefined): DatasetField | undefined =>
  name ? fields?.fields.find(f => f.name === name) : undefined;

/** A column id of the answer: [a-z][a-z0-9_]{0,39}, never a dataset field name, unique. */
export const metricIds = (metrics: BuilderMetric[], fields?: DatasetFields | null): Record<string, string> => {
  const taken = new Set((fields?.fields || []).map(f => f.name.toLowerCase()));
  const out: Record<string, string> = {};
  for (const m of metrics) {
    let base = m.metric ? m.metric
      : m.aggregate === 'count' && !m.column ? 'count'
      : `${m.column || 'value'}_${m.aggregate || 'sum'}`;
    base = base.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_');
    if (!/^[a-z]/.test(base)) base = `m_${base}`;
    base = base.slice(0, 36);
    let id = base;
    let n = 2;
    while (taken.has(id)) id = `${base}_${n++}`;
    taken.add(id);
    out[m.key] = id;
  }
  return out;
};

/** The answer's comparison column suffix of an offset: "1 week" -> 1w, "14 days" -> 2w, "1 month" -> 1m. */
export const offsetKey = (offset: string): string => {
  const m = /^\s*(\d{1,2})\s*(day|week|month|year)s?\s*$/i.exec(offset);
  if (!m) return offset.replace(/\s+/g, '');
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  if (unit === 'day') return n % 7 === 0 ? `${n / 7}w` : `${n}d`;
  return `${n}${unit[0]}`;
};

const COMPARE_SUFFIX = { actual: 'prev', difference: 'diff', percent: 'pct', ratio: 'ratio' } as const;

/** Answer columns of a comparison for one metric id. */
export const compareColumns = (id: string, state: Pick<BuilderState, 'analysis'>): string[] => {
  const c = state.analysis.comparison;
  if (!c || !c.offsets.length) return [];
  return c.offsets.map(o => `${id}__${COMPARE_SUFFIX[c.output || 'actual']}_${offsetKey(o)}`);
};

const typedValue = (field: DatasetField | undefined, raw: string): string | number | boolean => {
  const text = raw.trim();
  if (field?.type === 'number' && text !== '' && Number.isFinite(Number(text))) return Number(text);
  if (field?.type === 'boolean' && (text === 'true' || text === 'false')) return text === 'true';
  return text;
};

const filterSpec = (f: BuilderFilter, field: DatasetField | undefined, params: ChartParams, problems: Problem[]): ChartFilterSpec | null => {
  const out: ChartFilterSpec = { column: f.column, op: f.op };
  if (f.op === 'is null' || f.op === 'is not null') return out;
  if (f.bind && f.bind.trim()) {
    const param = paramNameOf(f.bind);
    params[param] = bindingTemplate(f.bind);
    out.param = param;
    if (f.required) out.required = true;
    return out;
  }
  if (f.op === 'in' || f.op === 'not in') {
    const values = (f.values || []).map(v => v.trim()).filter(Boolean);
    if (!values.length) { problems.push({ code: 'filterValue', subject: f.column }); return null; }
    out.values = values.map(v => typedValue(field, v));
    return out;
  }
  if (f.op === 'between') {
    if (!String(f.value ?? '').trim() || !String(f.value2 ?? '').trim()) { problems.push({ code: 'filterValue', subject: f.column }); return null; }
    out.values = [typedValue(field, String(f.value)), typedValue(field, String(f.value2))];
    return out;
  }
  if (!String(f.value ?? '').trim()) { problems.push({ code: 'filterValue', subject: f.column }); return null; }
  out.value = typedValue(field, String(f.value));
  return out;
};

export const buildSpec = (state: BuilderState, fields?: DatasetFields | null): Built => {
  const info = typeInfo(state.type);
  const problems: Problem[] = [];
  const params: ChartParams = {};
  const known = (name: string) => !fields || fields.fields.some(f => f.name === name);
  if (!String(state.datasetId || '').trim()) problems.push({ code: 'noDataset' });

  // metrics: within what the type can show
  const metrics = state.metrics.slice(0, info.metricsMax);
  if (!metrics.length) problems.push({ code: 'noMetrics' });
  else if (metrics.length < info.metricsMin) problems.push({ code: 'tooFewMetrics' });
  if (state.metrics.length > info.metricsMax) problems.push({ code: 'tooManyMetrics' });
  const ids = metricIds(metrics, fields);
  const metricSpecs: ChartMetricSpec[] = metrics.map(m => {
    const id = ids[m.key];
    const spec: ChartMetricSpec = { id };
    if (m.metric) spec.metric = m.metric;
    else {
      spec.aggregate = m.aggregate || 'sum';
      if (m.column) spec.column = m.column;
      const field = fieldOf(fields, m.column);
      if (m.column && !known(m.column)) problems.push({ code: 'unknownField', subject: m.column });
      if (field?.personal && !PERSONAL_AGGREGATES.includes(spec.aggregate)) problems.push({ code: 'personalAggregate', subject: m.column });
    }
    if (m.label?.trim()) spec.label = m.label.trim();
    if (m.format?.trim()) spec.format = m.format.trim();
    return spec;
  });

  const spec: ChartSpec = { version: 1, metrics: metricSpecs };

  // x axis
  let timeX = false;
  if (info.x !== 'none' && state.x?.column) {
    const field = fieldOf(fields, state.x.column);
    if (!known(state.x.column)) problems.push({ code: 'unknownField', subject: state.x.column });
    if (field?.personal) problems.push({ code: 'personalX', subject: state.x.column });
    timeX = field ? field.type === 'time' : !!state.x.grain;
    spec.x = timeX ? { column: state.x.column, grain: state.x.grain || 'day' } : { column: state.x.column };
    // calendar, trend table, horizon: one cell / column per time step - a text or number x cannot be drawn
    if (info.timeXOnly && !timeX) problems.push({ code: 'xNotTime', subject: state.x.column });
  } else if (info.x === 'required') {
    problems.push({ code: 'needsX' });
  }

  // splits
  const groups = state.groupBy.filter(g => g && g !== spec.x?.column).slice(0, info.groupsMax);
  if (groups.length < info.groupsMin) problems.push({ code: 'needsGroup' });
  for (const g of groups) {
    if (!known(g)) problems.push({ code: 'unknownField', subject: g });
    if (fieldOf(fields, g)?.personal) problems.push({ code: 'personalGroup', subject: g });
  }
  if (groups.length) spec.groupBy = groups;

  // top N: for the split, or for a category x without split
  if (state.topN && state.topN.count > 0 && (groups.length || (spec.x && !timeX))) {
    const metricId = state.topN.metricKey ? ids[state.topN.metricKey] : undefined;
    spec.seriesLimit = { count: Math.max(1, Math.min(50, Math.round(state.topN.count))), rest: state.topN.rest };
    if (metricId) spec.seriesLimit.metric = metricId;
    if (state.topN.rest === 'other' && state.topN.otherLabel?.trim()) spec.seriesLimit.otherLabel = state.topN.otherLabel.trim();
  }

  // filters
  const filters: ChartFilterSpec[] = [];
  for (const f of state.filters) {
    if (!f.column) continue;
    const field = fieldOf(fields, f.column);
    if (!known(f.column)) problems.push({ code: 'unknownField', subject: f.column });
    if (field?.personal && !PERSONAL_FILTER_OPS.includes(f.op)) { problems.push({ code: 'personalFilter', subject: f.column }); continue; }
    const built = filterSpec(f, field, params, problems);
    if (built) filters.push(built);
  }
  if (filters.length) spec.filters = filters;

  // time range
  if (state.time && (state.time.range?.trim() || state.time.bind?.trim())) {
    const t: NonNullable<ChartSpec['time']> = {};
    if (state.time.column && state.time.column !== (timeX ? spec.x?.column : undefined)) t.column = state.time.column;
    if (state.time.range?.trim()) t.range = state.time.range.trim();
    if (state.time.bind?.trim()) {
      const param = paramNameOf(state.time.bind);
      params[param] = bindingTemplate(state.time.bind);
      t.param = param;
    }
    spec.time = t;
  }
  if (state.timeZone.trim()) spec.timeZone = state.timeZone.trim();

  // sort
  if (state.sort?.by) {
    const by = state.sort.by === 'x' ? 'x' : ids[state.sort.by] || state.sort.by;
    if (fieldOf(fields, by)?.personal) problems.push({ code: 'personalSort', subject: by });
    else if (by === 'x' ? !!spec.x : (groups.includes(by) || Object.values(ids).includes(by))) spec.sort = [{ by, desc: state.sort.desc }];
  }
  if (state.rowLimit && state.rowLimit > 0) spec.rowLimit = Math.min(20000, Math.round(state.rowLimit));

  // analysis
  const a = state.analysis;
  const analysis: NonNullable<ChartSpec['analysis']> = {};
  const hasTime = !!spec.time || timeX;
  if (info.analysis) {
    if (a.comparison?.offsets.length) {
      if (!spec.time) problems.push({ code: 'needsTime' });
      analysis.comparison = { offsets: a.comparison.offsets.slice(0, 3), output: a.comparison.output || 'actual' };
    }
    if (a.rolling) {
      if (!timeX) problems.push({ code: 'needsTimeX' });
      analysis.rolling = a.rolling.type === 'cumsum' ? { type: 'cumsum' } : { type: a.rolling.type, window: Math.max(2, Math.min(366, a.rolling.window || 7)) };
    }
    if (a.contribution) {
      if (a.comparison?.offsets.length || a.rolling || a.band) problems.push({ code: 'contributionCombo' });
      analysis.contribution = { orientation: a.contribution.orientation };
    }
    if (a.fill) {
      if (!timeX || !hasTime) problems.push({ code: 'needsTimeX' });
      analysis.fill = a.fill;
    }
    if (a.band) {
      if (!timeX) problems.push({ code: 'needsTimeX' });
      else if (['month', 'quarter', 'year'].includes(String(spec.x?.grain))) problems.push({ code: 'bandGrain' });
      analysis.band = a.band.stat === 'quantiles'
        ? { weeks: a.band.weeks, stat: 'quantiles', quantiles: a.band.quantiles || [0.1, 0.9] }
        : { weeks: a.band.weeks, stat: 'minmax' };
    }
  }
  if (Object.keys(analysis).length) spec.analysis = analysis;

  // drill
  if (state.drill.columns.length || state.drill.limit) {
    spec.drill = {};
    if (state.drill.columns.length) spec.drill.columns = state.drill.columns.filter(known);
    if (state.drill.limit) spec.drill.limit = Math.max(1, Math.min(500, Math.round(state.drill.limit)));
  }

  return { spec, params, ids, problems };
};

/** The state behind an existing chart query (the builder reopened on a widget that already reads one). */
export const parseSpec = (def: PageQueryDef, type: BuilderTypeId): BuilderState => {
  const chart = def.chart;
  const state = emptyState(String(def.datasetId ?? ''), type, def.name);
  if (!chart) return state;
  state.metrics = (chart.metrics || []).map(m => ({
    key: m.id || newKey('m'), metric: m.metric, column: m.column, aggregate: m.metric ? undefined : m.aggregate,
    label: m.label, format: m.format
  }));
  const keyOfId = (id?: string) => id ? state.metrics.find(m => m.key === id)?.key : undefined;
  state.x = chart.x ? { column: chart.x.column, grain: chart.x.grain } : null;
  state.groupBy = [...(chart.groupBy || [])];
  if (chart.seriesLimit) {
    state.topN = { count: chart.seriesLimit.count, metricKey: keyOfId(chart.seriesLimit.metric), rest: chart.seriesLimit.rest || 'other',
      otherLabel: chart.seriesLimit.otherLabel };
  }
  const bindOf = (param?: string): string | undefined => {
    if (!param) return undefined;
    const b = bindingOf(def.params?.[param]);
    if (!b) return param;
    return b.startsWith('filter.') ? b.slice('filter.'.length) : b;
  };
  state.filters = (chart.filters || []).map(f => {
    const out: BuilderFilter = { key: newKey('f'), column: f.column, op: f.op as FilterOp };
    if (f.param) { out.bind = bindOf(f.param); if (f.required) out.required = true; }
    else if (f.op === 'between') { out.value = String(f.values?.[0] ?? ''); out.value2 = String(f.values?.[1] ?? ''); }
    else if (f.op === 'in' || f.op === 'not in') out.values = (f.values || []).map(String);
    else if (f.value !== undefined) out.value = String(f.value);
    return out;
  });
  if (chart.time) state.time = { column: chart.time.column, range: chart.time.range, bind: bindOf(chart.time.param) };
  state.timeZone = chart.timeZone || '';
  const sort = chart.sort?.[0];
  if (sort) state.sort = { by: sort.by === 'x' ? 'x' : keyOfId(sort.by) || sort.by, desc: !!sort.desc };
  state.rowLimit = chart.rowLimit;
  const a = chart.analysis || {};
  state.analysis = {
    comparison: a.comparison ? { offsets: [...a.comparison.offsets], output: a.comparison.output || 'actual' } : undefined,
    rolling: a.rolling ? { type: a.rolling.type, window: a.rolling.window } : undefined,
    contribution: a.contribution ? { orientation: a.contribution.orientation } : undefined,
    fill: a.fill,
    band: a.band ? { weeks: a.band.weeks, stat: a.band.stat || 'minmax', quantiles: a.band.quantiles } : undefined
  };
  state.drill = { columns: [...(chart.drill?.columns || [])], limit: chart.drill?.limit };
  state.interaction = { pointClick: '', refreshFrom: def.refreshFrom, refreshIntervalMs: def.refreshIntervalMs };
  return state;
};

/** Is this use of the field allowed? The UI asks before it offers an action. */
export const allowedUse = (field: DatasetField, use: 'x' | 'group' | 'metric' | 'filter' | 'sort'): boolean => {
  if (field.personal) return use === 'metric' || use === 'filter';
  if (use === 'x') return field.usage.timeAxis || field.usage.dimension;
  if (use === 'group') return field.usage.dimension;
  return true;
};

/** The aggregates a field offers (personal: count / count distinct only). */
export const aggregatesOf = (field: DatasetField) =>
  field.personal ? field.usage.aggregates.filter(a => PERSONAL_AGGREGATES.includes(a)) : field.usage.aggregates;

/** The filter operators a field offers (personal: empty / not empty only). */
export const filterOpsOf = (field: DatasetField): FilterOp[] =>
  field.personal ? field.usage.filterOps.filter(op => PERSONAL_FILTER_OPS.includes(op)) : field.usage.filterOps;
