import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ObjectApi } from './objectApi';

interface ObjectChoiceProps {
  api: ObjectApi;
  workspace: string | null;
  type: string;
  id: string;
  label: string;
  value: string;
  current?: string | null;
  disabled?: boolean;
  onChange: (value: string) => void;
}

/** Picks an object of one type by title: the first objects of the type, narrowed by a search of two letters or more. */
export const ObjectChoice: React.FC<ObjectChoiceProps> = ({ api, workspace, type, id, label, value, current, disabled, onChange }) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => {
    let cancelled = false;
    const term = query.trim().length >= 2 ? query.trim() : '';
    api.search(workspace, term, type)
      .then(hits => !cancelled && setOptions((hits || []).map(h => ({ id: h.id, title: h.title || h.id }))))
      .catch(() => !cancelled && setOptions([]));
    return () => {
      cancelled = true;
    };
  }, [api, workspace, type, query]);
  const known = options.some(o => o.id === value);
  return (
    <span className="obj-choice">
      <input aria-label={t('objects.fields.searchObject', { defaultValue: 'Search {{label}}', label })} value={query} disabled={disabled}
        placeholder={t('objects.fields.search', { defaultValue: 'Search…' })} onChange={e => setQuery(e.target.value)} />
      <select id={id} aria-label={label} value={value} disabled={disabled} onChange={e => onChange(e.target.value)}>
        <option value="">–</option>
        {value && !known && <option value={value}>{current || value}</option>}
        {options.map(o => <option key={o.id} value={o.id}>{o.title}</option>)}
      </select>
    </span>
  );
};
