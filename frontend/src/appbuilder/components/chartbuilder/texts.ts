import type { TFunction } from 'i18next';
import type { Aggregate, FilterOp, Grain } from '../../chartquery/types';
import type { BuilderTypeId } from './state';
import type { ProblemCode } from './spec';

/** The builder's readable names - literal keys, so the i18n seed check can trace every one. */
type T = TFunction | ((key: string, options?: Record<string, unknown>) => string);

export const typeLabels = (t: T): Record<BuilderTypeId, string> => ({
  line: t('chartBuilder.type.line', { defaultValue: 'Line' }),
  bar: t('chartBuilder.type.bar', { defaultValue: 'Bars' }),
  barStacked: t('chartBuilder.type.barStacked', { defaultValue: 'Stacked' }),
  area: t('chartBuilder.type.area', { defaultValue: 'Area' }),
  pie: t('chartBuilder.type.pie', { defaultValue: 'Pie' }),
  bignumber: t('chartBuilder.type.bignumber', { defaultValue: 'Big number' }),
  stat: t('chartBuilder.type.stat', { defaultValue: 'KPI tile' }),
  table: t('chartBuilder.type.table', { defaultValue: 'Table' }),
  heatmap: t('chartBuilder.type.heatmap', { defaultValue: 'Heatmap' }),
  scatter: t('chartBuilder.type.scatter', { defaultValue: 'Scatter' }),
  funnel: t('chartBuilder.type.funnel', { defaultValue: 'Funnel' }),
  treemap: t('chartBuilder.type.treemap', { defaultValue: 'Treemap' }),
  sankey: t('chartBuilder.type.sankey', { defaultValue: 'Flow' }),
  geomap: t('chartBuilder.type.geomap', { defaultValue: 'Map' }),
  calendarheatmap: t('chartBuilder.type.calendarheatmap', { defaultValue: 'Calendar' }),
  sunburst: t('chartBuilder.type.sunburst', { defaultValue: 'Sunburst' }),
  partition: t('chartBuilder.type.partition', { defaultValue: 'Partition' }),
  choropleth: t('chartBuilder.type.choropleth', { defaultValue: 'World map' }),
  timeseriestable: t('chartBuilder.type.timeseriestable', { defaultValue: 'Trend table' }),
  bullet: t('chartBuilder.type.bullet', { defaultValue: 'Bullet' }),
  gantt: t('chartBuilder.type.gantt', { defaultValue: 'Gantt' }),
  horizon: t('chartBuilder.type.horizon', { defaultValue: 'Horizon' }),
  flowmap: t('chartBuilder.type.flowmap', { defaultValue: 'Flow map' }),
  densitymap: t('chartBuilder.type.densitymap', { defaultValue: 'Density map' }),
  regionmap: t('chartBuilder.type.regionmap', { defaultValue: 'Region map' })
});

export const aggregateLabels = (t: T): Record<Aggregate, string> => ({
  sum: t('chartBuilder.agg.sum', { defaultValue: 'Sum' }),
  avg: t('chartBuilder.agg.avg', { defaultValue: 'Mean' }),
  count: t('chartBuilder.agg.count', { defaultValue: 'Count' }),
  count_distinct: t('chartBuilder.agg.countDistinct', { defaultValue: 'Count distinct' }),
  min: t('chartBuilder.agg.min', { defaultValue: 'Minimum' }),
  max: t('chartBuilder.agg.max', { defaultValue: 'Maximum' }),
  median: t('chartBuilder.agg.median', { defaultValue: 'Median' }),
  p90: t('chartBuilder.agg.p90', { defaultValue: '90th percentile' }),
  p95: t('chartBuilder.agg.p95', { defaultValue: '95th percentile' }),
  p99: t('chartBuilder.agg.p99', { defaultValue: '99th percentile' })
});

export const grainLabels = (t: T): Record<Grain, string> => ({
  minute: t('chartBuilder.grain.minute', { defaultValue: 'per minute' }),
  '5m': t('chartBuilder.grain.5m', { defaultValue: 'per 5 minutes' }),
  '15m': t('chartBuilder.grain.15m', { defaultValue: 'per 15 minutes' }),
  hour: t('chartBuilder.grain.hour', { defaultValue: 'per hour' }),
  day: t('chartBuilder.grain.day', { defaultValue: 'per day' }),
  week: t('chartBuilder.grain.week', { defaultValue: 'per week' }),
  month: t('chartBuilder.grain.month', { defaultValue: 'per month' }),
  quarter: t('chartBuilder.grain.quarter', { defaultValue: 'per quarter' }),
  year: t('chartBuilder.grain.year', { defaultValue: 'per year' })
});

export const opLabels = (t: T): Record<FilterOp, string> => ({
  '=': '=',
  '!=': '≠',
  '>': '>',
  '>=': '≥',
  '<': '<',
  '<=': '≤',
  in: t('chartBuilder.op.in', { defaultValue: 'is one of' }),
  'not in': t('chartBuilder.op.notIn', { defaultValue: 'is none of' }),
  between: t('chartBuilder.op.between', { defaultValue: 'between' }),
  like: t('chartBuilder.op.like', { defaultValue: 'matches' }),
  'is null': t('chartBuilder.op.isNull', { defaultValue: 'is empty' }),
  'is not null': t('chartBuilder.op.isNotNull', { defaultValue: 'is not empty' })
});

export const rangeLabel = (t: T, range: string): string => {
  const m = /^last (\d+) (minute|hour|day|week|month)s?$/.exec(range);
  if (m) {
    const n = Number(m[1]);
    switch (m[2]) {
      case 'minute':
        return t('chartBuilder.range.lastMinutes', { defaultValue: 'last {{n}} minutes', n });
      case 'hour':
        return t('chartBuilder.range.lastHours', { defaultValue: 'last {{n}} hours', n });
      case 'day':
        return t('chartBuilder.range.lastDays', { defaultValue: 'last {{n}} days', n });
      case 'week':
        return t('chartBuilder.range.lastWeeks', { defaultValue: 'last {{n}} weeks', n });
      default:
        return t('chartBuilder.range.lastMonths', { defaultValue: 'last {{n}} months', n });
    }
  }
  switch (range) {
    case 'today':
      return t('chartBuilder.range.today', { defaultValue: 'today' });
    case 'yesterday':
      return t('chartBuilder.range.yesterday', { defaultValue: 'yesterday' });
    case 'this week':
      return t('chartBuilder.range.thisWeek', { defaultValue: 'this week' });
    case 'this month':
      return t('chartBuilder.range.thisMonth', { defaultValue: 'this month' });
    default:
      return range;
  }
};

export const offsetLabel = (t: T, offset: string): string => {
  switch (offset) {
    case '1 day':
      return t('chartBuilder.offset.day', { defaultValue: 'previous day' });
    case '1 week':
      return t('chartBuilder.offset.week', { defaultValue: 'previous week' });
    case '4 weeks':
      return t('chartBuilder.offset.fourWeeks', { defaultValue: '4 weeks earlier' });
    case '1 month':
      return t('chartBuilder.offset.month', { defaultValue: 'previous month' });
    case '1 year':
      return t('chartBuilder.offset.year', { defaultValue: 'previous year' });
    default:
      return offset;
  }
};

export const problemText = (t: T, code: ProblemCode, subject?: string): string => {
  const s = { field: subject || '' };
  switch (code) {
    case 'noDataset':
      return t('chartBuilder.problem.noDataset', { defaultValue: 'Choose a dataset.' });
    case 'noMetrics':
      return t('chartBuilder.problem.noMetrics', { defaultValue: 'Add a metric - what should be counted or summed?' });
    case 'tooFewMetrics':
      return t('chartBuilder.problem.tooFewMetrics', { defaultValue: 'This chart type needs more metrics.' });
    case 'tooManyMetrics':
      return t('chartBuilder.problem.tooManyMetrics', { defaultValue: 'This chart type shows fewer metrics; the extra ones are left out.' });
    case 'needsX':
      return t('chartBuilder.problem.needsX', { defaultValue: 'Choose the x axis.' });
    case 'needsGroup':
      return t('chartBuilder.problem.needsGroup', { defaultValue: 'This chart type needs a split ("Split by").' });
    case 'personalX':
      return t('chartBuilder.problem.personalX', { defaultValue: '{{field}} is personal data and cannot be an axis.', field: s.field });
    case 'personalGroup':
      return t('chartBuilder.problem.personalGroup', { defaultValue: '{{field}} is personal data and cannot split the chart.', field: s.field });
    case 'personalAggregate':
      return t('chartBuilder.problem.personalAggregate', { defaultValue: '{{field}} is personal data: only count or count distinct.', field: s.field });
    case 'personalFilter':
      return t('chartBuilder.problem.personalFilter', { defaultValue: '{{field}} is personal data: filter only on empty / not empty.', field: s.field });
    case 'personalSort':
      return t('chartBuilder.problem.personalSort', { defaultValue: '{{field}} is personal data and cannot be a sort key.', field: s.field });
    case 'unknownField':
      return t('chartBuilder.problem.unknownField', { defaultValue: 'The dataset has no field {{field}}.', field: s.field });
    case 'contributionCombo':
      return t('chartBuilder.problem.contributionCombo', { defaultValue: 'Share cannot be combined with comparison, rolling or band.' });
    case 'xNotTime':
      return t('chartBuilder.problem.xNotTime', {
        defaultValue: '{{field}} is not a time field - this chart type needs a date or time on the x axis.',
        field: s.field
      });
    case 'needsTimeX':
      return t('chartBuilder.problem.needsTimeX', { defaultValue: 'Rolling, filling gaps and the usual band need a time x axis.' });
    case 'needsTime':
      return t('chartBuilder.problem.needsTime', { defaultValue: 'A comparison needs a time range (step Data).' });
    case 'bandGrain':
      return t('chartBuilder.problem.bandGrain', { defaultValue: 'The usual band works up to weekly points.' });
    case 'filterValue':
      return t('chartBuilder.problem.filterValue', { defaultValue: 'The filter on {{field}} has no value.', field: s.field });
  }
  return code;
};

/** Problems that still allow a preview and Apply (the spec simply leaves the extra out). */
export const SOFT_PROBLEMS: ProblemCode[] = ['tooManyMetrics'];
