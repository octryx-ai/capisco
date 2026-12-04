import React from 'react';
import { useTranslation } from 'react-i18next';
import type { NumberChoice, NumberKind } from '../../../viz/numberChoice';
import { CURRENCIES, NUMBER_KINDS, takesDecimals } from '../../../viz/numberChoice';
import './numberFormat.css';

/**
 * "Number format" of a number tile: automatic, number, whole number, decimal, percent, currency, duration, compact -
 * plus decimals / currency / unit where the choice has them. The widget editor and the KPI tile's panel use it.
 */
export const NumberFormatField: React.FC<{
  value: NumberChoice;
  onChange: (next: NumberChoice) => void;
  /** offer "number" (0 or 2 decimals) - a widget setting; a chart metric has no such format */
  withNumber?: boolean;
  idPrefix: string;
}> = ({ value, onChange, withNumber = true, idPrefix }) => {
  const { t } = useTranslation();
  const label: Record<NumberKind, string> = {
    '': t('widgetEditor.number.auto', { defaultValue: 'automatic (as the data says)' }),
    number: t('widgetEditor.number.number', { defaultValue: 'number' }),
    integer: t('widgetEditor.number.integer', { defaultValue: 'whole number' }),
    decimal: t('widgetEditor.number.decimal', { defaultValue: 'number with decimals' }),
    percent: t('widgetEditor.number.percent', { defaultValue: 'percent (share 0-1)' }),
    currency: t('widgetEditor.number.currency', { defaultValue: 'currency' }),
    duration: t('widgetEditor.number.duration', { defaultValue: 'duration' }),
    compact: t('widgetEditor.number.compact', { defaultValue: 'short (12.9K, 4.2M)' })
  };
  const kinds = NUMBER_KINDS.filter(k => withNumber || k !== 'number');
  return (
    <div className="apb-we-number">
      <label className="apb-we-number__label" htmlFor={`${idPrefix}-kind`}>
        {t('widgetEditor.number.label', { defaultValue: 'Number format' })}
      </label>
      <select
        id={`${idPrefix}-kind`}
        value={value.kind}
        onChange={e => onChange({ kind: e.target.value as NumberKind, currency: value.currency, unit: value.unit })}
      >
        {kinds.map(k => (
          <option key={k || 'auto'} value={k}>
            {label[k]}
          </option>
        ))}
      </select>
      {(takesDecimals(value.kind) || value.kind === 'duration') && (
        <div className="apb-we-number__row">
          {value.kind === 'currency' && (
            <select
              aria-label={t('widgetEditor.number.currency', { defaultValue: 'currency' })}
              value={value.currency || ''}
              onChange={e => onChange({ ...value, currency: e.target.value })}
            >
              <option value="">{t('widgetEditor.number.noCurrency', { defaultValue: 'no currency code' })}</option>
              {[...new Set([...CURRENCIES, value.currency].filter(Boolean))].map(c => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
          {value.kind === 'duration' && (
            <select
              aria-label={t('widgetEditor.number.unit', { defaultValue: 'The value is in' })}
              value={value.unit || 'ms'}
              onChange={e => onChange({ ...value, unit: e.target.value as 'ms' | 's' })}
            >
              <option value="ms">{t('widgetEditor.number.inMs', { defaultValue: 'value in milliseconds' })}</option>
              <option value="s">{t('widgetEditor.number.inS', { defaultValue: 'value in seconds' })}</option>
            </select>
          )}
          {takesDecimals(value.kind) && (
            <select
              aria-label={t('widgetEditor.number.decimals', { defaultValue: 'Decimals' })}
              value={value.decimals === undefined ? '' : String(value.decimals)}
              onChange={e => onChange({ ...value, decimals: e.target.value === '' ? undefined : Number(e.target.value) })}
            >
              <option value="">{t('widgetEditor.number.decimalsAuto', { defaultValue: 'standard decimals' })}</option>
              {[0, 1, 2, 3].map(d => (
                <option key={d} value={d}>
                  {t('widgetEditor.number.decimalsN', { defaultValue: '{{n}} decimals', n: d })}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
    </div>
  );
};
