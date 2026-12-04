import React from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { BindingInput } from '../../components/common/BindingInput';
import { InputFieldSection, InputOutputSection, inputSettings, isOn, PropField, PropRow, ToggleField } from '../../components/props';

/** Multi-line text field: field (texts, size, length, flags), value & output. */
export const TextareaProperties: React.FC<ComponentPropertiesProps> = props => {
  const { t } = useTranslation();
  const { p, update } = inputSettings(props);

  return <>
    <InputFieldSection id="textarea.field" p={p} update={update} binding placeholder flags={['required', 'readOnly', 'disabled']}>
      <PropRow>
        <PropField label={t('props.textarea.rows', { defaultValue: 'Number of rows' })}>
          <input type="number" min={1} value={p.rows || ''} placeholder="4" onChange={event => update('rows', event.target.value)} />
        </PropField>
        <PropField label={t('props.textarea.maxLength', { defaultValue: 'Max. characters' })}>
          <input type="number" min={1} value={p.maxLength || ''} onChange={event => update('maxLength', event.target.value)} />
        </PropField>
      </PropRow>
      <ToggleField label={t('props.textarea.showCounter', { defaultValue: 'Show character counter' })} checked={isOn(p.showCounter)}
        onChange={checked => update('showCounter', checked)} />
    </InputFieldSection>
    <InputOutputSection id="textarea.value" componentId={props.component.id} p={p} update={update}
      defaultField={<PropField label={t('props.common.defaultValueWithPlaceholders', { defaultValue: 'Default value (placeholders like ${param.x} allowed)' })}>
        <BindingInput multiline value={p.defaultValue || ''} onChange={next => update('defaultValue', next)} />
      </PropField>} />
  </>;
};
