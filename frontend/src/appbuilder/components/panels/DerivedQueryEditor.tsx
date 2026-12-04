import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PageQueryDef } from '../../store/slices/pageQuerySlice';
import { PropField } from '../props';

/**
 * A page query derived locally from another one: source query, exact row filter and column map (JSON objects, validated on blur;
 * an invalid text never changes the definition).
 */
export function DerivedQueryEditor({
  query,
  queries,
  onChange
}: {
  query: PageQueryDef;
  queries: PageQueryDef[];
  onChange: (derive: PageQueryDef['derive']) => void;
}) {
  const { t } = useTranslation();
  const source = query.derive?.from || '';
  const encoded = JSON.stringify(query.derive);
  const [where, setWhere] = useState(JSON.stringify(query.derive?.where || {}, null, 2));
  const [columns, setColumns] = useState(JSON.stringify(query.derive?.columns || {}, null, 2));
  const [error, setError] = useState('');
  useEffect(() => {
    setWhere(JSON.stringify(query.derive?.where || {}, null, 2));
    setColumns(JSON.stringify(query.derive?.columns || {}, null, 2));
    setError('');
  }, [encoded]);
  const save = (field: 'where' | 'columns', text: string) => {
    try {
      const value = JSON.parse(text || '{}');
      if (
        !value ||
        typeof value !== 'object' ||
        Array.isArray(value) ||
        Object.values(value).some(v => (field === 'columns' ? typeof v !== 'string' : v !== null && !['string', 'number', 'boolean'].includes(typeof v)))
      )
        throw new Error('invalid');
      setError('');
      onChange({ ...query.derive!, [field]: Object.keys(value).length ? value : undefined });
    } catch {
      setError(t('pageQueries.derivedInvalid', { defaultValue: 'Enter a JSON object with literal filter values or column names.' }));
    }
  };
  return (
    <>
      <PropField label={t('pageQueries.sourceQuery', { defaultValue: 'Source query' })}>
        <select value={source} onChange={e => onChange(e.target.value ? { ...query.derive, from: e.target.value } : undefined)}>
          <option value="">{t('pageQueries.ownSql', { defaultValue: 'Own query (not derived)' })}</option>
          {queries
            .filter(q => q.name !== query.name)
            .map(q => (
              <option key={q.name} value={q.name}>
                {q.name}
              </option>
            ))}
        </select>
      </PropField>
      {source && (
        <>
          <PropField label={t('pageQueries.derivedWhere', { defaultValue: 'Exact row filter (JSON)' })}>
            <textarea className="apb-prop-code" rows={3} value={where} onChange={e => setWhere(e.target.value)} onBlur={() => save('where', where)} />
          </PropField>
          <PropField label={t('pageQueries.derivedColumns', { defaultValue: 'Output column → source column (JSON)' })}>
            <textarea className="apb-prop-code" rows={3} value={columns} onChange={e => setColumns(e.target.value)} onBlur={() => save('columns', columns)} />
          </PropField>
        </>
      )}
      {error && (
        <p role="alert" className="apb-prop-field__error">
          {error}
        </p>
      )}
    </>
  );
}
