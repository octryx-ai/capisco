import React from 'react';
import { BindingInput } from '../../../common/BindingInput';
import { IconField } from '../../IconField';
import { PropField } from '../../PropField';
import type { FieldItem, Props } from '../fieldSpec';
import type { TFunc } from '../../../../../utils/translateFunction';

/**
 * Field groups the evaluation and record-detail widgets share (roc, confusion,
 * key/value, JSON viewer, tree, timeline, code viewer, icon,
 * image). Each factory returns spec items with the keys, labels and defaults
 * those panels always used - one definition instead of a copy per panel.
 */

export type Set = (key: string, value: unknown) => void;

/** Label + score field (and the label value counted as positive) of a classifier evaluation. */
export const labelScoreFields = (t: TFunc, options: { scoreFirst?: boolean; positiveLabel?: string } = {}): FieldItem[] => {
  const label: FieldItem = {
    key: 'labelField',
    label: t('props.common.labelField', { defaultValue: 'Label field' }),
    placeholder: t('props.common.egIsPositive', { defaultValue: 'e.g. is_positive' })
  };
  const score: FieldItem = {
    key: 'scoreField',
    label: t('props.common.scoreField', { defaultValue: 'Score field' }),
    placeholder: t('props.common.egScoreField', { defaultValue: 'e.g. model_score' })
  };
  return [{ kind: 'row', items: options.scoreFirst ? [score, label] : [label, score] }];
};

export const positiveValueField = (t: TFunc, label?: string): FieldItem => ({
  key: 'positiveValue',
  label: label || t('props.common.positiveValue', { defaultValue: 'Positive value' }),
  placeholder: '1'
});

/** "Empty text" as a plain text field. */
export const emptyTextField = (t: TFunc, placeholder: string): FieldItem => ({
  key: 'emptyText',
  label: t('props.common.emptyText', { defaultValue: 'Empty text' }),
  placeholder
});

/** A text that may hold bindings ({{...}}, ${...}): the BindingInput with autocomplete, labelled like every field. */
export const bindingField = (
  set: Set,
  key: string,
  label: string,
  options: { placeholder?: string; hint?: React.ReactNode; multiline?: boolean; rows?: number; code?: boolean; when?: (props: Props) => boolean } = {}
): FieldItem => ({
  kind: 'custom',
  when: options.when,
  render: props => (
    <PropField label={label} hint={options.hint}>
      <BindingInput
        value={props[key] || ''}
        placeholder={options.placeholder}
        multiline={options.multiline}
        rows={options.rows}
        style={options.code ? { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 'var(--apb-text-label)' } : undefined}
        onChange={next => set(key, next)}
      />
    </PropField>
  )
});

/** An icon name (Lucide, react-icons, "fa-" classes or a ${placeholder}) with preview and picker; stored as typed. */
export const iconNameField = (set: Set, key: string, label: string, options: { placeholder?: string; hint?: React.ReactNode } = {}): FieldItem => ({
  kind: 'custom',
  render: props => <IconField label={label} value={props[key] || ''} placeholder={options.placeholder} hint={options.hint} onChange={next => set(key, next)} />
});

/** A field name that may also be a ${...} template (tree labels, timeline texts). */
export const fieldOrTemplate = (t: TFunc, key: string, label: string, placeholder: string, withHint = true): FieldItem => ({
  key,
  label,
  placeholder,
  hint: withHint
    ? t('props.common.templateOrFieldHint', {
        defaultValue: 'If the value contains ${...} it is resolved as a template, otherwise it is read as a field name.'
      })
    : undefined
});

/** Optional icon field per record (tree nodes, timeline events). */
export const iconFieldName = (t: TFunc): FieldItem => ({
  key: 'iconField',
  label: t('props.common.iconField', { defaultValue: 'Icon field (optional)' }),
  placeholder: t('props.common.egIcon', { defaultValue: 'e.g. icon' })
});

/** "a · b · c" from the parts that are set. */
export const joinSet = (...parts: Array<unknown>) =>
  parts
    .filter(part => part !== undefined && part !== null && String(part).trim() !== '')
    .map(String)
    .join(' · ');
