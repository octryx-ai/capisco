import React from 'react';
import { Palette, Type } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { IconField, PropField, PropSection, PropTitleSlot, SegmentedControl } from '../../components/props';

const LEVELS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;
type Align = 'left' | 'center' | 'right';

export const HeadingProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const set = (patch: Record<string, unknown>) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, ...patch } });
  const level = String(props.level || 'h2');
  const align: Align = props.align === 'center' || props.align === 'right' ? props.align : 'left';
  const alignLabel = {
    left: t('props.common.alignLeft', { defaultValue: 'Left' }),
    center: t('props.common.alignCenter', { defaultValue: 'Centre' }),
    right: t('props.common.alignRight', { defaultValue: 'Right' })
  };
  const valueSize = props.valueSize === 'sm' || props.valueSize === 'md' || props.valueSize === 'lg' || props.valueSize === 'custom' ? props.valueSize : '';
  const sizeLabel: Record<string, string> = {
    sm: t('props.common.optSmall', { defaultValue: 'Small' }),
    md: t('props.common.optMedium', { defaultValue: 'Medium' }),
    lg: t('props.common.optLarge', { defaultValue: 'Large' }),
    custom: t('props.contentViewTable.custom', { defaultValue: 'Custom' })
  };
  const sizeSummary = valueSize === 'custom' && Number(props.fontSizePx) > 0
    ? `${props.fontSizePx} px`
    : valueSize ? sizeLabel[valueSize] : '';

  return <>
    <PropSection id="heading.content" defaultOpen icon={<Type />} title={t('props.panel.content', { defaultValue: 'Content' })}
      summary={level.toUpperCase()}>
      <PropTitleSlot />
      <SegmentedControl label={t('props.heading.level', { defaultValue: 'Heading level' })} value={level}
        onChange={next => set({ level: next })}
        options={LEVELS.map(value => ({
          value,
          label: value.toUpperCase(),
          ariaLabel: t(`props.heading.${value}`, { defaultValue: `Heading ${value.slice(1)} (${value.toUpperCase()})` })
        }))} />
    </PropSection>

    <PropSection id="heading.appearance" defaultOpen icon={<Palette />} title={t('props.panel.appearance', { defaultValue: 'Appearance' })}
      summary={[alignLabel[align], sizeSummary, props.icon].filter(Boolean).join(' · ')}>
      <SegmentedControl label={t('props.common.alignment', { defaultValue: 'Alignment' })} value={align}
        onChange={next => set({ align: next })}
        options={(['left', 'center', 'right'] as const).map(value => ({ value, label: alignLabel[value] }))} />
      <SegmentedControl label={t('props.common.fontSize', { defaultValue: 'Font size' })} value={valueSize}
        onChange={next => set({ valueSize: next })}
        options={[{ value: '', label: t('props.common.auto', { defaultValue: 'Auto' }) },
          { value: 'sm', label: sizeLabel.sm },
          { value: 'md', label: sizeLabel.md },
          { value: 'lg', label: sizeLabel.lg },
          { value: 'custom', label: sizeLabel.custom }]} />
      {valueSize === 'custom' && (
        <PropField label={t('profiles.detail.fontSize', { defaultValue: 'Font size (px)' })} unit="px">
          <input type="number" min={10} max={72} placeholder="22" value={props.fontSizePx ?? ''}
            onChange={event => set({ fontSizePx: event.target.value })} />
        </PropField>
      )}
      <IconField label={t('props.common.icon', { defaultValue: 'Icon' })} value={String(props.icon || '')}
        placeholder="Boxes · BarChart3" onChange={icon => set({ icon })} />
      <PropField label={t('props.heading.iconPlacement', { defaultValue: 'Icon placement' })}>
        <select value={props.iconPlacement || ''} onChange={event => set({ iconPlacement: event.target.value || undefined })}>
          <option value="">{t('props.heading.iconInline', { defaultValue: 'Before the text' })}</option>
          <option value="tile">{t('props.heading.iconTile', { defaultValue: 'In a tile above (empty state)' })}</option>
        </select>
      </PropField>
    </PropSection>
  </>;
};
