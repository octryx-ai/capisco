import React from 'react';
import { useTranslation } from 'react-i18next';
import { PropField, PropRow, ToggleField } from '../../../../../components/props';
import type { StringListFormatting } from '../../../types';

type Bullet = 'dot' | 'square' | 'dash' | 'numbered' | 'alphabetic' | 'none';

/** Which bullet a stored setting means (unknown symbols read as "dot", as before). */
export const bulletOf = (config?: StringListFormatting): Bullet => {
  if (config?.showBullet === false || !config?.bulletSymbol) return 'none';
  const symbol = config.bulletSymbol.trim();
  if (symbol === '•') return 'dot';
  if (symbol === '▪') return 'square';
  if (symbol === '–' || symbol === '-') return 'dash';
  if (symbol.includes('{index}')) return 'numbered';
  if (symbol.includes('{letter}')) return 'alphabetic';
  return 'dot';
};

/** What a bullet choice writes. */
export const BULLET_WRITES: Record<Bullet, StringListFormatting> = {
  none: { showBullet: false, bulletSymbol: '' },
  dot: { showBullet: true, bulletSymbol: '•' },
  square: { showBullet: true, bulletSymbol: '▪' },
  dash: { showBullet: true, bulletSymbol: '–' },
  numbered: { showBullet: true, bulletSymbol: '{index}. ' },
  alphabetic: { showBullet: true, bulletSymbol: '{letter}. ' }
};

/** A value that holds several entries in one string: how it is split and listed. */
export const StringListFields: React.FC<{
  config?: StringListFormatting;
  onChange: (updates: Partial<StringListFormatting>) => void;
}> = ({ config, onChange }) => {
  const { t } = useTranslation();
  return <>
    <PropRow>
      <PropField label={t('props.contentViewTable.separator', { defaultValue: 'Separator' })}>
        <input type="text" className="apb-prop-mono" value={config?.separator ?? '|'} placeholder="e.g. |"
          onChange={event => onChange({ separator: event.target.value })} />
      </PropField>
      <PropField label={t('props.contentViewTable.bulletStyle', { defaultValue: 'Bullet Style' })}>
        <select value={bulletOf(config)} onChange={event => onChange(BULLET_WRITES[event.target.value as Bullet] || BULLET_WRITES.square)}>
          <option value="dot">{t('props.contentViewTable.bulletDot', { defaultValue: '• Dot' })}</option>
          <option value="square">{t('props.contentViewTable.bulletSquare', { defaultValue: '▪ Square' })}</option>
          <option value="dash">{t('props.contentViewTable.bulletDash', { defaultValue: '– Dash' })}</option>
          <option value="numbered">{t('props.contentViewTable.bulletNumbered', { defaultValue: '1. Numbered' })}</option>
          <option value="alphabetic">{t('props.contentViewTable.bulletAlphabetical', { defaultValue: 'a. Alphabetical' })}</option>
          <option value="none">{t('props.contentview.noEnumeration', { defaultValue: 'No enumeration' })}</option>
        </select>
      </PropField>
    </PropRow>
    <ToggleField label={t('props.contentViewTable.trimSpaces', { defaultValue: 'Remove spaces' })}
      checked={config?.trimWhitespace !== false} onChange={checked => onChange({ trimWhitespace: checked })} />
  </>;
};
