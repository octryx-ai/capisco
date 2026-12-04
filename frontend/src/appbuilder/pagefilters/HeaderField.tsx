import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { resolveI18n } from '../utils/textResolve';
import type { HeaderFilter } from './model';
import { isSelect, mustChoose } from './model';

interface Props {
  filter: HeaderFilter;
  value: string;
  options: Array<{ value: string; label: string }>;
  /** apply at once (select, date) */
  onPick: (value: string) => void;
}

/**
 * One filter of the header, compact: caption and field in one line. A select applies on change (it has no
 * intermediate state); a text or number field on Enter (Escape puts back what applies), a date when it is complete.
 */
export const HeaderField: React.FC<Props> = ({ filter, value, options, onPick }) => {
  const { t } = useTranslation();
  const label = resolveI18n(filter.label, t) || filter.name;
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);

  if (isSelect(filter)) {
    const required = mustChoose(filter);
    const unknown = value !== '' && !options.some(o => o.value === value);
    return (
      <label className="apb-pf-field">
        <span className="apb-pf-field__label">{label}</span>
        <select className="apb-pf-control" value={value} required={required} onChange={e => onPick(e.target.value)}>
          <option value="" disabled={required}>
            {required ? t('props.contentViewTable.select', { defaultValue: 'Select' }) : t('filterbar.any', { defaultValue: 'All' })}
          </option>
          {unknown && (
            <option value={value} disabled>
              {value}
            </option>
          )}
          {options
            .filter(o => o.value !== '')
            .map(o => (
              <option key={o.value} value={o.value}>
                {resolveI18n(o.label, t) || o.value}
              </option>
            ))}
        </select>
      </label>
    );
  }

  const type = filter.type === 'number' ? 'number' : filter.type === 'date' ? 'date' : 'search';
  return (
    <label className="apb-pf-field">
      <span className="apb-pf-field__label">{label}</span>
      <input
        className="apb-pf-control apb-pf-control--text"
        type={type}
        value={draft}
        placeholder={
          resolveI18n(filter.placeholder, t) || (type === 'search' ? t('pageFilters.field.enterHint', { defaultValue: 'Enter to apply' }) : undefined)
        }
        title={type === 'search' ? t('pageFilters.field.enterHint', { defaultValue: 'Enter to apply' }) : undefined}
        onChange={e => {
          setDraft(e.target.value);
          // a date has no typing state worth waiting for; the search field's clear (x) empties it at once
          if (type === 'date' || (type === 'search' && e.target.value === '' && value !== '')) onPick(e.target.value);
        }}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (draft !== value) onPick(draft);
          }
          if (e.key === 'Escape' && draft !== value) {
            e.preventDefault();
            e.stopPropagation();
            setDraft(value);
          }
        }}
      />
    </label>
  );
};

export default HeaderField;
