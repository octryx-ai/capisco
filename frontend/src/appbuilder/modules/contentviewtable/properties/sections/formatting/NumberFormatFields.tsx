import React from 'react';
import { useTranslation } from 'react-i18next';
import { PropField, PropRow, ToggleField } from '../../../../../components/props';
import type { FormattingBlockProps } from './types';

/** Decimals, thousands separator, prefix and suffix of a number. */
export const NumberFormatFields: React.FC<FormattingBlockProps> = ({ formatting, onUpdate }) => {
  const { t } = useTranslation();
  const number = formatting.number;
  const set = (updates: Record<string, unknown>) => onUpdate({ number: { ...number, ...updates } });
  return <>
    <PropRow cols={3}>
      <PropField label={t('decimalPlaces', { defaultValue: 'Decimal places' })}>
        <input type="number" min="0" max="10" value={number?.decimals !== undefined ? number.decimals : 2}
          onChange={event => set({ decimals: parseInt(event.target.value) })} />
      </PropField>
      <PropField label={t('prefix', { defaultValue: 'Prefix' })}>
        <input type="text" value={number?.prefix || ''} placeholder={t('props.contentViewTable.currencySymbolExamples', { defaultValue: 'e.g. $, €, £' })}
          onChange={event => set({ prefix: event.target.value })} />
      </PropField>
      <PropField label={t('suffix', { defaultValue: 'Suffix' })}>
        <input type="text" value={number?.suffix || ''} placeholder={t('suffixPlaceholder', { defaultValue: 'Suffix' })}
          onChange={event => set({ suffix: event.target.value })} />
      </PropField>
    </PropRow>
    <ToggleField label={t('useThousandSeparator', { defaultValue: 'Use a thousands separator' })}
      checked={number?.useThousandSeparator !== false} onChange={checked => set({ useThousandSeparator: checked })} />
  </>;
};
