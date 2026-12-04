import React from 'react';
import { useTranslation } from 'react-i18next';
import type { PageFilterOption } from '../../chartbuilder/pageFilters';
import { cleanQueryName } from '../../chartbuilder/apply';
import type { Loading, LoadWhen } from '../model/loading';
import { REFRESH_STEPS, clampRefresh, loadWhenOf, withLoadWhen } from '../model/loading';
import { intervalText } from '../model/summary';

interface Props {
  /** fields: rows and refresh live in the chart description; sql / other: on the page query */
  mode: 'fields' | 'sql' | 'other';
  loading: Loading;
  setLoading: (l: Loading) => void;
  /** fields mode: the chart's row limit and refresh (BuilderState) */
  rowLimit?: number;
  setRowLimit?: (n?: number) => void;
  refresh: { from?: string; intervalMs?: number };
  setRefresh: (r: { from?: string; intervalMs?: number }) => void;
  pageFilters: PageFilterOption[];
  queryName: string;
  /** a new chart query may still be named; null = the name is fixed */
  setQueryName?: ((name: string) => void) | null;
  nameTaken?: boolean;
}

/**
 * "Advanced" (defaults usually fit): when the tile's query loads, live update, how many rows, how long it may
 * take - and its technical name. Collapsed; most tiles never need it.
 */
export const AdvancedSection: React.FC<Props> = ({
  mode,
  loading,
  setLoading,
  rowLimit,
  setRowLimit,
  refresh,
  setRefresh,
  pageFilters,
  queryName,
  setQueryName,
  nameTaken
}) => {
  const { t } = useTranslation();
  const when = loadWhenOf(loading);
  const off = t('widgetEditor.advanced.off', { defaultValue: 'off' });
  const steps = [...new Set([...REFRESH_STEPS, refresh.intervalMs || 0])].sort((a, b) => a - b);
  const limit = mode === 'fields' ? rowLimit : loading.limit;
  const setLimit = (n?: number) => (mode === 'fields' ? setRowLimit?.(n) : setLoading({ ...loading, limit: n }));
  return (
    <details className="apb-we-details apb-we-advanced">
      <summary>
        {t('widgetEditor.advanced.title', { defaultValue: 'Advanced' })}{' '}
        <span className="apb-cb-muted">· {t('widgetEditor.advanced.hint', { defaultValue: 'the defaults fit most tiles' })}</span>
      </summary>
      <div className="apb-we-advgrid">
        <label className="apb-cb-field">
          {t('widgetEditor.advanced.when', { defaultValue: 'When to load' })}
          <select value={when} onChange={e => setLoading(withLoadWhen(loading, e.target.value as LoadWhen))}>
            <option value="open">{t('widgetEditor.advanced.whenOpen', { defaultValue: 'when the page opens' })}</option>
            <option value="firstUse">{t('widgetEditor.advanced.whenFirstUse', { defaultValue: 'when the tile is first shown (tabs)' })}</option>
            <option value="manual">{t('widgetEditor.advanced.whenManual', { defaultValue: 'only when asked (button, event)' })}</option>
          </select>
        </label>
        <label className="apb-cb-field">
          {t('widgetEditor.advanced.refresh', { defaultValue: 'Refresh automatically' })}
          <select
            value={refresh.from ? `filter:${refresh.from}` : String(refresh.intervalMs || 0)}
            onChange={e => {
              const v = e.target.value;
              if (v.startsWith('filter:')) setRefresh({ from: v.slice('filter:'.length), intervalMs: undefined });
              else setRefresh({ from: undefined, intervalMs: clampRefresh(Number(v)) });
            }}
          >
            {steps.map(ms => (
              <option key={ms} value={String(ms)}>
                {ms ? t('widgetEditor.advanced.every', { defaultValue: 'every {{interval}}', interval: intervalText(t, ms) }) : off}
              </option>
            ))}
            {pageFilters.map(f => (
              <option key={f.name} value={`filter:${f.name}`}>
                {t('widgetEditor.advanced.viewerChooses', { defaultValue: 'the viewer chooses in "{{filter}}"', filter: f.label })}
              </option>
            ))}
            {refresh.from && !pageFilters.some(f => f.name === refresh.from) && <option value={`filter:${refresh.from}`}>{refresh.from}</option>}
          </select>
        </label>
        <label className="apb-cb-field">
          {t('widgetEditor.advanced.rows', { defaultValue: 'At most rows' })}
          <input
            type="number"
            min={1}
            max={20000}
            value={limit ?? ''}
            placeholder={mode === 'fields' ? '10000' : t('widgetEditor.advanced.serverDefault', { defaultValue: 'server default' })}
            onChange={e => setLimit(e.target.value ? Math.max(1, Math.min(20000, Number(e.target.value) || 1)) : undefined)}
          />
        </label>
        <label className="apb-cb-field">
          {t('widgetEditor.advanced.timeout', { defaultValue: 'Time limit (seconds)' })}
          <input
            type="number"
            min={1}
            value={loading.timeoutMs ? Math.round(loading.timeoutMs / 1000) : ''}
            placeholder={t('widgetEditor.advanced.serverDefault', { defaultValue: 'server default' })}
            onChange={e => setLoading({ ...loading, timeoutMs: e.target.value ? Math.max(1, Number(e.target.value) || 1) * 1000 : undefined })}
          />
        </label>
        {mode === 'sql' && (
          <label className="apb-cb-check apb-we-advgrid__wide">
            <input
              type="checkbox"
              checked={loading.reuseOnSameSqlFilters === true}
              onChange={e => setLoading({ ...loading, reuseOnSameSqlFilters: e.target.checked ? true : undefined })}
            />
            {t('widgetEditor.advanced.reuse', { defaultValue: 'Do not reload when a filter change leaves the SQL the same' })}
          </label>
        )}
        <label className="apb-cb-field apb-we-advgrid__wide">
          {t('widgetEditor.advanced.name', { defaultValue: 'Technical name of the query' })}
          {setQueryName ? (
            <input
              type="text"
              className="apb-prop-mono"
              value={queryName}
              aria-invalid={nameTaken || !queryName}
              onChange={e => setQueryName(cleanQueryName(e.target.value))}
            />
          ) : (
            <code className="apb-we-techname">{queryName || '—'}</code>
          )}
        </label>
        {nameTaken && (
          <p className="apb-cb-error apb-we-advgrid__wide" role="alert">
            {t('chartBuilder.interaction.nameTaken', { defaultValue: 'An SQL query of this page has this name - choose another one.' })}
          </p>
        )}
      </div>
    </details>
  );
};
