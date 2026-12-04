import React from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { InputFieldSection, InputOutputSection, inputSettings, PropField, PropRow } from '../../components/props';
import { BooleanValueFields } from '../../components/props/input/BooleanValueFields';

/** Switch: field with its on/off texts, value & output. */
export const SwitchProperties: React.FC<ComponentPropertiesProps> = props => {
  const { t } = useTranslation();
  const { p, update } = inputSettings(props);
  return (
    <>
      <InputFieldSection id="switch.field" p={p} update={update} requiredLabel={t('props.switch.required', { defaultValue: 'Required field (must be on)' })}>
        <PropRow>
          <PropField label={t('props.switch.textOn', { defaultValue: 'Text when on' })}>
            <input
              type="text"
              value={p.onLabel || ''}
              placeholder={t('props.switch.onPlaceholder', { defaultValue: 'On' })}
              onChange={event => update('onLabel', event.target.value)}
            />
          </PropField>
          <PropField label={t('props.switch.textOff', { defaultValue: 'Text when off' })}>
            <input
              type="text"
              value={p.offLabel || ''}
              placeholder={t('props.switch.offPlaceholder', { defaultValue: 'Off' })}
              onChange={event => update('offLabel', event.target.value)}
            />
          </PropField>
        </PropRow>
      </InputFieldSection>
      <InputOutputSection
        id="switch.value"
        componentId={props.component.id}
        p={p}
        update={update}
        defaultField={<BooleanValueFields p={p} update={update} defaultLabel={t('props.switch.defaultOn', { defaultValue: 'Default value: on' })} />}
      />
    </>
  );
};
