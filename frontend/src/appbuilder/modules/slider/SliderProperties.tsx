import React from 'react';
import { Palette } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { InputFieldSection, InputOutputSection, inputSettings, PropField, PropRow, PropSection, ToggleField } from '../../components/props';

/** Slider: field and range, value & output, appearance (unit, value, bounds). */
export const SliderProperties: React.FC<ComponentPropertiesProps> = props => {
  const { t } = useTranslation();
  const { p, update } = inputSettings(props);
  const showValue = p.showValue !== false && p.showValue !== 'false';
  const showTicks = p.showTicks === true || p.showTicks === 'true';
  const number = (key: string, label: string, placeholder: string) => (
    <PropField label={label}>
      <input type="number" value={p[key] ?? ''} placeholder={placeholder} onChange={event => update(key, event.target.value)} />
    </PropField>
  );

  return (
    <>
      <InputFieldSection id="slider.field" p={p} update={update}>
        <PropRow cols={3}>
          {number('min', t('props.slider.min', { defaultValue: 'Min' }), '0')}
          {number('max', t('props.slider.max', { defaultValue: 'Max' }), '100')}
          {number('step', t('props.slider.step', { defaultValue: 'Step' }), '1')}
        </PropRow>
      </InputFieldSection>
      <InputOutputSection
        id="slider.value"
        componentId={props.component.id}
        p={p}
        update={update}
        defaultField={
          <PropField label={t('props.common.defaultValue', { defaultValue: 'Default value' })}>
            <input type="text" value={p.defaultValue || ''} onChange={event => update('defaultValue', event.target.value)} />
          </PropField>
        }
      />
      <PropSection
        id="slider.appearance"
        icon={<Palette />}
        title={t('props.panel.appearance', { defaultValue: 'Appearance' })}
        summary={[p.unit, showValue ? t('props.slider.summaryValue', { defaultValue: 'value shown' }) : ''].filter(Boolean).join(' · ')}
      >
        <PropField label={t('props.slider.unit', { defaultValue: 'Unit (after the value)' })}>
          <input type="text" value={p.unit || ''} placeholder="%" onChange={event => update('unit', event.target.value)} />
        </PropField>
        <ToggleField
          label={t('props.slider.showValue', { defaultValue: 'Show the current value' })}
          checked={showValue}
          onChange={checked => update('showValue', checked)}
        />
        <ToggleField
          label={t('props.slider.showBounds', { defaultValue: 'Show the min/max bounds' })}
          checked={showTicks}
          onChange={checked => update('showTicks', checked)}
        />
      </PropSection>
    </>
  );
};
