import React from 'react';
import { useTranslation } from 'react-i18next';
import { PropField, ToggleField } from '../../../../../components/props';
import type { FormattingBlockProps } from './types';

/** Date pattern, and for date-times whether the time is shown. */
export const DateFormatFields: React.FC<FormattingBlockProps & { withTime: boolean }> = ({ formatting, onUpdate, withTime }) => {
  const { t } = useTranslation();
  const date = formatting.date;
  return <>
    <PropField label={t('props.contentViewTable.dateFormat', { defaultValue: 'Date Format' })}>
      <select value={date?.format || 'default'} onChange={event => onUpdate({ date: { ...date, format: event.target.value } })}>
        <option value="default">{t('props.contentViewTable.defaultBasedOnBrowserLocale', { defaultValue: 'Default (based on browser locale)' })}</option>
        <option value="day-month-year">{t('props.contentViewTable.dateDayMonthYear', { defaultValue: 'DD.MM.YYYY' })}</option>
        <option value="month-day-year">{t('props.contentViewTable.dateMonthDayYear', { defaultValue: 'MM/DD/YYYY' })}</option>
        <option value="year-month-day">{t('props.contentViewTable.dateYearMonthDay', { defaultValue: 'YYYY-MM-DD' })}</option>
        <option value="month-year">{t('props.contentViewTable.monthYearJan', { defaultValue: 'Month Year (Jan 2023)' })}</option>
        <option value="day-month-year-long">{t('props.contentViewTable.dayMonthYearJanuary', { defaultValue: 'Day Month Year (1 January 2023)' })}</option>
      </select>
    </PropField>
    {withTime && (
      <ToggleField label={t('props.contentViewTable.showTimeWithDate', { defaultValue: 'Show time with date' })}
        checked={date?.showTime !== false} onChange={checked => onUpdate({ date: { ...date, showTime: checked } })} />
    )}
  </>;
};
