import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  AreaChart,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Filter,
  Gauge,
  Grid,
  Hash,
  Layers,
  LayoutGrid,
  LineChart,
  Lock,
  Map as MapIcon,
  PieChart,
  ScatterChart,
  Table2,
  Trash2,
  Workflow,
  CalendarDays,
  Sun,
  Columns,
  Globe2,
  TableProperties,
  Target,
  GanttChart,
  Waves,
  Spline,
  Hexagon,
  Puzzle
} from 'lucide-react';
import type { Aggregate, DatasetFields, Grain } from '../../../chartquery/types';
import { AGGREGATES, GRAINS } from '../../../chartquery/types';
import type { BuilderMetric, BuilderState, BuilderTypeId } from '../state';
import { TYPES, typeInfo } from '../state';
import { aggregatesOf, allowedUse } from '../spec';
import { addDatasetMetric, applyFieldUse, moveMetric, removeMetric, setType } from '../actions';
import type { DragPayload } from '../actions';
import { aggregateLabels, grainLabels, rangeLabel, typeLabels } from '../texts';
import { DropSlot, FieldSelect, fieldLabel } from './controls';
import { AnalysisTab } from './AnalysisTab';
import { AxesTab } from './AxesTab';

export type ChartTab = 'data' | 'analysis' | 'axes';

/** One icon per chart type (also the widget editor's type gallery). */
export const TYPE_ICONS: Record<BuilderTypeId, React.ReactNode> = {
  line: <LineChart size={16} />,
  bar: <BarChart3 size={16} />,
  barStacked: <Layers size={16} />,
  area: <AreaChart size={16} />,
  pie: <PieChart size={16} />,
  bignumber: <Hash size={16} />,
  stat: <Gauge size={16} />,
  table: <Table2 size={16} />,
  heatmap: <Grid size={16} />,
  scatter: <ScatterChart size={16} />,
  funnel: <Filter size={16} />,
  treemap: <LayoutGrid size={16} />,
  sankey: <Workflow size={16} />,
  geomap: <MapIcon size={16} />,
  calendarheatmap: <CalendarDays size={16} />,
  sunburst: <Sun size={16} />,
  partition: <Columns size={16} />,
  choropleth: <Globe2 size={16} />,
  timeseriestable: <TableProperties size={16} />,
  bullet: <Target size={16} />,
  gantt: <GanttChart size={16} />,
  horizon: <Waves size={16} />,
  flowmap: <Spline size={16} />,
  densitymap: <Hexagon size={16} />,
  regionmap: <Puzzle size={16} />
};

/** Default answer column format hints the server knows. */
const FORMATS = ['', 'integer', 'decimal:2', 'percent', 'currency:USD', 'currency:EUR', 'duration:ms'];

interface Props {
  state: BuilderState;
  setState: (next: BuilderState) => void;
  fields: DatasetFields | null;
  tab: ChartTab;
  setTab: (tab: ChartTab) => void;
  widgetType: string;
}

/**
 * Step 2 "Chart": the chart type (switching keeps every field) and its data - x axis with time grain, metrics with
 * aggregate, label and format, split with top N - then analysis and axes.
 */
export const ChartStep: React.FC<Props> = ({ state, setState, fields, tab, setTab, widgetType }) => {
  const { t } = useTranslation();
  const types = typeLabels(t);
  const aggs = aggregateLabels(t);
  const grains = grainLabels(t);
  const info = typeInfo(state.type);
  const xField = fields?.fields.find(f => f.name === state.x?.column);
  const fieldBy = (name?: string) => fields?.fields.find(f => f.name === name);
  const setMetric = (key: string, patch: Partial<BuilderMetric>) =>
    setState({ ...state, metrics: state.metrics.map(m => (m.key === key ? { ...m, ...patch } : m)) });
  const dropOn = (use: 'x' | 'metric' | 'group') => (p: DragPayload) => {
    if (p.kind === 'metric') {
      if (use === 'metric') setState(addDatasetMetric(state, p.name));
      return;
    }
    const f = fieldBy(p.name);
    if (f) setState(applyFieldUse(state, f, use));
  };
  const tabs: Array<{ id: ChartTab; label: string }> = [
    { id: 'data', label: t('chartBuilder.tab.data', { defaultValue: 'Data' }) },
    { id: 'analysis', label: t('chartBuilder.tab.analysis', { defaultValue: 'Analysis' }) },
    { id: 'axes', label: t('chartBuilder.tab.axes', { defaultValue: 'Axes' }) }
  ];
  const metricName = (m: BuilderMetric) =>
    m.metric
      ? fields?.metrics.find(x => x.name === m.metric)?.label || m.metric
      : m.column
        ? fieldLabel(fields, m.column)
        : t('chartBuilder.fields.rowCount', { defaultValue: 'Number of rows' });

  return (
    <>
      <p className="apb-cb-lbl" id="apb-cb-types-label">
        {t('chartBuilder.chart.type', { defaultValue: 'Chart type' })}
      </p>
      <div className="apb-cb-types" role="group" aria-labelledby="apb-cb-types-label">
        {TYPES.map(type => (
          <button
            key={type.id}
            type="button"
            aria-pressed={state.type === type.id}
            onClick={() => setState(setType(state, type.id))}
            title={
              type.widget !== widgetType
                ? t('chartBuilder.chart.changesWidget', { defaultValue: 'Changes the widget to: {{type}}', type: types[type.id] })
                : types[type.id]
            }
          >
            {TYPE_ICONS[type.id]}
            <span>{types[type.id]}</span>
          </button>
        ))}
      </div>
      {info.widget !== widgetType && (
        <p className="apb-cb-muted">
          {t('chartBuilder.chart.widgetChange', { defaultValue: 'On apply the widget becomes a "{{type}}" widget.', type: types[state.type] })}
        </p>
      )}

      <div className="apb-cb-tabs" role="tablist">
        {tabs.map(x => (
          <button
            key={x.id}
            type="button"
            role="tab"
            aria-selected={tab === x.id}
            id={`apb-cb-tab-${x.id}`}
            aria-controls={`apb-cb-tabpanel-${x.id}`}
            onClick={() => setTab(x.id)}
          >
            {x.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`apb-cb-tabpanel-${tab}`} aria-labelledby={`apb-cb-tab-${tab}`} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {tab === 'data' && (
          <>
            {info.x !== 'none' ? (
              <>
                <p className="apb-cb-lbl">{t('chartBuilder.chart.x', { defaultValue: 'X axis' })}</p>
                <DropSlot label={t('chartBuilder.chart.x', { defaultValue: 'X axis' })} onDrop={dropOn('x')}>
                  <div className="apb-cb-row">
                    <FieldSelect
                      fields={fields}
                      value={state.x?.column || ''}
                      label={t('chartBuilder.chart.x', { defaultValue: 'X axis' })}
                      accept={f => allowedUse(f, 'x') && (info.timeX || f.type !== 'time')}
                      empty={info.x === 'optional' ? t('chartBuilder.chart.noX', { defaultValue: '— none —' }) : '—'}
                      onChange={name => {
                        const f = fieldBy(name);
                        setState(f ? applyFieldUse(state, f, 'x') : { ...state, x: null });
                      }}
                    />
                    {xField?.type === 'time' && (
                      <select
                        aria-label={t('chartBuilder.chart.grain', { defaultValue: 'Time grain' })}
                        value={state.x?.grain || 'day'}
                        onChange={e => setState({ ...state, x: { column: state.x!.column, grain: e.target.value as Grain } })}
                      >
                        {(fields?.capabilities?.grains || GRAINS).map(g => (
                          <option key={g} value={g}>
                            {grains[g]}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </DropSlot>
              </>
            ) : (
              <p className="apb-cb-muted">{t('chartBuilder.chart.noXType', { defaultValue: 'This type shows one value - no x axis.' })}</p>
            )}

            <p className="apb-cb-lbl">{t('chartBuilder.chart.metrics', { defaultValue: 'Metrics' })}</p>
            <DropSlot label={t('chartBuilder.chart.metrics', { defaultValue: 'Metrics' })} onDrop={dropOn('metric')}>
              {state.metrics.length === 0 && (
                <span className="apb-cb-slot__empty">{t('chartBuilder.chart.noMetrics', { defaultValue: 'Drop a metric or a field here.' })}</span>
              )}
              {state.metrics.map((m, i) => {
                const field = fieldBy(m.column);
                const offered: Aggregate[] = field ? aggregatesOf(field) : m.column ? AGGREGATES : ['count'];
                const beyond = i >= info.metricsMax;
                return (
                  <div key={m.key} className="apb-cb-metric" style={beyond ? { opacity: 0.55 } : undefined}>
                    <div className="apb-cb-item">
                      <span className="apb-cb-tag apb-cb-tag--metric" style={{ flex: 1 }}>
                        {metricName(m)}
                      </span>
                      {field?.personal && (
                        <span className="apb-cb-personal">
                          <Lock size={12} aria-label={t('chartBuilder.fields.personal', { defaultValue: 'personal data' })} />
                        </span>
                      )}
                      <button
                        type="button"
                        className="apb-cb-iconbtn"
                        disabled={i === 0}
                        onClick={() => setState(moveMetric(state, m.key, -1))}
                        aria-label={t('chartBuilder.up', { defaultValue: 'Move up' })}
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className="apb-cb-iconbtn"
                        disabled={i === state.metrics.length - 1}
                        onClick={() => setState(moveMetric(state, m.key, 1))}
                        aria-label={t('chartBuilder.down', { defaultValue: 'Move down' })}
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        className="apb-cb-iconbtn"
                        onClick={() => setState(removeMetric(state, m.key))}
                        aria-label={t('chartBuilder.remove', { defaultValue: 'Remove' })}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <div className="apb-cb-row">
                      {!m.metric && (
                        <select
                          aria-label={t('chartBuilder.chart.aggregate', { defaultValue: 'Aggregate' })}
                          value={m.aggregate || 'sum'}
                          onChange={e => setMetric(m.key, { aggregate: e.target.value as Aggregate })}
                        >
                          {offered.map(a => (
                            <option key={a} value={a}>
                              {aggs[a]}
                            </option>
                          ))}
                        </select>
                      )}
                      <select
                        aria-label={t('chartBuilder.chart.format', { defaultValue: 'Number format' })}
                        value={m.format || ''}
                        onChange={e => setMetric(m.key, { format: e.target.value || undefined })}
                      >
                        {FORMATS.map(f => (
                          <option key={f} value={f}>
                            {f || t('chartBuilder.chart.formatDefault', { defaultValue: 'format: default' })}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      aria-label={t('chartBuilder.chart.metricLabel', { defaultValue: 'Label' })}
                      placeholder={t('chartBuilder.chart.metricLabel', { defaultValue: 'Label' })}
                      value={m.label || ''}
                      onChange={e => setMetric(m.key, { label: e.target.value || undefined })}
                    />
                  </div>
                );
              })}
              {state.metrics.length > info.metricsMax && (
                <span className="apb-cb-muted">
                  {t('chartBuilder.chart.metricsBeyond', {
                    defaultValue: 'This type shows {{n}} metric(s); the others stay for another type.',
                    n: info.metricsMax
                  })}
                </span>
              )}
            </DropSlot>

            {info.groupsMax > 0 && (
              <>
                <p className="apb-cb-lbl">{t('chartBuilder.chart.group', { defaultValue: 'Split by' })}</p>
                <DropSlot label={t('chartBuilder.chart.group', { defaultValue: 'Split by' })} onDrop={dropOn('group')}>
                  {state.groupBy.map((g, i) => (
                    <div key={g} className="apb-cb-item" style={i >= info.groupsMax ? { opacity: 0.55 } : undefined}>
                      <span className="apb-cb-tag" style={{ flex: 1 }}>
                        {fieldLabel(fields, g)}
                      </span>
                      <button
                        type="button"
                        className="apb-cb-iconbtn"
                        onClick={() => setState({ ...state, groupBy: state.groupBy.filter(x => x !== g) })}
                        aria-label={t('chartBuilder.remove', { defaultValue: 'Remove' })}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                  {state.groupBy.length < info.groupsMax && (
                    <FieldSelect
                      fields={fields}
                      value=""
                      label={t('chartBuilder.chart.addGroup', { defaultValue: 'Add a split' })}
                      empty={t('chartBuilder.chart.addGroup', { defaultValue: 'Add a split' })}
                      accept={f => allowedUse(f, 'group') && f.name !== state.x?.column && !state.groupBy.includes(f.name)}
                      onChange={name => {
                        const f = fieldBy(name);
                        if (f) setState(applyFieldUse(state, f, 'group'));
                      }}
                    />
                  )}
                </DropSlot>
              </>
            )}

            {(state.groupBy.length > 0 || (state.x && xField?.type !== 'time')) && info.x !== 'none' && (
              <div className="apb-cb-row">
                <label className="apb-cb-check apb-cb-fixed">
                  <input
                    type="checkbox"
                    checked={!!state.topN}
                    onChange={e => setState({ ...state, topN: e.target.checked ? { count: 5, rest: 'other' } : null })}
                  />
                  {t('chartBuilder.chart.topN', { defaultValue: 'Top' })}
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
            {state.topN?.rest === 'other' && (
              <input
                type="text"
                aria-label={t('chartBuilder.chart.otherLabel', { defaultValue: 'Name of the rest' })}
                placeholder={t('chartBuilder.chart.otherLabelPlaceholder', { defaultValue: 'Other' })}
                value={state.topN.otherLabel || ''}
                onChange={e => setState({ ...state, topN: { ...state.topN!, otherLabel: e.target.value || undefined } })}
              />
            )}

            <div className="apb-cb-row">
              <label className="apb-cb-field">
                {t('chartBuilder.chart.sort', { defaultValue: 'Sort by' })}
                <select
                  value={state.sort?.by || ''}
                  onChange={e => setState({ ...state, sort: e.target.value ? { by: e.target.value, desc: state.sort?.desc ?? true } : null })}
                >
                  <option value="">{t('chartBuilder.chart.sortDefault', { defaultValue: 'default (time, else first metric)' })}</option>
                  {state.x && <option value="x">{fieldLabel(fields, state.x.column)}</option>}
                  {state.groupBy.map(g => (
                    <option key={g} value={g}>
                      {fieldLabel(fields, g)}
                    </option>
                  ))}
                  {state.metrics.map(m => (
                    <option key={m.key} value={m.key}>
                      {m.label || metricName(m)}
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

            {(state.filters.length > 0 || state.time?.range || state.time?.bind) && (
              <div className="apb-cb-chips" aria-label={t('chartBuilder.data.filters', { defaultValue: 'Filters' })}>
                {state.time?.range && <span className="apb-cb-chip">{rangeLabel(t, state.time.range)}</span>}
                {state.time?.bind && <span className="apb-cb-chip">⇢ {state.time.bind}</span>}
                {state.filters
                  .filter(f => f.column)
                  .map(f => (
                    <span key={f.key} className="apb-cb-chip">
                      {fieldLabel(fields, f.column)} {f.op} {f.bind ? `⇢ ${f.bind}` : f.values?.join(', ') || f.value || ''}
                    </span>
                  ))}
              </div>
            )}
          </>
        )}
        {tab === 'analysis' && <AnalysisTab state={state} setState={setState} fields={fields} />}
        {tab === 'axes' && <AxesTab state={state} setState={setState} fields={fields} />}
      </div>
    </>
  );
};
