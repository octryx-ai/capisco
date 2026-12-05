import React from 'react';
import { BindingInput } from '../../../common/BindingInput';
import { PropField } from '../../PropField';
import type { FieldItem, Option, Props } from '../fieldSpec';
import type { TFunc } from '../../../../../utils/translateFunction';

/**
 * Field groups shared by the chart-like widgets (chart, big number, gauge, funnel, heatmap, ...), defined once so a
 * setting reads, writes and is labelled the same everywhere. Keys and stored formats are those the widgets always used.
 */


export type NumberFormat = 'number' | 'compact' | 'integer' | 'decimal' | 'percent';

/** Number format choices, labelled once. */
export const numberFormatOptions = (t: TFunc, formats: NumberFormat[]): Option[] => {
  const label: Record<NumberFormat, string> = {
    number: t('props.common.formatNumber', { defaultValue: 'Number' }),
    compact: t('props.common.formatCompact', { defaultValue: 'Compact (12.9K)' }),
    integer: t('props.common.formatInteger', { defaultValue: 'Integer' }),
    decimal: t('props.common.formatDecimal', { defaultValue: 'Decimal' }),
    percent: t('props.common.formatPercent', { defaultValue: 'Percent (share 0-1)' })
  };
  return formats.map(value => ({ value, label: label[value] }));
};

/** "Format" + "Decimal places" side by side (properties.format, properties.decimals - both strings). */
export const numberFormatRow = (t: TFunc, formats: NumberFormat[], fallback: string, decimalsPlaceholder = '1'): FieldItem => ({
  kind: 'row', items: [
    { kind: 'select', key: 'format', label: t('props.common.format', { defaultValue: 'Format' }), options: numberFormatOptions(t, formats), fallback },
    { key: 'decimals', label: t('props.common.decimals', { defaultValue: 'Decimal places' }), placeholder: decimalsPlaceholder }
  ]
});

export type Aggregation = 'first' | 'sum' | 'avg' | 'count' | 'countTrue' | 'countFalse' | 'min' | 'max';

/** Aggregation choices, labelled once. */
export const aggregationOptions = (t: TFunc, aggs: Aggregation[]): Option[] => {
  const label: Record<Aggregation, string> = {
    first: t('props.common.aggFirstRow', { defaultValue: 'First row' }),
    sum: t('props.common.aggSum', { defaultValue: 'Sum' }),
    avg: t('props.common.aggAvg', { defaultValue: 'Mean' }),
    count: t('props.common.aggCount', { defaultValue: 'Count' }),
    countTrue: t('props.common.aggCountTrue', { defaultValue: 'Count yes' }),
    countFalse: t('props.common.aggCountFalse', { defaultValue: 'Count no' }),
    min: t('props.common.aggMin', { defaultValue: 'Minimum' }),
    max: t('props.common.aggMax', { defaultValue: 'Maximum' })
  };
  return aggs.map(value => ({ value, label: label[value] }));
};

/** Title (properties.label) and subtitle (properties.description) printed inside the widget. */
export const titleSubtitleItems = (t: TFunc, placeholders: { title: string; subtitle: string }): FieldItem[] => [
  { key: 'label', label: t('props.common.title', { defaultValue: 'Title' }), placeholder: placeholders.title },
  { key: 'description', label: t('props.common.subtitleOptional', { defaultValue: 'Subtitle (optional)' }), placeholder: placeholders.subtitle }
];

/** An optional group/series field ("e.g. channel") with the widget's capping hint. */
export const groupFieldItem = (t: TFunc, key: string, hint: string): FieldItem => ({
  key, label: t('props.common.groupFieldOptional', { defaultValue: 'Group field (optional)' }),
  placeholder: t('props.common.egChannel', { defaultValue: 'e.g. channel' }), hint
});

/** A text that may hold {{ }} bindings - the BindingInput, labelled like every other field. */
export const bindingItem = (field: { key: string; label: string; placeholder?: string }, set: (key: string, value: string) => void): FieldItem => ({
  kind: 'custom',
  render: (props: Props) => (
    <PropField label={field.label}>
      <BindingInput value={props[field.key] || ''} placeholder={field.placeholder} onChange={next => set(field.key, next)} />
    </PropField>
  )
});

/** "a → b · c" style summaries from field names that are set. */
export const arrowSummary = (from?: unknown, to?: unknown, extra?: unknown): string =>
  [[from, to].filter(Boolean).join(' → '), extra].filter(Boolean).join(' · ');
