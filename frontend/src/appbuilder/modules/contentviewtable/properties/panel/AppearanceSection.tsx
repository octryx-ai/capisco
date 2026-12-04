import React from 'react';
import { Palette } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ColorField, PropField, PropGroup, PropRow, PropSection, ToggleField } from '../../../../components/props';
import type { TableStyle } from '../../types';
import { appearanceSummary } from '../contentViewTableSummaries';
import { FONT_SIZES } from '../valueTypes';
import type { StyleSectionProps } from './types';

type ColourKey = 'headerBackgroundColor' | 'headerTextColor' | 'rowBackgroundColor' | 'rowAlternateBackgroundColor' | 'borderColor';
const COLOURS: Array<{ key: ColourKey; label: string; fallback: string }> = [
  { key: 'headerBackgroundColor', label: 'headerBackground', fallback: 'Header Background' },
  { key: 'headerTextColor', label: 'headerTextColor', fallback: 'Header Text Color' },
  { key: 'rowBackgroundColor', label: 'rowBackground', fallback: 'Row Background' },
  { key: 'rowAlternateBackgroundColor', label: 'alternateRowBackground', fallback: 'Alternate Row Background' },
  { key: 'borderColor', label: 'borderColor', fallback: 'Border Color' }
];
type FontKey = 'fontSize' | 'labelFontSize' | 'valueFontSize';
const FONTS: Array<{ key: FontKey; label: string; fallback: string }> = [
  { key: 'fontSize', label: 'globalFontSize', fallback: 'Global Font Size' },
  { key: 'labelFontSize', label: 'labelFontSize', fallback: 'Label Font Size' },
  { key: 'valueFontSize', label: 'valueFontSize', fallback: 'Value Font Size' }
];

/**
 * How the table looks: the shared detail-table style, colours, size and type.
 * Writes the same style keys as before; the min row height is stored as "<n>px".
 */
export const AppearanceSection: React.FC<
  StyleSectionProps & {
    styleProfile: unknown;
    onStyleProfile: (value: string) => void;
  }
> = ({ style, onUpdateStyle, styleProfile, onStyleProfile }) => {
  const { t } = useTranslation();
  const set = <K extends keyof TableStyle>(key: K, value: TableStyle[K]) => onUpdateStyle({ ...style, [key]: value });
  const fontField = (font: (typeof FONTS)[number]) => (
    <PropField key={font.key} label={t(`props.contentViewTable.${font.label}`, { defaultValue: font.fallback })}>
      <select value={style[font.key]} onChange={event => set(font.key, event.target.value)}>
        {FONT_SIZES.map(size => (
          <option key={size.value} value={size.value}>
            {t(`props.contentViewTable.${size.key}`, { defaultValue: size.fallback })}
          </option>
        ))}
      </select>
    </PropField>
  );
  return (
    <PropSection
      id="cvt.appearance"
      icon={<Palette />}
      title={t('props.panel.appearance', { defaultValue: 'Appearance' })}
      summary={appearanceSummary(styleProfile, style, t as any)}
    >
      <ToggleField
        label={t('profiles.detailBinding', { defaultValue: 'Use shared detail-table style (local style overrides remain)' })}
        checked={styleProfile === 'theme'}
        onChange={checked => onStyleProfile(checked ? 'theme' : '')}
      />
      <PropGroup title={t('props.contentViewTable.groupColours', { defaultValue: 'Colours' })}>
        <PropRow>
          {COLOURS.map(colour => (
            <ColorField
              key={colour.key}
              label={t(`props.contentViewTable.${colour.label}`, { defaultValue: colour.fallback })}
              value={style[colour.key] || ''}
              onChange={value => set(colour.key, value)}
            />
          ))}
        </PropRow>
      </PropGroup>
      <PropGroup title={t('props.contentViewTable.groupSize', { defaultValue: 'Size & spacing' })}>
        <PropRow>
          <PropField label={t('props.contentViewTable.width', { defaultValue: 'Width' })}>
            <input type="text" value={style.width} onChange={event => set('width', event.target.value)} />
          </PropField>
          <PropField label={t('props.contentViewTable.maxHeight', { defaultValue: 'Max Height' })}>
            <input type="text" value={style.maxHeight} onChange={event => set('maxHeight', event.target.value)} />
          </PropField>
          <PropField label={t('props.contentViewTable.minRowHeight', { defaultValue: 'Minimum row height' })} unit="px">
            <input
              type="number"
              min={0}
              value={style.minRowHeight ? parseInt(style.minRowHeight, 10) || '' : ''}
              onChange={event => set('minRowHeight', event.target.value ? `${event.target.value}px` : undefined)}
            />
          </PropField>
          <PropField label={t('props.contentViewTable.cellPadding', { defaultValue: 'Cell padding' })}>
            <input
              type="text"
              className="apb-prop-mono"
              value={style.cellPadding || ''}
              placeholder={t('props.contentViewTable.eGPxPxDefaultPx', { defaultValue: 'e.g. "3px 8px" (default "12px 16px")' })}
              onChange={event => set('cellPadding', event.target.value || undefined)}
            />
          </PropField>
        </PropRow>
      </PropGroup>
      <PropGroup title={t('props.contentViewTable.groupFonts', { defaultValue: 'Font sizes' })}>
        {fontField(FONTS[0])}
        <PropRow>{FONTS.slice(1).map(fontField)}</PropRow>
      </PropGroup>
    </PropSection>
  );
};
