import React from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { InputFieldSection, InputOutputSection, inputSettings, PropField, PropRow } from '../../components/props';

/** Date picker: field with mode and selectable range, value & output. */
export const DatePickerProperties: React.FC<ComponentPropertiesProps> = props => {
  const { t } = useTranslation();
  const { p, update } = inputSettings(props);
  const mode = p.mode || 'date';
  const boundType = mode === 'time' ? 'time' : mode === 'datetime' ? 'datetime-local' : mode === 'month' ? 'month' : 'date';

  return <>
    <InputFieldSection id="datepicker.field" p={p} update={update} flags={['required', 'readOnly', 'disabled']}>
      <PropField label={t('props.datepicker.mode', { defaultValue: 'Mode' })}>
        <select value={mode} onChange={event => update('mode', event.target.value)}>
          <option value="date">{t('props.datepicker.modeDate', { defaultValue: 'Date' })}</option>
          <option value="datetime">{t('props.datepicker.modeDateTime', { defaultValue: 'Date + time' })}</option>
          <option value="time">{t('props.datepicker.modeTime', { defaultValue: 'Time' })}</option>
          <option value="month">{t('props.datepicker.modeMonth', { defaultValue: 'Month' })}</option>
        </select>
      </PropField>
      <PropRow>
        <PropField label={t('props.datepicker.min', { defaultValue: 'Earliest selectable' })}>
          <input type={boundType} value={p.min || ''} onChange={event => update('min', event.target.value)} />
        </PropField>
        <PropField label={t('props.datepicker.max', { defaultValue: 'Latest selectable' })}>
          <input type={boundType} value={p.max || ''} onChange={event => update('max', event.target.value)} />
        </PropField>
      </PropRow>
    </InputFieldSection>
    <InputOutputSection id="datepicker.value" componentId={props.component.id} p={p} update={update}
      defaultField={<PropField label={t('props.datepicker.defaultValue', { defaultValue: 'Default value ("today", "now", a placeholder or a fixed value)' })}>
        <input type="text" value={p.defaultValue || ''} placeholder="today" onChange={event => update('defaultValue', event.target.value)} />
      </PropField>} />
  </>;
};
