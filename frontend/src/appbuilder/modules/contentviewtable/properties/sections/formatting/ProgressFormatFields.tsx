import React from 'react';
import { useTranslation } from 'react-i18next';
import { ColorField, PropField, PropRow, ToggleField } from '../../../../../components/props';
import type { FormattingBlockProps } from './types';

/** Scale, colours and value display of a progress bar. */
export const ProgressFormatFields: React.FC<FormattingBlockProps> = ({ formatting, onUpdate }) => {
  const { t } = useTranslation();
  const progress = formatting.progress;
  const set = (updates: Record<string, unknown>) => onUpdate({ progress: { ...progress, ...updates } });
  return <>
    <PropRow>
      <PropField label={t('props.contentViewTable.minValue', { defaultValue: 'Min Value' })}>
        <input type="number" value={progress?.min || 0} onChange={event => set({ min: parseInt(event.target.value) })} />
      </PropField>
      <PropField label={t('props.contentViewTable.maxValue', { defaultValue: 'Max Value' })}>
        <input type="number" value={progress?.max || 100} onChange={event => set({ max: parseInt(event.target.value) })} />
      </PropField>
      <ColorField label={t('props.contentViewTable.startColorLow', { defaultValue: 'Start Color (Low)' })} value={progress?.startColor || ''}
        fallback="#1c7a52" onChange={value => set({ startColor: value })} />
      <ColorField label={t('props.contentViewTable.endColorHigh', { defaultValue: 'End Color (High)' })} value={progress?.endColor || ''}
        fallback="#c02f2f" onChange={value => set({ endColor: value })} />
    </PropRow>
    <ToggleField label={t('props.contentViewTable.showValueWithProgressBar', { defaultValue: 'Show value with progress bar' })}
      checked={progress?.showValue !== false} onChange={checked => set({ showValue: checked })} />
    <PropField label={t('props.contentViewTable.progressDisplay', { defaultValue: 'Value display' })}>
      <select value={progress?.display || 'percent'} onChange={event => set({ display: event.target.value as 'percent' | 'value' })}>
        <option value="percent">{t('props.contentViewTable.percent', { defaultValue: 'Percentage' })}</option>
        <option value="value">{t('props.contentViewTable.rawScale', { defaultValue: 'Value / maximum' })}</option>
      </select>
    </PropField>
  </>;
};
