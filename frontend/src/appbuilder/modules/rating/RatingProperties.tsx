import React from 'react';
import { Palette } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { ColorField, InputFieldSection, InputOutputSection, inputSettings, isOn, PropField, PropRow, PropSection, ToggleField } from '../../components/props';

/** Rating: field with number of stars, value & output, appearance. */
export const RatingProperties: React.FC<ComponentPropertiesProps> = props => {
  const { t } = useTranslation();
  const { p, update } = inputSettings(props);

  return (
    <>
      <InputFieldSection
        id="rating.field"
        p={p}
        update={update}
        requiredLabel={t('props.rating.required', { defaultValue: 'Required field (also prevents a reset to 0)' })}
      >
        <PropField label={t('props.rating.count', { defaultValue: 'Number of stars' })}>
          <input type="number" min={1} max={20} value={p.maxRating ?? ''} placeholder="5" onChange={event => update('maxRating', event.target.value)} />
        </PropField>
      </InputFieldSection>
      <InputOutputSection
        id="rating.value"
        componentId={props.component.id}
        p={p}
        update={update}
        defaultField={
          <PropField label={t('props.rating.defaultValue', { defaultValue: 'Default value (0 = no rating)' })}>
            <input type="text" value={p.defaultValue || ''} placeholder="0" onChange={event => update('defaultValue', event.target.value)} />
          </PropField>
        }
      />
      <PropSection
        id="rating.appearance"
        icon={<Palette />}
        title={t('props.panel.appearance', { defaultValue: 'Appearance' })}
        summary={[p.color, p.starSize ? `${p.starSize} px` : ''].filter(Boolean).join(' · ')}
      >
        <PropRow>
          <ColorField
            label={t('props.common.color', { defaultValue: 'Colour' })}
            value={p.color || ''}
            fallback="#a2670f"
            resettable
            onChange={next => update('color', next)}
          />
          <PropField label={t('props.rating.starSize', { defaultValue: 'Star size' })} unit="px">
            <input type="number" min={12} value={p.starSize ?? ''} placeholder="22" onChange={event => update('starSize', event.target.value)} />
          </PropField>
        </PropRow>
        <ToggleField
          label={t('props.rating.showValue', { defaultValue: 'Show the value as text' })}
          checked={isOn(p.showValue)}
          onChange={checked => update('showValue', checked)}
        />
      </PropSection>
    </>
  );
};
