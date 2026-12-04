import React from 'react';
import { useTranslation } from 'react-i18next';
import { Play } from 'lucide-react';
import type { PageFilterOption } from '../../chartbuilder/pageFilters';
import { placeholdersOf } from '../model/source';
import type { SqlRun } from './runSql';

export interface SqlDraft {
  datasetId: string;
  sql: string;
}

interface Props {
  draft: SqlDraft;
  setDraft: (d: SqlDraft) => void;
  datasets: Array<{ id: string | number; name: string }>;
  pageFilters: PageFilterOption[];
  run: SqlRun;
  onTest: () => void;
  /** set right after "continue in SQL": what was left out, which page links became fixed values */
  converted?: { dropped: string[]; fixed: string[] } | null;
}

/**
 * The SQL tab for experts (administrators only): the page query's SQL exactly as the page stores it, its
 * placeholders in words, a test run. Hand-written SQL stays SQL - it cannot be turned into fields again.
 */
export const SqlTab: React.FC<Props> = ({ draft, setDraft, datasets, pageFilters, run, onTest, converted }) => {
  const { t } = useTranslation();
  const placeholders = placeholdersOf(draft.sql);
  const nameOf = (p: string) => {
    if (p.startsWith('filter.')) {
      const name = p.slice('filter.'.length);
      return pageFilters.find(f => f.name === name)?.label || name;
    }
    return p;
  };
  return (
    <div className="apb-we-sql">
      {converted && (
        <div className="apb-we-note" role="status">
          <p>
            {t('widgetEditor.sql.convertedIntro', {
              defaultValue: 'This SQL was generated from the fields. Change it as you like; "Apply" saves it as the tile\'s query.'
            })}
          </p>
          {converted.dropped.length > 0 && (
            <p>{t('widgetEditor.sql.convertedDropped', { defaultValue: 'Not in the SQL: {{parts}}.', parts: converted.dropped.join(', ') })}</p>
          )}
          {converted.fixed.length > 0 && (
            <p>
              {t('widgetEditor.sql.convertedFixed', {
                defaultValue:
                  'The filters {{filters}} are fixed values in the SQL now - replace them with placeholders such as {{example}} if the tile should follow them.',
                filters: converted.fixed.map(f => nameOf(f.includes('.') ? f : `filter.${f}`)).join(', '),
                example: '${filter.' + converted.fixed[0] + '}'
              })}
            </p>
          )}
        </div>
      )}
      <div className="apb-cb-row">
        <label className="apb-cb-field">
          {t('widgetEditor.slot.dataset', { defaultValue: 'Dataset' })}
          <select value={draft.datasetId} onChange={e => setDraft({ ...draft, datasetId: e.target.value })}>
            <option value="">{t('chartBuilder.fields.chooseDataset', { defaultValue: '-- choose dataset --' })}</option>
            {datasets.map(d => (
              <option key={d.id} value={String(d.id)}>
                {d.name}
              </option>
            ))}
            {draft.datasetId && !datasets.some(d => String(d.id) === draft.datasetId) && <option value={draft.datasetId}>{draft.datasetId}</option>}
          </select>
        </label>
        <button
          type="button"
          className="apb-cb-btn apb-cb-fixed"
          style={{ alignSelf: 'flex-end' }}
          onClick={onTest}
          disabled={!draft.datasetId || !draft.sql.trim() || run.status === 'loading'}
        >
          <Play size={13} aria-hidden="true" /> {t('widgetEditor.sql.test', { defaultValue: 'Test' })}
        </button>
      </div>
      <label className="apb-cb-field">
        SQL
        <textarea
          className="apb-we-code"
          rows={12}
          spellCheck={false}
          value={draft.sql}
          onChange={e => setDraft({ ...draft, sql: e.target.value })}
          placeholder={t('pageQueries.sqlPlaceholder', { defaultValue: 'e.g. SELECT id, name FROM my_table' })}
        />
      </label>
      <div className="apb-we-placeholders">
        <span className="apb-cb-muted">{t('widgetEditor.sql.placeholders', { defaultValue: 'Placeholders in this query' })}</span>
        {placeholders.length === 0 && (
          <span className="apb-cb-muted">{t('widgetEditor.sql.noPlaceholders', { defaultValue: 'none - the query ignores the page filters' })}</span>
        )}
        {placeholders.map(p => (
          <span key={p} className="apb-we-chip apb-we-chip--plain apb-we-chip--static" title={'${' + p + '}'}>
            {nameOf(p)}
          </span>
        ))}
      </div>
      {run.status === 'waiting' && (
        <p className="apb-cb-muted" role="status">
          {t('widgetEditor.sql.waiting', { defaultValue: 'The query needs a selected row - select one on the page first.' })}
        </p>
      )}
      {run.status === 'error' && (
        <p className="apb-cb-error" role="alert">
          {run.error}
        </p>
      )}
      {run.status === 'done' && (
        <p className="apb-cb-muted" role="status">
          {t('widgetEditor.sql.tested', { defaultValue: '{{count}} rows · {{ms}} ms', count: run.rows?.length ?? 0, ms: run.ms ?? 0 })}
        </p>
      )}
      <p className="apb-cb-muted">{t('widgetEditor.sql.oneWay', { defaultValue: 'Hand-written SQL stays SQL: it cannot be turned back into fields.' })}</p>
    </div>
  );
};
