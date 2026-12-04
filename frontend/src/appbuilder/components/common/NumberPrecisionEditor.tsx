import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { CurrencyPrecision } from '../../utils/currencyAmount';

/** One visible contract for shared profiles, grid columns and value tables. */
export function NumberPrecisionEditor({
  value,
  onChange,
  fields = [],
  style
}: {
  value: CurrencyPrecision;
  onChange: (patch: Partial<CurrencyPrecision>) => void;
  fields?: string[];
  style?: React.CSSProperties;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div style={{ display: 'grid', gap: 8, minWidth: 0, marginBottom: 12 }}>
      <label>
        {t('numberFormat.precision', { defaultValue: 'Decimal precision' })}
        <select
          style={style}
          value={value.numberPrecision || ''}
          onChange={e => onChange({ numberPrecision: (e.target.value as CurrencyPrecision['numberPrecision']) || undefined })}
        >
          <option value="">{t('numberFormat.inheritPrecision', { defaultValue: 'Existing or shared precision' })}</option>
          <option value="fixed">{t('numberFormat.fixedPrecision', { defaultValue: 'Configured decimal places' })}</option>
          <option value="currency">{t('numberFormat.currencyPrecision', { defaultValue: 'Browser currency precision (Intl/CLDR)' })}</option>
        </select>
      </label>
      {value.numberPrecision === 'currency' && (
        <>
          <label>
            {t('numberFormat.currencyField', { defaultValue: 'Currency field (ISO code)' })}
            <input
              style={style}
              list={fields.length ? id : undefined}
              value={value.currencyField || ''}
              placeholder="currency_code"
              onChange={e => onChange({ currencyField: e.target.value })}
            />
            {fields.length > 0 && (
              <datalist id={id}>
                {fields.map(field => (
                  <option key={field} value={field} />
                ))}
              </datalist>
            )}
          </label>
          <label>
            {t('numberFormat.currencyCode', { defaultValue: 'Static currency code (without field)' })}
            <input
              style={style}
              value={value.currencyCode || ''}
              maxLength={3}
              disabled={!!value.currencyField}
              placeholder="EUR"
              onChange={e => onChange({ currencyCode: e.target.value.toUpperCase() })}
            />
          </label>
          <small style={{ color: 'var(--apb-muted, #656c7a)' }}>
            {t('numberFormat.currencyHint', {
              defaultValue:
                'Use an ISO code field for mixed currencies, or clear the field to use one static code. Missing codes keep the source text; amounts are not scaled.'
            })}
          </small>
        </>
      )}
    </div>
  );
}
