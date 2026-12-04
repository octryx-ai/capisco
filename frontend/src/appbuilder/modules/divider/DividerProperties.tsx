import React from 'react';
import { Palette, Type } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { ColorField, displayText, PropField, PropRow, PropSection, PropTitleSlot, SegmentedControl, translationHint } from '../../components/props';

/** Divider: optional text in the line, line look. */
export const DividerProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const updateProperty = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const align = props.align === 'left' || props.align === 'right' ? props.align : 'center';
  const lineStyle = props.lineStyle === 'dashed' || props.lineStyle === 'dotted' ? props.lineStyle : 'solid';
  const lineLabel: Record<string, string> = {
    solid: t('props.divider.lineSolid', { defaultValue: 'Solid' }),
    dashed: t('props.divider.lineDashed', { defaultValue: 'Dashed' }),
    dotted: t('props.divider.lineDotted', { defaultValue: 'Dotted' })
  };

  return (
    <>
      <PropSection
        id="divider.text"
        defaultOpen
        icon={<Type />}
        title={t('props.divider.sectionText', { defaultValue: 'Text' })}
        summary={displayText(props.text, t as any) || t('props.panel.none', { defaultValue: 'None' })}
      >
        <PropField
          label={t('props.divider.text', { defaultValue: 'Text (optional, "t:key" for i18n)' })}
          hint={translationHint(props.text, t as any) || undefined}
        >
          <input type="text" value={props.text || ''} onChange={event => updateProperty('text', event.target.value)} />
        </PropField>
        <SegmentedControl
          label={t('props.divider.textAlign', { defaultValue: 'Alignment of the text' })}
          value={align}
          onChange={value => updateProperty('align', value)}
          options={[
            { value: 'left', label: t('props.common.alignLeft', { defaultValue: 'Left' }) },
            { value: 'center', label: t('props.common.alignCenter', { defaultValue: 'Centre' }) },
            { value: 'right', label: t('props.common.alignRight', { defaultValue: 'Right' }) }
          ]}
        />
        <ColorField
          label={t('props.common.textColor', { defaultValue: 'Text colour' })}
          value={props.textColor || ''}
          fallback="#656c7a"
          onChange={next => updateProperty('textColor', next)}
        />
        <PropTitleSlot />
      </PropSection>
      <PropSection
        id="divider.line"
        icon={<Palette />}
        title={t('props.divider.sectionLine', { defaultValue: 'Line' })}
        summary={[lineLabel[lineStyle], props.thickness ? `${props.thickness} px` : '', props.color].filter(Boolean).join(' · ')}
      >
        <SegmentedControl
          label={t('props.divider.lineStyle', { defaultValue: 'Line style' })}
          value={lineStyle}
          onChange={value => updateProperty('lineStyle', value)}
          options={[
            { value: 'solid', label: lineLabel.solid },
            { value: 'dashed', label: lineLabel.dashed },
            { value: 'dotted', label: lineLabel.dotted }
          ]}
        />
        <PropRow>
          <PropField label={t('props.divider.thicknessLabel', { defaultValue: 'Thickness' })} unit="px">
            <input type="number" value={props.thickness ?? ''} placeholder="1" onChange={event => updateProperty('thickness', event.target.value)} />
          </PropField>
          <PropField label={t('props.divider.spacingLabel', { defaultValue: 'Spacing above/below' })} unit="px">
            <input type="number" value={props.marginY ?? ''} placeholder="12" onChange={event => updateProperty('marginY', event.target.value)} />
          </PropField>
        </PropRow>
        <ColorField
          label={t('props.divider.lineColor', { defaultValue: 'Line colour' })}
          value={props.color || ''}
          fallback="#e8e9ec"
          onChange={next => updateProperty('color', next)}
        />
      </PropSection>
    </>
  );
};
