import React from 'react';
import { useTranslation } from 'react-i18next';
import { PropField } from '../PropField';
import { PropRow } from '../PropRow';
import { ToggleField } from '../ToggleField';
import { InputUpdate, isOn } from './inputSettings';

/**
 * What an on/off widget (checkbox, switch) writes: true/false, 1/0 or two own
 * values, and whether it starts on. Writes valueFormat / trueValue /
 * falseValue / defaultValue as before.
 */
export const BooleanValueFields: React.FC<{ p: Record<string, any>; update: InputUpdate; defaultLabel: string }> = ({ p, update, defaultLabel }) => {
  const { t } = useTranslation();
  return <>
    <ToggleField label={defaultLabel} checked={isOn(p.defaultValue)} onChange={checked => update('defaultValue', checked)} />
    <PropField label={t('props.common.valueFormat', { defaultValue: 'Value format' })}>
      <select value={p.valueFormat || 'boolean'} onChange={event => update('valueFormat', event.target.value)}>
        <option value="boolean">true / false</option>
        <option value="number">1 / 0</option>
        <option value="text">{t('props.common.customValues', { defaultValue: 'Custom values' })}</option>
      </select>
    </PropField>
    {p.valueFormat === 'text' && (
      <PropRow>
        <PropField label={t('props.common.valueOn', { defaultValue: 'Value when on' })}>
          <input type="text" value={p.trueValue || ''} placeholder="Y" onChange={event => update('trueValue', event.target.value)} />
        </PropField>
        <PropField label={t('props.common.valueOff', { defaultValue: 'Value when off' })}>
          <input type="text" value={p.falseValue || ''} placeholder="N" onChange={event => update('falseValue', event.target.value)} />
        </PropField>
      </PropRow>
    )}
  </>;
};
