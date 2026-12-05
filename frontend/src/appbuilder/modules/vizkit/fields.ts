import type { FieldItem, FieldOption } from '../../components/props';
import type { TFunc } from '../../../utils/translateFunction';


/** Panel fields the family shares, labelled once. */
export const aggOptions = (t: TFunc): FieldOption[] => [
  { value: 'sum', label: t('props.visualization.aggSum', { defaultValue: 'Sum' }) },
  { value: 'avg', label: t('props.visualization.aggAvg', { defaultValue: 'Mean' }) },
  { value: 'count', label: t('props.visualization.aggCount', { defaultValue: 'Count of rows' }) },
  { value: 'min', label: t('props.visualization.aggMin', { defaultValue: 'Minimum' }) },
  { value: 'max', label: t('props.visualization.aggMax', { defaultValue: 'Maximum' }) }
];

export const aggField = (t: TFunc): FieldItem => ({
  kind: 'select',
  key: 'agg',
  label: t('props.visualization.agg', { defaultValue: 'Several rows per mark' }),
  options: aggOptions(t),
  fallback: 'sum'
});

export const formatField = (t: TFunc, key = 'valueFormat'): FieldItem => ({
  key,
  label: t('props.visualization.valueFormat', { defaultValue: 'Number format' }),
  placeholder: 'integer',
  hint: t('props.visualization.valueFormatHint', {
    defaultValue: 'integer, decimal:2, percent (share 0–1), compact, currency:EUR, duration:ms. Empty = the format of the chart query column, else plain.'
  })
});

export const chartQueryNote = (t: TFunc): FieldItem => ({
  kind: 'note',
  tone: 'muted',
  text: t('props.visualization.chartQueryNote', {
    defaultValue: 'With a chart query (Build chart) empty fields take the answer columns: x, then the splits, then the metrics.'
  })
});

/** Drawing height while the tile grows with its content (see usePlotMinHeight). */
export const chartHeightField = (t: TFunc): FieldItem => ({
  key: 'chartHeight',
  kind: 'number',
  label: t('props.visualization.chartHeight', { defaultValue: 'Drawing height' }),
  unit: 'px',
  min: 80,
  placeholder: '280',
  hint: t('props.visualization.chartHeightHint', {
    defaultValue: 'Used when the tile has no fixed height; a tile with a fixed height is filled.'
  })
});
