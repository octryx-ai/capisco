import React from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { InputFieldSection, InputOutputSection, inputSettings } from '../../components/props';
import { BooleanValueFields } from '../../components/props/input/BooleanValueFields';

/** Checkbox: field, value & output (start value, value format, reset key, state name). */
export const CheckboxProperties: React.FC<ComponentPropertiesProps> = props => {
  const { t } = useTranslation();
  const { p, update } = inputSettings(props);
  return (
    <>
      <InputFieldSection
        id="checkbox.field"
        p={p}
        update={update}
        requiredLabel={t('props.checkbox.required', { defaultValue: 'Required field (must be ticked)' })}
      />
      <InputOutputSection
        id="checkbox.value"
        componentId={props.component.id}
        p={p}
        update={update}
        resetKey
        defaultField={<BooleanValueFields p={p} update={update} defaultLabel={t('props.checkbox.defaultChecked', { defaultValue: 'Default value: ticked' })} />}
      />
    </>
  );
};
