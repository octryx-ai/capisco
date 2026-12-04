import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock } from 'lucide-react';
import type { DatasetField, DatasetFields } from '../../../chartquery/types';
import { Popover } from './Popover';

export type FieldPick = { kind: 'field'; name: string } | { kind: 'metric'; name: string } | { kind: 'rows' };

const TYPE_MARK: Record<string, string> = { time: '⏱', text: 'Aa', number: '#', boolean: '✓' };

/**
 * Choose a field (and, for "what to measure", a metric of the dataset or the number of rows). A search on top, the
 * dataset's labels, a lock on personal data - which is only offered where it may be used (counting, empty test).
 */
export const FieldPicker: React.FC<{
  label: string;
  fields: DatasetFields | null;
  accept: (f: DatasetField) => boolean;
  withMetrics?: boolean;
  onPick: (pick: FieldPick) => void;
  onClose: () => void;
}> = ({ label, fields, accept, withMetrics, onPick, onClose }) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const match = (name: string, text?: string | null) =>
    !needle ||
    name.toLowerCase().includes(needle) ||
    String(text || '')
      .toLowerCase()
      .includes(needle);
  const list = useMemo(() => (fields?.fields || []).filter(f => accept(f) && match(f.name, f.label)), [fields, needle, accept]);
  const metrics = useMemo(() => (withMetrics ? (fields?.metrics || []).filter(m => match(m.name, m.label)) : []), [fields, needle, withMetrics]);
  const pick = (p: FieldPick) => {
    onPick(p);
    onClose();
  };
  const rowsText = t('chartBuilder.fields.rowCount', { defaultValue: 'Number of rows' });

  return (
    <Popover label={label} onClose={onClose}>
      <input
        type="search"
        value={query}
        onChange={e => setQuery(e.target.value)}
        aria-label={t('widgetEditor.picker.search', { defaultValue: 'Search' })}
        placeholder={t('widgetEditor.picker.search', { defaultValue: 'Search' })}
      />
      <div className="apb-we-picklist">
        {withMetrics && (
          <>
            <p className="apb-cb-lbl">{t('widgetEditor.picker.metrics', { defaultValue: 'Metrics' })}</p>
            {match('rows', rowsText) && (
              <button type="button" className="apb-we-pickrow" onClick={() => pick({ kind: 'rows' })}>
                <span className="apb-cb-type" data-kind="metric" aria-hidden="true">
                  Σ
                </span>
                {rowsText}
              </button>
            )}
            {metrics.map(m => (
              <button
                key={m.name}
                type="button"
                className="apb-we-pickrow"
                onClick={() => pick({ kind: 'metric', name: m.name })}
                title={m.description || m.name}
              >
                <span className="apb-cb-type" data-kind="metric" aria-hidden="true">
                  {m.format?.startsWith('percent') ? '%' : 'Σ'}
                </span>
                {m.label || m.name}
              </button>
            ))}
            <p className="apb-cb-lbl">{t('widgetEditor.picker.fields', { defaultValue: 'Fields' })}</p>
          </>
        )}
        {list.map(f => (
          <button
            key={f.name}
            type="button"
            className="apb-we-pickrow"
            onClick={() => pick({ kind: 'field', name: f.name })}
            title={f.personal ? t('chartBuilder.fields.personalHint', { defaultValue: 'Personal data: only counted, never shown or grouped.' }) : f.name}
          >
            <span className="apb-cb-type" data-kind={f.type} aria-hidden="true">
              {TYPE_MARK[f.type] || '?'}
            </span>
            <span className="apb-we-pickrow__name">{f.label || f.name}</span>
            {f.personal && <Lock size={12} aria-label={t('chartBuilder.fields.personal', { defaultValue: 'personal data' })} />}
          </button>
        ))}
        {!list.length && !metrics.length && <p className="apb-cb-muted">{t('chartBuilder.fields.none', { defaultValue: 'No field matches.' })}</p>}
      </div>
    </Popover>
  );
};
