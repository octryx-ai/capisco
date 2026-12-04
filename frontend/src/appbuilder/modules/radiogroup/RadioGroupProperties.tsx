import React from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { InputFieldSection, InputOptionsSection, InputOutputSection, inputSettings, PropField, SegmentedControl } from '../../components/props';

/** Radio group: field and alignment, options, value & output. */
export const RadioGroupProperties: React.FC<ComponentPropertiesProps> = props => {
  const { t } = useTranslation();
  const { p, update } = inputSettings(props);

  return <>
    <InputFieldSection id="radiogroup.field" p={p} update={update}>
      <SegmentedControl label={t('props.common.alignment', { defaultValue: 'Alignment' })} value={p.orientation === 'horizontal' ? 'horizontal' : 'vertical'}
        onChange={value => update('orientation', value)}
        options={[
          { value: 'vertical', label: t('props.common.vertical', { defaultValue: 'Vertical' }) },
          { value: 'horizontal', label: t('props.common.horizontal', { defaultValue: 'Horizontal' }) }
        ]} />
    </InputFieldSection>
    <InputOptionsSection id="radiogroup.options" p={p} update={update} />
    <InputOutputSection id="radiogroup.value" componentId={props.component.id} p={p} update={update}
      defaultField={<PropField label={t('props.common.defaultValueWithPlaceholders', { defaultValue: 'Default value (placeholders like ${param.x} allowed)' })}>
        <input type="text" value={p.defaultValue || ''} onChange={event => update('defaultValue', event.target.value)} />
      </PropField>} />
  </>;
};
