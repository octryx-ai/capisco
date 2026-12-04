import React from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Settings2 } from 'lucide-react';
import type { DatasetFields } from '../../../chartquery/types';
import type { BuilderState } from '../../chartbuilder/state';
import { typeInfo } from '../../chartbuilder/state';
import type { PageFilterOption } from '../../chartbuilder/pageFilters';
import { AnalysisTab } from '../../chartbuilder/panes/AnalysisTab';
import type { SemanticsView } from '../../chartbuilder/semantics/SemanticsDialog';
import { MeasureSlot } from './MeasureSlot';
import { SeriesSlot, SplitSlot } from './AxisSlots';
import { DatasetSlot, FilterSlot, TimeSlot } from './ScopeSlots';

interface Props {
  state: BuilderState;
  setState: (s: BuilderState) => void;
  fields: DatasetFields | null;
  fieldsLoading: boolean;
  fieldsError: string | null;
  datasets: Array<{ id: string | number; name: string }>;
  pageFilters: PageFilterOption[];
  /** ADMIN: dataset semantics (create a metric, set up the fields) */
  onSemantics?: (view: SemanticsView) => void;
}

/**
 * "By fields", the default way to define a tile: measure, split, colour, dataset, rows and time range, with the rest folded away.
 * Every choice is chart builder state (chartbuilder/state.ts), the description the server builds SQL from.
 */
export const FieldsTab: React.FC<Props> = ({ state, setState, fields, fieldsLoading, fieldsError, datasets, pageFilters, onSemantics }) => {
  const { t } = useTranslation();
  const info = typeInfo(state.type);
  const metricName = (key: string) => state.metrics.find(m => m.key === key)?.label || key;
  const series = state.groupBy.length > 0 || (!!state.x && !state.x.grain);
  const sortOptions = [
    ...(state.x ? [{ value: 'x', label: fields?.fields.find(f => f.name === state.x!.column)?.label || state.x.column }] : []),
    ...state.groupBy.map(g => ({ value: g, label: fields?.fields.find(f => f.name === g)?.label || g })),
    ...state.metrics.map(m => ({ value: m.key, label: metricName(m.key) }))
  ];
  const more = [
    state.sort ? t('widgetEditor.more.sorted', { defaultValue: 'sorted' }) : '',
    state.topN ? t('widgetEditor.slot.topN', { defaultValue: 'top {{n}}', n: state.topN.count }) : '',
    Object.keys(state.analysis).some(k => (state.analysis as any)[k]) ? t('widgetEditor.more.analysis', { defaultValue: 'analysis on' }) : ''
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="apb-we-fields">
      {fieldsLoading && (
        <p className="apb-cb-muted" role="status">
          {t('chartBuilder.fields.loading', { defaultValue: 'Loading fields…' })}
        </p>
      )}
      {fieldsError && (
        <p className="apb-cb-error" role="alert">
          {fieldsError}
        </p>
      )}
      {fields && !fields.chartable && (
        <p className="apb-cb-error" role="alert">
          {fields.reason || t('chartBuilder.fields.notChartable', { defaultValue: 'Charts cannot be built on this dataset.' })}
        </p>
      )}
      <div className="apb-we-slots">
        <MeasureSlot state={state} setState={setState} fields={fields} />
        <SplitSlot state={state} setState={setState} fields={fields} />
        <SeriesSlot state={state} setState={setState} fields={fields} />
      </div>
      <div className="apb-we-slots">
        <DatasetSlot state={state} setState={setState} fields={fields} pageFilters={pageFilters} datasets={datasets} />
        <FilterSlot state={state} setState={setState} fields={fields} pageFilters={pageFilters} />
        <TimeSlot state={state} setState={setState} fields={fields} pageFilters={pageFilters} />
      </div>
      {pageFilters.length === 0 && (
        <p className="apb-cb-muted">
          {t('chartBuilder.data.noPageFilters', { defaultValue: 'This page has no filter bar yet - filters can only take fixed values.' })}
        </p>
      )}
      {onSemantics && state.datasetId && (
        <div
          className="apb-we-adminrow"
          role="group"
          aria-label={t('chartBuilder.semantics.open.group', { defaultValue: 'Dataset semantics (administrators)' })}
        >
          <button type="button" className="apb-cb-btn apb-cb-btn--small apb-cb-btn--ghost" onClick={() => onSemantics({ tab: 'metrics', metric: null })}>
            <Plus size={13} aria-hidden="true" /> {t('chartBuilder.semantics.open.create', { defaultValue: 'Create metric' })}
          </button>
          <button type="button" className="apb-cb-btn apb-cb-btn--small apb-cb-btn--ghost" onClick={() => onSemantics({ tab: 'fields' })}>
            <Settings2 size={13} aria-hidden="true" /> {t('chartBuilder.semantics.open.setup', { defaultValue: 'Set up dataset' })}
          </button>
        </div>
      )}

      <details className="apb-we-details">
        <summary>
          {t('widgetEditor.more.title', { defaultValue: 'Order, top N and analysis' })}
          {more && <span className="apb-cb-muted"> · {more}</span>}
        </summary>
        <div className="apb-we-details__body">
          <div className="apb-cb-row">
            <label className="apb-cb-field">
              {t('chartBuilder.chart.sort', { defaultValue: 'Sort by' })}
              <select
                value={state.sort?.by || ''}
                onChange={e => setState({ ...state, sort: e.target.value ? { by: e.target.value, desc: state.sort?.desc ?? true } : null })}
              >
                <option value="">{t('chartBuilder.chart.sortDefault', { defaultValue: 'default (time, else first metric)' })}</option>
                {sortOptions.map(o => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            {state.sort && (
              <label className="apb-cb-check apb-cb-fixed" style={{ alignSelf: 'flex-end' }}>
                <input type="checkbox" checked={state.sort.desc} onChange={e => setState({ ...state, sort: { ...state.sort!, desc: e.target.checked } })} />
                {t('chartBuilder.chart.desc', { defaultValue: 'descending' })}
              </label>
            )}
          </div>
          {series && info.x !== 'none' && (
            <div className="apb-cb-row">
              <label className="apb-cb-check apb-cb-fixed">
                <input
                  type="checkbox"
                  checked={!!state.topN}
                  onChange={e => setState({ ...state, topN: e.target.checked ? { count: 5, rest: 'other' } : null })}
                />
                {t('widgetEditor.more.topN', { defaultValue: 'Only the largest' })}
              </label>
              {state.topN && (
                <>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    aria-label={t('chartBuilder.chart.topNCount', { defaultValue: 'How many' })}
                    value={state.topN.count}
                    onChange={e => setState({ ...state, topN: { ...state.topN!, count: Number(e.target.value) || 5 } })}
                  />
                  <select
                    aria-label={t('chartBuilder.chart.topNRest', { defaultValue: 'The rest' })}
                    value={state.topN.rest}
                    onChange={e => setState({ ...state, topN: { ...state.topN!, rest: e.target.value as 'other' | 'drop' } })}
                  >
                    <option value="other">{t('chartBuilder.chart.restOther', { defaultValue: 'rest as "Other"' })}</option>
                    <option value="drop">{t('chartBuilder.chart.restDrop', { defaultValue: 'leave the rest out' })}</option>
                  </select>
                </>
              )}
            </div>
          )}
          <AnalysisTab state={state} setState={setState} fields={fields} />
        </div>
      </details>
    </div>
  );
};
