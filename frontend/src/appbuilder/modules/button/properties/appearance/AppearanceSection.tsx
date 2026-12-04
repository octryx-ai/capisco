import React, { useMemo } from 'react';
import { Palette } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ColorField, IconField, PropField, PropRow, PropSection, SegmentedControl, ToggleField } from '../../../../components/props';
import type { ButtonStyleConfig, ButtonVariant } from '../../types';
import { iconPositions, sizeOptions, variantOptions } from '../options';
import type { ButtonConfigApi } from '../useButtonConfig';
import { CustomColours } from './CustomColours';

type Align = '' | 'center' | 'right';

/** How the button looks: variant, size, icon, colours, width and alignment. */
export const AppearanceSection: React.FC<{ api: ButtonConfigApi }> = ({ api }) => {
  const { t } = useTranslation();
  const { raw, config, setRaw, setVariant, setStyle } = api;
  const variants = useMemo(() => variantOptions(t), [t]);
  const sizes = useMemo(() => sizeOptions(t), [t]);
  const positions = useMemo(() => iconPositions(t), [t]);
  const style = config.style || ({} as ButtonStyleConfig);
  const variant = style.variant || 'ghost';
  const align: Align = raw.align === 'center' || raw.align === 'right' ? raw.align : '';
  const alignLabel: Record<Align, string> = {
    '': t('props.common.alignLeft', { defaultValue: 'Left' }),
    center: t('props.common.alignCenter', { defaultValue: 'Centre' }),
    right: t('props.common.alignRight', { defaultValue: 'Right' })
  };
  const summary = [
    variants.find(option => option.value === variant)?.label,
    sizes.find(option => option.value === (style.size || 'md'))?.label,
    style.icon
  ].filter(Boolean).join(' · ');

  return (
    <PropSection id="button.appearance" icon={<Palette />} title={t('props.panel.appearance', { defaultValue: 'Appearance' })} summary={summary}>
      <PropField label={t('props.button.variant', { defaultValue: 'Variant' })}>
        <select value={variant} onChange={event => setVariant(event.target.value as ButtonVariant)}>
          {variants.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </PropField>
      {variant === 'custom' && <CustomColours style={style} setStyle={setStyle} />}
      <PropRow cols={2}>
        <PropField label={t('props.common.size', { defaultValue: 'Size' })}>
          <select value={style.size || 'md'} onChange={event => setStyle({ size: event.target.value as ButtonStyleConfig['size'] })}>
            {sizes.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </PropField>
        <PropField label={t('props.button.iconPosition', { defaultValue: 'Icon position' })}>
          <select value={style.iconPosition || 'left'} onChange={event => setStyle({ iconPosition: event.target.value as ButtonStyleConfig['iconPosition'] })}>
            {positions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </PropField>
      </PropRow>
      <IconField label={t('props.common.icon', { defaultValue: 'Icon' })} value={style.icon || ''} onChange={icon => setStyle({ icon })} />
      {variant !== 'custom' && (
        <ColorField label={t('props.common.iconColor', { defaultValue: 'Icon colour' })} value={style.textColor || ''} fallback="#ffffff"
          onChange={textColor => setStyle({ textColor })} />
      )}
      <SegmentedControl label={t('props.common.align', { defaultValue: 'Alignment' })} value={align}
        onChange={next => setRaw('align', next || undefined)}
        options={(['', 'center', 'right'] as const).map(value => ({ value, label: alignLabel[value] }))} />
      <ToggleField label={t('props.button.fullWidth', { defaultValue: 'The button takes the full width' })}
        checked={Boolean(style.fullWidth)} onChange={fullWidth => setStyle({ fullWidth })} />
      <ToggleField label={t('props.button.flat', { defaultValue: 'Flat (no shadow)' })}
        checked={(raw.style as any)?.flat === true}
        onChange={flat => setRaw('style', { ...(raw.style || {}), flat })} />
    </PropSection>
  );
};
