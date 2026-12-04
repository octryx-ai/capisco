import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { validCurrencyDecimals } from '../../utils/currencyAmount';

/** A shared profile is the single editable home for precision exceptions. */
export function CurrencyPrecisionMapEditor({ value, onChange }: { value?: Record<string, number>; onChange: (next: Record<string, number>) => void }) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const [digits, setDigits] = useState('');
  const [search, setSearch] = useState('');
  const rules = validCurrencyDecimals(value);
  const filtered = Object.entries(rules).filter(([currency]) => currency.includes(search.trim().toUpperCase()));
  const canAdd =
    /^[A-Z]{3}$/.test(code) &&
    !Object.prototype.hasOwnProperty.call(rules, code) &&
    digits !== '' &&
    Number.isInteger(Number(digits)) &&
    Number(digits) >= 0 &&
    Number(digits) <= 8 &&
    Object.keys(rules).length < 200;
  return (
    <details style={{ minWidth: 0 }}>
      <summary>
        {t('numberFormat.overrideTitle', { defaultValue: 'Shared currency precision overrides' })} ({Object.keys(rules).length})
      </summary>
      <label>
        {t('numberFormat.searchRules', { defaultValue: 'Find currency rule' })}
        <input type="search" value={search} onChange={e => setSearch(e.target.value)} />
      </label>
      {filtered.slice(0, 20).map(([currency, places]) => (
        <div key={currency} style={{ display: 'flex', alignItems: 'end', gap: 8 }}>
          <code style={{ flex: 1, alignSelf: 'center' }}>{currency}</code>
          <label style={{ flex: 1 }}>
            {t('numberFormat.overrideDigits', { defaultValue: 'Decimal places' })}
            <input
              type="number"
              min={0}
              max={8}
              value={places}
              onChange={e => {
                const next = Number(e.target.value);
                if (e.target.value !== '' && Number.isInteger(next) && next >= 0 && next <= 8) onChange({ ...rules, [currency]: next });
              }}
            />
          </label>
          <button
            type="button"
            aria-label={`${t('numberFormat.removeOverride', { defaultValue: 'Remove currency rule' })} ${currency}`}
            onClick={() => {
              const next = { ...rules };
              delete next[currency];
              onChange(next);
            }}
          >
            ×
          </button>
        </div>
      ))}
      {filtered.length > 20 && (
        <small>
          {t('numberFormat.ruleLimit', { defaultValue: 'Showing {{shown}} of {{total}} rules. Search for a currency.', shown: 20, total: filtered.length })}
        </small>
      )}
      <div style={{ display: 'flex', alignItems: 'end', gap: 8 }}>
        <label style={{ flex: 1 }}>
          {t('numberFormat.newCode', { defaultValue: 'New ISO currency code' })}
          <input maxLength={3} value={code} onChange={e => setCode(e.target.value.toUpperCase())} />
        </label>
        <label style={{ flex: 1 }}>
          {t('numberFormat.newDigits', { defaultValue: 'New decimal places' })}
          <input type="number" min={0} max={8} value={digits} onChange={e => setDigits(e.target.value)} />
        </label>
        <button
          type="button"
          disabled={!canAdd}
          onClick={() => {
            onChange({ ...rules, [code]: Number(digits) });
            setCode('');
            setDigits('');
          }}
        >
          {t('numberFormat.addOverride', { defaultValue: 'Add currency rule' })}
        </button>
      </div>
      <small>
        {t('numberFormat.nativeFallback', { defaultValue: 'Configured rules take precedence. Other currencies use the browser catalogue (Intl/CLDR).' })}
      </small>
    </details>
  );
}
