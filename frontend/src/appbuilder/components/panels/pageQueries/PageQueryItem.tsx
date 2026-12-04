import { SqlCodeEditor } from '../../common/SqlCodeEditor';
import React, { useState } from 'react';
import { AlertTriangle, BookmarkPlus, Check, ChevronRight, Play, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PageQueryDef } from '../../../store/slices/pageQuerySlice';
import { triggersOf } from '../../../store/slices/pageQuerySlice';
import type { Dataset } from '../../../types';
import { PropField } from '../../props';
import { DerivedQueryEditor } from '../DerivedQueryEditor';
import { ProviderQueryEditor } from '../ProviderQueryEditor';
import { PageQueryLoadingFields } from './PageQueryLoadingFields';
import type { QueryUsage } from '../../widgeteditor/model/usage';
import { describeQuery, kindOf, kindText } from '../../widgeteditor/overview/describe';
import { offersWidgetEditor } from '../../widgeteditor/model/source';
import { openWidgetEditor } from '../../widgeteditor/WidgetEditorHost';
import { SaveToLibrary, canSaveToLibrary } from './SaveToLibrary';

interface Props {
  query: PageQueryDef;
  queries: PageQueryDef[];
  datasets: Dataset[];
  state?: { isLoading?: boolean; error?: unknown; data?: unknown; durationMs?: number; lastRun?: string | null };
  /** who reads the query: tiles (a click opens their editor), bindings, other queries */
  usage?: QueryUsage;
  /** administrators see and edit SQL, Cypher and the source kind; everyone else the overview and loading only */
  canSeeSql?: boolean;
  open: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<PageQueryDef>) => void;
  onRename: (name: string) => void;
  onRun: () => void;
  onRemove: () => void;
}

/**
 * One page query in the overview: what it delivers in words (its technical name small below), its kind, who uses
 * it - a tile opens its widget editor - and how it is doing. Open, it shows its definition; SQL only to
 * administrators.
 */
export const PageQueryItem: React.FC<Props> = ({
  query: q,
  queries,
  datasets,
  state,
  usage,
  canSeeSql = false,
  open,
  onToggle,
  onChange,
  onRename,
  onRun,
  onRemove
}) => {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  // Writing the library is SQL work: administrators only, and only a SQL query that has a statement.
  const savable = canSeeSql && canSaveToLibrary(q);
  const isProvider = q.kind === 'provider';
  // A chart query holds a description instead of SQL; it is built in the widget's chart builder.
  const isChart = q.kind === 'chart';
  const hasSql = isChart ? Array.isArray(q.chart?.metrics) && q.chart!.metrics.length > 0 : String(q.sql || '').trim().length > 0;
  const hasProvider = String(q.providerId || '').trim().length > 0;
  const runnable = Boolean(q.derive?.from) || (isProvider ? hasProvider : hasSql && String(q.datasetId ?? '').trim().length > 0);
  const rows = !state?.error && Array.isArray(state?.data) ? (state!.data as unknown[]) : [];
  const bodyId = `page-query-${q.name}`;
  const source = q.derive
    ? t('pageQueries.derivedFrom', { defaultValue: 'From {{name}}', name: q.derive.from })
    : isProvider
      ? t('pageQueries.providerN', { defaultValue: 'Provider {{id}}', id: String(q.providerId || '-') })
      : isChart
        ? t('pageQueries.chartN', { defaultValue: 'Chart · dataset {{id}}', id: String(q.datasetId || '-') })
        : t('pageQueries.datasetN', { defaultValue: 'Dataset {{id}}', id: String(q.datasetId || '-') });

  return (
    <div className="apb-list-row apb-pq" data-open={open ? 'true' : 'false'}>
      <div className="apb-list-row__head">
        <button type="button" className="apb-list-row__title apb-pq__title" aria-expanded={open} aria-controls={bodyId} onClick={onToggle} title={source}>
          <ChevronRight size={14} aria-hidden="true" className="apb-prop-section__chevron" />
          <span className="apb-pq__lines">
            <span className="apb-pq__desc" title={describeQuery(t as any, q, state?.data)}>
              {describeQuery(t as any, q, state?.data)}
            </span>
            <span className="apb-pq__name">{q.name}</span>
          </span>
          <span className="apb-pq__kind">{kindText(t as any, kindOf(q))}</span>
        </button>
        <span className="apb-pq__status">
          {state?.isLoading && <span className="apb-pq__running">{t('pageQueries.running', { defaultValue: 'running…' })}</span>}
          {Boolean(state?.error) && (
            <span className="apb-pq__error-icon" title={String(state!.error)}>
              <AlertTriangle size={13} />
            </span>
          )}
          {rows.length > 0 && (
            <span className="apb-pq__ok">
              <Check size={12} aria-hidden="true" /> {t('pageQueries.rowsCount', { defaultValue: '{{n}} rows', n: rows.length })}
              {state?.durationMs !== undefined ? ` · ${state.durationMs} ms` : ''}
            </span>
          )}
          {!isProvider && !hasSql && !q.derive && (
            <span className="apb-pq__meta">
              {isChart ? t('pageQueries.noChart', { defaultValue: 'no metric' }) : t('pageQueries.noSql', { defaultValue: 'no SQL' })}
            </span>
          )}
          {isProvider && !hasProvider && !q.derive && <span className="apb-pq__meta">{t('pageQueries.noProvider', { defaultValue: 'no provider' })}</span>}
        </span>
        <button
          type="button"
          className="apb-props-iconbutton"
          disabled={!runnable}
          onClick={() => {
            if (runnable) onRun();
          }}
          title={
            runnable
              ? t('pageQueries.runNow', { defaultValue: 'Run query now' })
              : isProvider
                ? t('pageQueries.runBlockedProvider', { defaultValue: 'Select a data provider first' })
                : t('pageQueries.runBlocked', { defaultValue: 'Select a dataset and enter SQL first' })
          }
        >
          <Play size={14} aria-hidden="true" />
        </button>
        {savable && (
          <button
            type="button"
            className="apb-props-iconbutton"
            aria-pressed={saving}
            onClick={() => setSaving(current => !current)}
            title={t('queryLibrary.saveTitle', { defaultValue: 'Save to library' })}
            aria-label={t('queryLibrary.saveTitle', { defaultValue: 'Save to library' })}
          >
            <BookmarkPlus size={14} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          className="apb-props-iconbutton apb-prop-link--danger"
          onClick={onRemove}
          title={t('editor.removeQuery', { defaultValue: 'Remove the query' })}
          aria-label={t('editor.removeQuery', { defaultValue: 'Remove the query' })}
        >
          <Trash2 size={14} aria-hidden="true" />
        </button>
      </div>

      {savable && saving && <SaveToLibrary query={q} onClose={() => setSaving(false)} />}

      {usage && (
        <div className="apb-pq__usage">
          <span className="apb-pq__meta">{t('widgetEditor.overview.usedBy', { defaultValue: 'Used by' })}</span>
          {usage.readers.map(r =>
            offersWidgetEditor(r.type) && r.containerId ? (
              <button
                key={r.id}
                type="button"
                className="apb-pq__tile"
                onClick={() => openWidgetEditor(r.id)}
                title={t('widgetEditor.overview.openTile', { defaultValue: 'Open the editor of this tile' })}
              >
                {r.title || t(`palette.type.${r.type}`, { defaultValue: r.type })}
              </button>
            ) : (
              <span key={r.id} className="apb-pq__meta">
                {r.title || t(`palette.type.${r.type}`, { defaultValue: r.type })}
              </span>
            )
          )}
          {usage.bindings.length > 0 && (
            <span className="apb-pq__meta">{t('widgetEditor.overview.bindings', { defaultValue: '{{count}} bindings', count: usage.bindings.length })}</span>
          )}
          {usage.queries.length > 0 && (
            <span className="apb-pq__meta">{t('widgetEditor.overview.baseOf', { defaultValue: 'base of {{names}}', names: usage.queries.join(', ') })}</span>
          )}
          {!usage.readers.length && !usage.bindings.length && !usage.queries.length && (
            <span className="apb-pq__meta">{t('widgetEditor.overview.unused', { defaultValue: 'not used yet' })}</span>
          )}
        </div>
      )}

      {open && (
        <div id={bodyId} className="apb-list-row__body">
          <PropField label={t('widgetEditor.overview.description', { defaultValue: 'What it delivers (in plain words)' })}>
            <input
              type="text"
              value={q.description || ''}
              placeholder={describeQuery(t as any, { ...q, description: '' }, state?.data)}
              onChange={e => onChange({ description: e.target.value || undefined })}
            />
          </PropField>
          <PropField label={t('pageQueries.nameLabel', { defaultValue: 'Name (referenced in widgets)' })}>
            <input key={q.name} className="apb-prop-mono" defaultValue={q.name} onBlur={e => onRename(e.target.value)} />
          </PropField>
          {!q.derive && (
            <PropField label={t('pageQuery.contextLabel', { defaultValue: 'Unique context query (optional)' })}>
              <select value={q.contextQuery || ''} onChange={e => onChange({ contextQuery: e.target.value || undefined })}>
                <option value="">—</option>
                {queries
                  .filter(other => other.name !== q.name)
                  .map(other => (
                    <option key={other.name} value={other.name}>
                      {other.name}
                    </option>
                  ))}
              </select>
            </PropField>
          )}
          <DerivedQueryEditor query={q} queries={queries} onChange={derive => onChange({ derive })} />
          {!q.derive && canSeeSql && (
            <PropField label={t('pageQueries.kind', { defaultValue: 'Source' })}>
              <select
                value={isProvider ? 'provider' : isChart ? 'chart' : q.kind === 'cypher' ? 'cypher' : 'sql'}
                onChange={e =>
                  onChange(
                    e.target.value === 'provider'
                      ? { kind: 'provider', params: isChart ? {} : q.params || {}, chart: undefined }
                      : e.target.value === 'chart'
                        ? {}
                        : { kind: e.target.value === 'cypher' ? 'cypher' : undefined, providerId: undefined, params: undefined, chart: undefined }
                  )
                }
              >
                <option value="sql">{t('pageQueries.kindSql', { defaultValue: 'SQL on dataset' })}</option>
                {q.kind === 'cypher' && <option value="cypher">Cypher</option>}
                {isChart && <option value="chart">{t('pageQueries.kindChart', { defaultValue: 'Chart description (built, no SQL)' })}</option>}
                <option value="provider">{t('pageQueries.kindProvider', { defaultValue: 'Data provider' })}</option>
              </select>
            </PropField>
          )}
          {!q.derive && isProvider && canSeeSql && <ProviderQueryEditor query={q} onChange={onChange} />}
          {!q.derive && isChart && (
            <>
              <p className="apb-prop-field__hint">
                {t('widgetEditor.overview.chartHint', {
                  defaultValue:
                    'Built from fields in the editor of the tile that shows it (double-click the tile, or "Edit tile" in its properties); the server writes the SQL.'
                })}
              </p>
              <PropField label={t('pageQueries.chartDescription', { defaultValue: 'Description (read only)' })}>
                <pre className="apb-pq__sample">{JSON.stringify({ chart: q.chart, params: q.params }, null, 2)}</pre>
              </PropField>
            </>
          )}
          {!q.derive && !isProvider && !isChart && !canSeeSql && (
            <p className="apb-prop-field__hint">
              {t('widgetEditor.overview.sqlAdminOnly', { defaultValue: 'Hand-written SQL is shown to administrators only.' })}
            </p>
          )}
          {!q.derive && !isProvider && !isChart && canSeeSql && (
            <>
              <PropField label={t('pageQueries.dataset', { defaultValue: 'Dataset' })}>
                <select value={String(q.datasetId ?? '')} onChange={e => onChange({ datasetId: e.target.value })}>
                  <option value="">{t('pageQueries.selectDataset', { defaultValue: '-- Select dataset --' })}</option>
                  {datasets.map((d: any) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.name} (id {d.id})
                    </option>
                  ))}
                </select>
              </PropField>
              <PropField label="SQL" hint={hasSql ? undefined : t('pageQueries.noSqlHint', { defaultValue: 'Nothing is queried until SQL is entered here.' })}>
                {/* Ace with SQL highlighting, search and line numbers; a plain textarea under jsdom */}
                <SqlCodeEditor
                  value={q.sql || ''}
                  minHeight={160}
                  ariaLabel="SQL"
                  placeholder={t('pageQueries.sqlPlaceholder', { defaultValue: 'e.g. SELECT id, name FROM my_table' })}
                  onChange={sql => onChange({ sql })}
                />
              </PropField>
            </>
          )}
          <PageQueryLoadingFields query={q} onChange={onChange} />
          {/* The derived triggers are not in the document, so they are determined
              here at display time - otherwise the editor shows nothing although
              the query does react to selection/filters. */}
          <p className="apb-prop-note">
            {t('pageQueries.retriggersOn', { defaultValue: 'Runs again on:' })}{' '}
            {q.derive
              ? q.derive.from
              : triggersOf(q).length > 0
                ? triggersOf(q).join(', ')
                : t('pageQueries.nothingFixed', { defaultValue: 'nothing (fixed query)' })}
          </p>
          {Boolean(state?.error) && (
            <p role="alert" className="apb-pq__errorbox">
              {String(state!.error)}
            </p>
          )}
          {rows.length > 0 && (
            <div className="apb-prop-field">
              <span className="apb-prop-field__label">{t('props.common.aggFirstRow', { defaultValue: 'First row' })}</span>
              <pre className="apb-pq__sample">{JSON.stringify(rows[0], null, 2)}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
