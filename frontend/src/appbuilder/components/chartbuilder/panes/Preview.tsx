import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { getComponentModule } from '../../../modules/registry';
import { PageQueryOverrideContext } from '../../../hooks/usePageData';
import type { QueryState } from '../../../store/slices/globalStateSlice';
import type { ContainerComponent } from '../../../types';
import type { ChartExplain, ChartResult } from '../../../chartquery/types';
import { RowsGrid } from '../RowsGrid';

export const PREVIEW_QUERY = '__chartBuilderPreview';

export interface PreviewRun {
  status: 'idle' | 'loading' | 'done' | 'error';
  result?: ChartResult;
  error?: string;
  /** browser round trip, ms */
  roundTripMs?: number;
}

interface Props {
  component: ContainerComponent;
  run: PreviewRun;
  blocking: string[];
  table: boolean;
  setTable: (on: boolean) => void;
  rangeText?: string;
  sql?: { loading: boolean; explain?: ChartExplain; error?: string } | null;
  onCloseSql: () => void;
}

/**
 * Centre: the real widget on the preview answer (the page query is replaced for it only, nothing is registered),
 * or the answer as a table, or - for administrators - the SQL the server builds from the description.
 */
export const Preview: React.FC<Props> = ({ component, run, blocking, table, setTable, rangeText, sql, onCloseSql }) => {
  const { t } = useTranslation();
  const module = getComponentModule(component.type);
  const override = useMemo<Record<string, QueryState>>(
    () => ({
      [PREVIEW_QUERY]: {
        data: run.result?.rows || [],
        isLoading: run.status === 'loading',
        error: run.status === 'error' ? run.error : null,
        lastRun: run.result ? new Date().toISOString() : null,
        truncated: run.result?.truncated === true,
        rowCount: run.result?.rowCount,
        chart: run.result ? { columns: run.result.columns, range: run.result.range ?? null, executionTimeMs: run.result.executionTimeMs } : undefined
      }
    }),
    [run]
  );
  const columns = useMemo(() => (run.result?.columns || []).map(c => ({ name: c.name, label: c.label || c.name })), [run.result]);

  if (sql) {
    return (
      <div className="apb-cb-preview">
        <div className="apb-cb-preview__head">
          <h3>{t('chartBuilder.sql.title', { defaultValue: 'SQL built from the description' })}</h3>
          <button type="button" className="apb-cb-btn apb-cb-btn--small" onClick={onCloseSql}>
            {t('chartBuilder.sql.back', { defaultValue: 'Back to the preview' })}
          </button>
        </div>
        {sql.loading && (
          <p className="apb-cb-muted" role="status">
            {t('chartBuilder.sql.loading', { defaultValue: 'Building…' })}
          </p>
        )}
        {sql.error && (
          <p className="apb-cb-error" role="alert">
            {sql.error}
          </p>
        )}
        {sql.explain && (
          <>
            <p className="apb-cb-muted">{t('chartBuilder.sql.dialect', { defaultValue: 'Dialect: {{dialect}} · read only', dialect: sql.explain.dialect })}</p>
            {sql.explain.seriesSql && (
              <>
                <p className="apb-cb-lbl">{t('chartBuilder.sql.series', { defaultValue: 'Top N pre-query' })}</p>
                <pre className="apb-cb-sql">{sql.explain.seriesSql}</pre>
              </>
            )}
            <p className="apb-cb-lbl">{t('chartBuilder.sql.chart', { defaultValue: 'Chart query' })}</p>
            <pre className="apb-cb-sql">{sql.explain.sql}</pre>
            {(sql.explain.notes || []).map(n => (
              <p key={n} className="apb-cb-muted">
                {n}
              </p>
            ))}
          </>
        )}
      </div>
    );
  }

  const meta = run.result
    ? [
        t('chartBuilder.preview.rows', { defaultValue: '{{n}} rows', n: run.result.rowCount }),
        `${run.result.executionTimeMs} ms`,
        run.result.truncated ? t('chartBuilder.preview.truncated', { defaultValue: 'cut at the row limit' }) : '',
        t('chartBuilder.preview.built', { defaultValue: 'built from the description, not by hand' })
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  return (
    <div className="apb-cb-preview">
      <div className="apb-cb-preview__head">
        <h3 className="apb-cb-lbl" style={{ margin: 0 }}>
          {t('chartBuilder.preview.untitled', { defaultValue: 'Preview' })}
        </h3>
        <div className="apb-cb-chips">
          <span className="apb-cb-chip" data-on={run.status === 'done' ? 'true' : 'false'} role="status">
            {run.status === 'loading'
              ? t('chartBuilder.preview.loading', { defaultValue: 'loading…' })
              : run.status === 'error'
                ? t('chartBuilder.preview.failed', { defaultValue: 'failed' })
                : t('chartBuilder.preview.live', { defaultValue: 'live preview' })}
          </span>
          <button type="button" className="apb-cb-chip" aria-pressed={table} onClick={() => setTable(!table)}>
            {t('chartBuilder.preview.table', { defaultValue: 'Table' })}
          </button>
          {rangeText && <span className="apb-cb-chip">{rangeText}</span>}
        </div>
      </div>
      {blocking.length > 0 ? (
        <ul className="apb-cb-problems" aria-label={t('chartBuilder.preview.missing', { defaultValue: 'Still missing' })}>
          {blocking.map(p => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : (
        <div className="apb-cb-stage" aria-busy={run.status === 'loading'}>
          {run.status === 'error' && (
            <p className="apb-cb-error" role="alert">
              {run.error}
            </p>
          )}
          {table
            ? run.result && (
                <RowsGrid rows={run.result.rows} columns={columns} height="100%" label={t('chartBuilder.preview.table', { defaultValue: 'Table' })} />
              )
            : module &&
              run.result && (
                <PageQueryOverrideContext.Provider value={override}>{module.render({ component, editMode: false })}</PageQueryOverrideContext.Provider>
              )}
          {!run.result && run.status === 'loading' && <p className="apb-cb-muted">{t('chartBuilder.preview.loading', { defaultValue: 'loading…' })}</p>}
        </div>
      )}
      {meta && (
        <span className="apb-cb-meta">
          {meta}
          {run.roundTripMs !== undefined ? ` · ${t('chartBuilder.preview.roundTrip', { defaultValue: '{{ms}} ms in the browser', ms: run.roundTripMs })}` : ''}
        </span>
      )}
    </div>
  );
};
