import type { Aggregate, DatasetField } from '../../chartquery/types';
import type { BuilderState, BuilderTypeId } from './state';
import { newKey } from './state';
import { aggregatesOf, allowedUse, filterOpsOf } from './spec';

/**
 * What a field can become, as pure state transitions - the field list's menu, drag and drop onto a slot and the
 * keyboard all go through here, so the personal-data rules hold the same way for each of them.
 */

export type FieldUse = 'x' | 'metric' | 'group' | 'filter';

const PREFERRED: Aggregate[] = ['sum', 'count_distinct', 'count', 'max'];

export const defaultAggregate = (field: DatasetField): Aggregate => {
  const offered = aggregatesOf(field);
  if (field.type === 'number') return offered.includes('sum') ? 'sum' : offered[0] || 'count';
  return PREFERRED.find(a => offered.includes(a)) || offered[0] || 'count';
};

/** The uses the field list offers for a field (personal: count and empty-test only). */
export const usesOf = (field: DatasetField): FieldUse[] =>
  (['x', 'metric', 'group', 'filter'] as FieldUse[]).filter(use => allowedUse(field, use));

export const applyFieldUse = (state: BuilderState, field: DatasetField, use: FieldUse, aggregate?: Aggregate): BuilderState => {
  if (!allowedUse(field, use)) return state;
  switch (use) {
    case 'x':
      return {
        ...state,
        x: { column: field.name, grain: field.type === 'time' ? state.x?.grain || 'day' : undefined },
        groupBy: state.groupBy.filter(g => g !== field.name)
      };
    case 'group':
      if (state.groupBy.includes(field.name) || state.x?.column === field.name || state.groupBy.length >= 3) return state;
      return { ...state, groupBy: [...state.groupBy, field.name] };
    case 'metric': {
      const agg = aggregate && aggregatesOf(field).includes(aggregate) ? aggregate : defaultAggregate(field);
      return { ...state, metrics: [...state.metrics, { key: newKey('m'), column: field.name, aggregate: agg }] };
    }
    case 'filter':
      if (field.type === 'time' && !field.personal) {
        return { ...state, time: { ...(state.time || {}), column: field.name, range: state.time?.range || 'last 30 days' } };
      }
      return {
        ...state,
        filters: [...state.filters, { key: newKey('f'), column: field.name, op: field.personal ? 'is not null' : filterOpsOf(field)[0] || '=' }]
      };
  }
  return state;
};

export const addDatasetMetric = (state: BuilderState, name: string): BuilderState =>
  ({ ...state, metrics: [...state.metrics, { key: newKey('m'), metric: name }] });

/** Count of rows: needs no field. */
export const addRowCount = (state: BuilderState): BuilderState =>
  ({ ...state, metrics: [...state.metrics, { key: newKey('m'), aggregate: 'count' }] });

export const removeMetric = (state: BuilderState, key: string): BuilderState => ({
  ...state,
  metrics: state.metrics.filter(m => m.key !== key),
  rightAxis: state.rightAxis.filter(k => k !== key),
  topN: state.topN?.metricKey === key ? { ...state.topN, metricKey: undefined } : state.topN,
  sort: state.sort?.by === key ? null : state.sort
});

export const moveMetric = (state: BuilderState, key: string, delta: -1 | 1): BuilderState => {
  const list = [...state.metrics];
  const i = list.findIndex(m => m.key === key);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= list.length) return state;
  [list[i], list[j]] = [list[j], list[i]];
  return { ...state, metrics: list };
};

/** Switching the chart type changes only the type: fields, filters and analysis stay for the way back. */
export const setType = (state: BuilderState, type: BuilderTypeId): BuilderState => ({ ...state, type });

/** A different dataset: its fields are other ones, so what was built on the old one goes. */
export const setDataset = (state: BuilderState, datasetId: string): BuilderState =>
  state.datasetId === datasetId ? state : {
    ...state, datasetId, x: null, metrics: [], groupBy: [], topN: null, filters: [], time: null, sort: null,
    analysis: {}, drill: { columns: [] }, rightAxis: []
  };

/** Drag and drop payload of the field list. */
export const DRAG_TYPE = 'application/x-capisco-chart-field';
export interface DragPayload { kind: 'field' | 'metric'; name: string }
