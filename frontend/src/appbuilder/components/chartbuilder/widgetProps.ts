import type { DatasetFields } from '../../chartquery/types';
import type { BuilderState } from './state';
import { typeInfo } from './state';
import type { Built } from './spec';
import { compareColumns } from './spec';
import { RENDERER } from './renderer';

/**
 * Which widget shows the chart and with which field properties, so existing widgets render a chart answer like SQL rows
 * (columns: x/splits by field, metrics by id, <id>__prev_1w, <id>__share). Only properties the widgets read are written; others stay as they are.
 */

export interface WidgetPatch {
  type: string;
  properties: Record<string, string>;
}

const label = (state: BuilderState, key: string, fields?: DatasetFields | null): string => {
  const m = state.metrics.find(x => x.key === key);
  if (!m) return '';
  if (m.label?.trim()) return m.label.trim();
  if (m.metric) return fields?.metrics.find(x => x.name === m.metric)?.label || m.metric;
  const f = fields?.fields.find(x => x.name === m.column);
  return [f?.label || m.column || '', m.aggregate || ''].filter(Boolean).join(' · ');
};

/** bignumber format from a metric format hint (integer, decimal:2, percent, currency:EUR, duration:ms ...). */
const numberFormat = (format?: string): { format?: string; decimals?: string; unit?: string } => {
  if (!format) return {};
  const [kind, arg] = format.split(':');
  if (kind === 'percent') return arg ? { format: 'percent', decimals: arg } : { format: 'percent' };
  if (kind === 'integer') return { format: 'integer' };
  if (kind === 'decimal') return { format: 'decimal', decimals: arg || '2' };
  if (kind === 'currency') return { format: 'number', unit: arg || '' };
  if (kind === 'duration') return { format: `duration:${arg === 's' ? 's' : 'ms'}` };
  return {};
};

/** The format of a metric: its own, else the dataset metric's. */
const metricFormat = (state: BuilderState, key: string, fields?: DatasetFields | null): string => {
  const m = state.metrics.find(x => x.key === key);
  return m?.format || (m?.metric ? fields?.metrics.find(x => x.name === m.metric)?.format || '' : '');
};

const sameScale = (state: BuilderState): boolean => {
  const output = state.analysis.comparison?.output || 'actual';
  return output === 'actual' || output === 'difference';
};

const GRAIN_FORMAT: Record<string, string> = {
  minute: 'datetime',
  '5m': 'datetime',
  '15m': 'datetime',
  hour: 'datetime',
  day: 'date',
  week: 'date',
  month: 'month',
  quarter: 'month',
  year: 'month'
};

/**
 * The chart renderer's properties ("renderer props"): band, threshold lines,
 * number formats per series and axis, dashed comparison series, the x format of the time grain. Written in full on
 * every apply ('' = off), so a setting taken back in the builder also leaves the widget.
 */
const jsonOf = (raw: unknown): unknown => {
  if (raw && typeof raw === 'object') return raw;
  try {
    return typeof raw === 'string' && raw.trim() ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
};
const objectOf = (raw: unknown): Record<string, unknown> => {
  const v = jsonOf(raw);
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
};
export const referenceLinesOf = (raw: unknown): unknown[] => {
  const v = jsonOf(raw);
  return Array.isArray(v) ? v : [];
};
/** A reference line the builder manages as a threshold: a fixed value on the left y axis. */
export const managedLine = (r: any): boolean =>
  !!r && typeof r === 'object' && (r.axis || 'y') === 'y' && !r.field && r.value !== undefined && r.value !== '' && Number.isFinite(Number(r.value));

const rendererProps = (
  state: BuilderState,
  built: Built,
  fields: DatasetFields | null | undefined,
  existing: Record<string, unknown>
): Record<string, string> => {
  const spec = built.spec;
  const p: Record<string, string> = {};
  const pie = state.type === 'pie';
  const long = !!spec.groupBy?.length;
  // the builder owns 'auto' bands only; bands set by hand in the panel stay
  // per-series settings of the panel survive, except for the columns this chart answers with (the builder decides those)
  const own = new Set(spec.metrics.flatMap(m => [m.id || '', `${m.id}__share`, ...compareColumns(m.id || '', state)]));
  const others = (raw: unknown) => Object.fromEntries(Object.entries(objectOf(raw)).filter(([k]) => !own.has(k)));
  if (RENDERER.band) p.bands = spec.analysis?.band && !pie ? 'auto' : existing.bands === 'auto' ? '' : String(existing.bands ?? '');
  if (RENDERER.thresholds) {
    const lines = pie
      ? []
      : state.thresholds
          .filter(th => th.value.trim() !== '' && Number.isFinite(Number(th.value)))
          .map(th => ({ axis: 'y', value: Number(th.value), label: th.label?.trim() || undefined, tone: th.tone || 'critical' }));
    // lines the builder does not manage (x lines, lines along a column, right axis) stay as they are
    const all = [...lines, ...referenceLinesOf(existing.referenceLines).filter(r => !managedLine(r))];
    p.referenceLines = all.length ? JSON.stringify(all) : '';
  }
  if (RENDERER.formats) {
    const share = !!spec.analysis?.contribution;
    const output = state.analysis.comparison?.output || 'actual';
    const formatOf = (key: string): string => {
      const m = state.metrics.find(x => x.key === key);
      if (share) return 'percent';
      return m?.format || (m?.metric ? fields?.metrics.find(x => x.name === m.metric)?.format || '' : '');
    };
    const formats: Record<string, string> = {};
    const left: string[] = [];
    const right: string[] = [];
    state.metrics.forEach(m => {
      const id = built.ids[m.key];
      if (!id) return;
      const f = formatOf(m.key);
      (state.rightAxis.includes(m.key) ? right : left).push(f);
      if (f) formats[share ? `${id}__share` : id] = f;
      compareColumns(id, state).forEach(c => {
        const cf = output === 'percent' ? 'percent' : output === 'ratio' ? 'decimal:2' : f;
        if (cf) formats[c] = cf;
      });
    });
    const one = (list: string[]) => (list.length && list.every(f => f && f === list[0]) ? list[0] : '');
    const merged = { ...others(existing.seriesFormats), ...formats };
    p.seriesFormats = !long && Object.keys(merged).length ? JSON.stringify(merged) : String(existing.seriesFormats ?? '');
    p.yFormat = long ? formatOf(state.metrics[0]?.key || '') : one(left);
    p.y2Format = long ? '' : !sameScale(state) && state.analysis.comparison?.offsets.length ? (output === 'percent' ? 'percent' : 'decimal:2') : one(right);
  }
  if (RENDERER.seriesStyles) {
    const styles: Record<string, { dash: true; mark?: 'line' }> = {};
    if (!long && !pie)
      built.spec.metrics.forEach(m =>
        compareColumns(m.id || '', state).forEach(c => {
          styles[c] = state.type === 'bar' || state.type === 'barStacked' || !sameScale(state) ? { dash: true, mark: 'line' } : { dash: true };
        })
      );
    const merged = { ...others(existing.seriesStyles), ...styles };
    p.seriesStyles = Object.keys(merged).length ? JSON.stringify(merged) : '';
  }
  if (RENDERER.xFormat) p.xFormat = spec.x?.grain ? GRAIN_FORMAT[spec.x.grain] || '' : '';
  return p;
};

export const widgetProps = (state: BuilderState, built: Built, fields?: DatasetFields | null, existing: Record<string, unknown> = {}): WidgetPatch => {
  const info = typeInfo(state.type);
  const spec = built.spec;
  const ids = state.metrics.map(m => built.ids[m.key]).filter(Boolean);
  const first = ids[0] || '';
  const firstKey = state.metrics.find(m => built.ids[m.key] === first)?.key || '';
  const x = spec.x?.column || '';
  const group = spec.groupBy?.[0] || '';
  const timeX = !!spec.x?.grain;
  const p: Record<string, string> = { queryName: state.queryName };
  const look = state.look;

  switch (info.widget) {
    case 'chart': {
      const pie = state.type === 'pie';
      p.chartType = state.type === 'barStacked' ? 'bar' : state.type;
      p.stacked = state.type === 'barStacked' ? 'true' : 'false';
      p.xField = x;
      p.xValueType = timeX ? 'timestamp' : '';
      if (group) {
        // long format: one series per split value
        p.seriesField = group;
        p.valueField = spec.analysis?.contribution ? `${first}__share` : first;
        p.yFields = '';
        p.y2Fields = '';
      } else {
        const right = new Set(state.rightAxis.map(key => built.ids[key]).filter(Boolean));
        const main = (id: string) => (spec.analysis?.contribution ? `${id}__share` : id);
        // an earlier value or a difference shares the metric's scale; a change in % or a ratio gets the right axis
        const compares = (id: string) => (pie ? [] : compareColumns(id, state));
        const scaleless = !sameScale(state);
        const left = ids.filter(id => !right.has(id)).flatMap(id => [main(id), ...(scaleless ? [] : compares(id))]);
        const rightCols = [
          ...ids.filter(id => right.has(id)).flatMap(id => [main(id), ...(scaleless ? [] : compares(id))]),
          ...(scaleless ? ids.flatMap(compares) : [])
        ];
        p.seriesField = '';
        p.valueField = '';
        p.yFields = pie ? first : left.join(',');
        p.y2Fields = pie ? '' : rightCols.join(',');
      }
      break;
    }
    case 'bignumber': {
      p.valueField = first;
      p.agg = 'first';
      const compare = compareColumns(first, state)[0];
      p.compareField = state.analysis.comparison?.output === 'actual' && compare ? compare : '';
      if (!look.label) p.label = label(state, firstKey, fields);
      Object.assign(p, numberFormat(metricFormat(state, firstKey, fields) || undefined));
      break;
    }
    case 'stat':
      p.valueField = first;
      p.agg = 'first';
      if (!look.label) p.label = label(state, firstKey, fields);
      // the KPI tile shows the metric's format (a rate as 0.87 %, not 0.00867); look.format (display) wins
      p.format = metricFormat(state, firstKey, fields);
      break;
    case 'aggrid':
      break;
    case 'heatmap':
      p.xField = x;
      p.yField = group;
      p.valueField = first;
      p.agg = 'sum';
      break;
    case 'scatter':
      p.xField = ids[0] || '';
      p.yField = ids[1] || '';
      p.sizeField = ids[2] || '';
      p.seriesField = group;
      break;
    case 'funnel':
      p.stages = JSON.stringify(state.metrics.slice(0, info.metricsMax).map(m => ({ label: label(state, m.key, fields), field: built.ids[m.key] })));
      break;
    case 'treemap':
      p.labelField = x;
      p.valueField = first;
      p.groupField = group;
      break;
    case 'sankey':
      p.sourceField = x;
      p.targetField = group;
      p.valueField = first;
      break;
    case 'geomap':
      // one widget, several layers: the layer is written every time, so switching the type switches the layer
      if (state.type === 'flowmap') {
        p.mapLayer = 'flows';
        p.fromField = x;
        p.toField = group;
        p.valueField = first;
        p.agg = 'sum';
        p.fromLatField = '';
        p.fromLonField = '';
        p.toLatField = '';
        p.toLonField = '';
      } else if (state.type === 'densitymap') {
        p.mapLayer = 'density';
        p.latField = x;
        p.lonField = group;
        p.valueField = first;
        p.agg = 'sum';
      } else {
        p.mapLayer = 'points';
        p.latField = x;
        p.lonField = group;
        p.labelField = spec.groupBy?.[1] || '';
        p.valueField = first;
      }
      break;
    // The widgets read the answer roles themselves too (modules/vizkit), the fields are written for the panel
    case 'calendarheatmap':
      p.dateField = x;
      p.valueField = first;
      p.agg = 'sum';
      break;
    case 'sunburst':
    case 'partition':
      p.levelFields = [x, ...(spec.groupBy || [])].filter(Boolean).join(',');
      p.valueField = first;
      break;
    case 'choropleth':
      if (state.type === 'regionmap') {
        p.mapLevel = 'regions';
        p.regionField = x;
      } else {
        p.mapLevel = 'countries';
        p.countryField = x;
      }
      p.valueField = first;
      p.agg = 'sum';
      break;
    case 'timeseriestable':
      p.timeField = x;
      p.entityField = group;
      p.valueFields = group ? first : ids.join(',');
      p.agg = 'sum';
      break;
    case 'bullet':
      p.labelField = x;
      p.valueField = ids[0] || '';
      p.targetField = ids[1] || '';
      p.rangeFields = ids.slice(2).join(',');
      break;
    case 'gantt':
      p.labelField = x;
      p.laneField = group;
      p.startField = ids[0] || '';
      p.endField = ids[1] || '';
      break;
    case 'horizon':
      p.timeField = x;
      p.seriesField = group;
      p.valueFields = group ? first : ids.join(',');
      break;
  }
  if (info.widget === 'chart') Object.assign(p, rendererProps(state, built, fields, existing));
  // look and interaction: what the Appearance / Interaction steps set (strings, as the panels write them)
  for (const [key, value] of Object.entries(look)) p[key] = value;
  if (info.widget === 'chart' || info.pointClick) p.pointClick = state.interaction.pointClick;
  return { type: info.widget, properties: p };
};
