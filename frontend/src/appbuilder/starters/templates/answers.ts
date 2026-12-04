import type { Aggregate, DatasetField, DatasetFields, Grain } from '../../chartquery/types';
import { aggregatesOf, allowedUse } from '../../components/chartbuilder/spec';

/**
 * The answers to a template's questions and what a dataset offers for each - pure functions over the field list of
 * GET /chart/datasets/{id}/fields. Personal fields keep the chart rules: only counted (count / count distinct),
 * never an axis or a split, so they are never offered as "By which field?" or "Which time field?".
 */

/** A key figure: a metric of the dataset, the number of rows, or an aggregate of a field. Encoded as one select value. */
export type MeasureChoice = string;

export interface Answers {
  datasetId: string;
  /** chosen key figures ("count", "metric:<name>", "field:<column>:<aggregate>"); "measure" questions use the first */
  measures: MeasureChoice[];
  time?: string;
  category?: string;
  grain: Grain;
  compare: string;
}

export const ROW_COUNT = 'count';

export interface MeasureOption { value: MeasureChoice; label: string; group: 'metric' | 'count' | 'field' }

/** The aggregates offered per field, in this order (what people mostly mean first). */
const AGG_ORDER: Aggregate[] = ['sum', 'count_distinct', 'avg', 'max', 'min', 'median', 'p95'];

export const measureOptions = (fields: DatasetFields | null, aggLabel: (a: Aggregate) => string, rowsLabel: string): MeasureOption[] => {
  if (!fields) return [];
  const out: MeasureOption[] = fields.metrics.map(m => ({ value: `metric:${m.name}`, label: m.label || m.name, group: 'metric' as const }));
  out.push({ value: ROW_COUNT, label: rowsLabel, group: 'count' });
  for (const f of fields.fields) {
    if (f.type === 'time') continue;
    const offered = aggregatesOf(f);
    const aggs = f.type === 'number' ? AGG_ORDER.filter(a => offered.includes(a)) : offered.filter(a => a === 'count_distinct');
    for (const a of aggs) out.push({ value: `field:${f.name}:${a}`, label: `${f.label || f.name} · ${aggLabel(a)}`, group: 'field' });
  }
  return out;
};

export interface ParsedMeasure { metric?: string; column?: string; aggregate?: Aggregate }

export const parseMeasure = (choice: MeasureChoice): ParsedMeasure => {
  if (choice === ROW_COUNT) return { aggregate: 'count' };
  if (choice.startsWith('metric:')) return { metric: choice.slice('metric:'.length) };
  const [, column, aggregate] = choice.split(':');
  return { column, aggregate: aggregate as Aggregate };
};

/** The measure still exists on the dataset (a dataset switch, a metric removed meanwhile). */
export const measureValid = (choice: MeasureChoice, fields: DatasetFields | null): boolean => {
  if (!fields) return false;
  const m = parseMeasure(choice);
  if (m.metric) return fields.metrics.some(x => x.name === m.metric);
  if (!m.column) return m.aggregate === 'count';
  const field = fields.fields.find(f => f.name === m.column);
  return !!field && aggregatesOf(field).includes(m.aggregate as Aggregate);
};

export const timeFields = (fields: DatasetFields | null): DatasetField[] =>
  (fields?.fields || []).filter(f => f.type === 'time' && !f.personal && f.usage.timeAxis);

export const categoryFields = (fields: DatasetFields | null): DatasetField[] =>
  (fields?.fields || []).filter(f => f.type !== 'time' && f.type !== 'number' && allowedUse(f, 'group'));

/** Answers that fit the dataset: kept where still valid, else the obvious choice (first metric, default time field ...). */
export const defaultAnswers = (fields: DatasetFields | null, previous?: Partial<Answers>): Answers => {
  const datasetId = String(fields?.datasetId ?? previous?.datasetId ?? '');
  const valid = (previous?.measures || []).filter(m => measureValid(m, fields));
  const measures = valid.length ? valid
    : fields?.metrics.length ? fields.metrics.slice(0, 3).map(m => `metric:${m.name}`) : [ROW_COUNT];
  const times = timeFields(fields);
  const time = previous?.time && times.some(f => f.name === previous.time) ? previous.time
    : (fields?.defaultTimeColumn && times.some(f => f.name === fields.defaultTimeColumn) ? fields.defaultTimeColumn : times[0]?.name);
  const categories = categoryFields(fields);
  const category = previous?.category && categories.some(f => f.name === previous.category) ? previous.category : categories[0]?.name;
  return { datasetId, measures, time, category, grain: previous?.grain || 'day', compare: previous?.compare || '1 week' };
};

/** The grain that fits a header range token ("24h" -> hour, "90d" -> week). */
export const grainForRange = (token: string | undefined): Grain => {
  const m = /^(\d+)([mhd])$/.exec(String(token || ''));
  if (!m) return token === 'today' || token === 'yesterday' ? 'hour' : 'day';
  const hours = Number(m[1]) * (m[2] === 'm' ? 1 / 60 : m[2] === 'h' ? 1 : 24);
  return hours <= 48 ? 'hour' : hours <= 62 * 24 ? 'day' : 'week';
};

/** The earlier period a key figure of a range is compared with ("24h" -> the day before). */
export const compareForRange = (token: string | undefined): string => {
  const m = /^(\d+)([mhd])$/.exec(String(token || ''));
  if (token === 'thisMonth' || token === 'prevMonth') return '1 month';
  if (!m) return token === 'today' || token === 'yesterday' ? '1 day' : '1 week';
  const days = Number(m[1]) * (m[2] === 'm' ? 1 / 1440 : m[2] === 'h' ? 1 / 24 : 1);
  return days <= 1 ? '1 day' : days <= 7 ? '1 week' : '1 month';
};
