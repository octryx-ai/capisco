import React from 'react';
import { Palette, Type } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { TEXT_VARIANTS } from './TextComponent';
import { IconField, PropField, PropSection, PropTitleSlot, SegmentedControl, ToggleField } from '../../components/props';

type Align = '' | 'center' | 'right';
const FLAGS = ['multiline', 'nowrap', 'hideWhenEmpty'] as const;

export const TextProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const update = (key: string, value: unknown) =>
    onUpdateComponent(component.id, containerId, { properties: { ...p, [key]: value } });
  const names: Record<string, string> = {
    default: t('props.text.variantDefault', { defaultValue: 'Standard' }),
    title: t('props.text.variantTitle', { defaultValue: 'Title' }),
    body: t('props.text.variantBody', { defaultValue: 'Body' }),
    strong: t('props.text.variantStrong', { defaultValue: 'Emphasised' }),
    small: t('props.text.variantSmall', { defaultValue: 'Small' }),
    label: t('props.text.variantLabel', { defaultValue: 'Label' }),
    'label-sm': t('props.text.variantLabelSmall', { defaultValue: 'Label (small)' }),
    muted: t('props.text.variantMuted', { defaultValue: 'Muted' }),
    note: t('props.text.variantNote', { defaultValue: 'Note (centred block)' }),
    caption: t('props.text.variantCaption', { defaultValue: 'Caption' }),
    eyebrow: t('props.text.variantEyebrow', { defaultValue: 'Eyebrow' }),
    metric: t('props.text.variantMetric', { defaultValue: 'Key figure' }),
    'metric-sm': t('props.text.variantMetricSmall', { defaultValue: 'Key figure (small)' })
  };
  const flagLabel = {
    multiline: t('props.text.multiline', { defaultValue: 'Keep line breaks' }),
    nowrap: t('props.text.nowrap', { defaultValue: 'Single line (no wrapping)' }),
    hideWhenEmpty: t('props.text.hideWhenEmpty', { defaultValue: 'Hide when empty' })
  };
  const alignLabel: Record<Align, string> = {
    '': t('props.common.alignLeft', { defaultValue: 'Left' }),
    center: t('props.common.alignCenter', { defaultValue: 'Centre' }),
    right: t('props.common.alignRight', { defaultValue: 'Right' })
  };
  const variant = String(p.variant || 'default');
  const align: Align = p.align === 'center' || p.align === 'right' ? p.align : '';
  const on = (key: typeof FLAGS[number]) => p[key] === true || p[key] === 'true';
  const valueSize = p.valueSize === 'sm' || p.valueSize === 'md' || p.valueSize === 'lg' || p.valueSize === 'custom' ? p.valueSize : '';
  const sizeLabel: Record<string, string> = {
    sm: t('props.common.optSmall', { defaultValue: 'Small' }),
    md: t('props.common.optMedium', { defaultValue: 'Medium' }),
    lg: t('props.common.optLarge', { defaultValue: 'Large' }),
    custom: t('props.contentViewTable.custom', { defaultValue: 'Custom' })
  };
  const sizeSummary = valueSize === 'custom' && Number(p.fontSizePx) > 0
    ? `${p.fontSizePx} px`
    : valueSize ? sizeLabel[valueSize] : '';

  return <>
    <PropSection id="text.content" defaultOpen icon={<Type />} title={t('props.panel.content', { defaultValue: 'Content' })}
      summary={[names[variant] || variant, ...FLAGS.filter(on).map(key => flagLabel[key])].join(' · ')}>
      <PropTitleSlot />
      <PropField label={t('props.text.variant', { defaultValue: 'Variant' })}>
        <select value={variant} onChange={event => update('variant', event.target.value)}>
          {Object.keys(TEXT_VARIANTS).map(key => <option key={key} value={key}>{names[key] || key}</option>)}
        </select>
      </PropField>
      {FLAGS.map(key => (
        <ToggleField key={key} label={flagLabel[key]} checked={on(key)} onChange={checked => update(key, checked)} />
      ))}
    </PropSection>

    <PropSection id="text.appearance" icon={<Palette />} title={t('props.panel.appearance', { defaultValue: 'Appearance' })}
      summary={[alignLabel[align], sizeSummary, p.icon, p.minHeight ? `${p.minHeight} px` : ''].filter(Boolean).join(' · ')}>
      <SegmentedControl label={t('props.common.align', { defaultValue: 'Alignment' })} value={align}
        onChange={next => update('align', next)}
        options={(['', 'center', 'right'] as const).map(value => ({ value, label: alignLabel[value] }))} />
      <SegmentedControl label={t('props.common.fontSize', { defaultValue: 'Font size' })} value={valueSize}
        onChange={next => update('valueSize', next)}
        options={[{ value: '', label: t('props.common.auto', { defaultValue: 'Auto' }) },
          { value: 'sm', label: sizeLabel.sm },
          { value: 'md', label: sizeLabel.md },
          { value: 'lg', label: sizeLabel.lg },
          { value: 'custom', label: sizeLabel.custom }]} />
      {valueSize === 'custom' && (
        <PropField label={t('profiles.detail.fontSize', { defaultValue: 'Font size (px)' })} unit="px">
          <input type="number" min={10} max={72} placeholder="14" value={p.fontSizePx ?? ''}
            onChange={event => update('fontSizePx', event.target.value)} />
        </PropField>
      )}
      <IconField label={t('props.common.icon', { defaultValue: 'Icon' })} value={String(p.icon || '')} placeholder="Info"
        onChange={icon => update('icon', icon)} />
      <PropField label={t('props.text.minHeightLabel', { defaultValue: 'Minimum height' })} unit="px"
        hint={t('props.text.minHeightHint', { defaultValue: 'Aligns rows of tiles.' })}>
        <input type="number" min={0} max={400} value={p.minHeight ?? ''}
          onChange={event => update('minHeight', event.target.value === '' ? undefined : Number(event.target.value))} />
      </PropField>
    </PropSection>
  </>;
};
