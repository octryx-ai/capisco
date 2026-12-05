import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Lock, Trash2 } from 'lucide-react';
import type { Aggregate, DatasetFields } from '../../../chartquery/types';
import { AGGREGATES } from '../../../chartquery/types';
import type { BuilderMetric, BuilderState } from '../../chartbuilder/state';
import { typeInfo } from '../../chartbuilder/state';
import { aggregatesOf, allowedUse } from '../../chartbuilder/spec';
import { addDatasetMetric, addRowCount, applyFieldUse, moveMetric, removeMetric } from '../../chartbuilder/actions';
import { aggregateLabels } from '../../chartbuilder/texts';
import { Chip, Slot } from './Slot';
import { FieldPicker } from './FieldPicker';
import type { FieldPick } from './FieldPicker';
import { Popover } from './Popover';
import type { TFunc } from '../../../../utils/translateFunction';

/** Formats a metric can carry; the number tiles also offer their own choice under Display. */
export const METRIC_FORMATS = ['', 'integer', 'decimal:2', 'percent', 'percent:2', 'currency:USD', 'currency:EUR', 'duration:ms'];


/** "Amount EUR · Sum" - the label a field metric gets, so legends and table headers read as words. */
export const autoLabel = (t: TFunc, fields: DatasetFields | null, column: string | undefined, aggregate: Aggregate | undefined): string => {
  if (!column) return t('widgetEditor.metric.count', { defaultValue: 'Count' });
  const field = fields?.fields.find(f => f.name === column)?.label || column;
  return `${field} · ${aggregateLabels(t)[aggregate || 'sum']}`;
};

export const formatLabel = (t: TFunc, format: string): string => {
  switch (format) {
    case '':
      return t('widgetEditor.format.auto', { defaultValue: 'as the data' });
    case 'integer':
      return t('widgetEditor.format.integer', { defaultValue: 'whole number' });
    case 'decimal:2':
      return t('widgetEditor.format.decimal2', { defaultValue: 'number, 2 decimals' });
    case 'percent':
      return t('widgetEditor.format.percent', { defaultValue: 'percent (share 0-1)' });
    case 'percent:2':
      return t('widgetEditor.format.percent2', { defaultValue: 'percent, 2 decimals' });
    case 'duration:ms':
      return t('widgetEditor.format.durationMs', { defaultValue: 'duration (from ms)' });
    default:
      return format.startsWith('currency:') ? format.slice('currency:'.length) : format;
  }
};

/** "What to measure": metrics of the dataset, counts, sums ... in the order the tile shows them. */
export const MeasureSlot: React.FC<{ state: BuilderState; setState: (s: BuilderState) => void; fields: DatasetFields | null }> = ({
  state,
  setState,
  fields
}) => {
  const { t } = useTranslation();
  const info = typeInfo(state.type);
  const aggs = aggregateLabels(t);
  const label = t('widgetEditor.slot.measure', { defaultValue: 'What to measure' });

  const name = (m: BuilderMetric): string =>
    m.label?.trim() || (m.metric ? fields?.metrics.find(x => x.name === m.metric)?.label || m.metric : autoLabel(t, fields, m.column, m.aggregate));

  const setMetric = (key: string, patch: Partial<BuilderMetric>) =>
    setState({ ...state, metrics: state.metrics.map(m => (m.key === key ? { ...m, ...patch } : m)) });

  const add = (pick: FieldPick) => {
    if (pick.kind === 'rows') {
      const next = addRowCount(state);
      const m = next.metrics[next.metrics.length - 1];
      setState({ ...next, metrics: next.metrics.map(x => (x.key === m.key ? { ...x, label: autoLabel(t, fields, undefined, 'count') } : x)) });
    } else if (pick.kind === 'metric') {
      setState(addDatasetMetric(state, pick.name));
    } else {
      const field = fields?.fields.find(f => f.name === pick.name);
      if (!field) return;
      const next = applyFieldUse(state, field, 'metric', field.personal ? 'count_distinct' : undefined);
      const m = next.metrics[next.metrics.length - 1];
      if (m && m !== state.metrics[state.metrics.length - 1]) {
        setState({ ...next, metrics: next.metrics.map(x => (x.key === m.key ? { ...x, label: autoLabel(t, fields, x.column, x.aggregate) } : x)) });
      }
    }
  };

  const panel = (m: BuilderMetric, i: number) => (close: () => void) => {
    const field = fields?.fields.find(f => f.name === m.column);
    const offered: Aggregate[] = field ? aggregatesOf(field) : m.column ? AGGREGATES : ['count'];
    return (
      <Popover label={name(m)} onClose={close}>
        {!m.metric && m.column && (
          <label className="apb-cb-field">
            {t('widgetEditor.metric.how', { defaultValue: 'How' })}
            <select
              value={m.aggregate || 'sum'}
              onChange={e => {
                const aggregate = e.target.value as Aggregate;
                // a label the editor wrote follows the aggregate; one typed by hand stays
                const auto = m.label === autoLabel(t, fields, m.column, m.aggregate);
                setMetric(m.key, { aggregate, ...(auto ? { label: autoLabel(t, fields, m.column, aggregate) } : {}) });
              }}
            >
              {offered.map(a => (
                <option key={a} value={a}>
                  {aggs[a]}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="apb-cb-field">
          {t('widgetEditor.metric.label', { defaultValue: 'Name in legend and table' })}
          <input type="text" value={m.label || ''} placeholder={name(m)} onChange={e => setMetric(m.key, { label: e.target.value || undefined })} />
        </label>
        <label className="apb-cb-field">
          {t('widgetEditor.metric.format', { defaultValue: 'Number format' })}
          <select value={m.format || ''} onChange={e => setMetric(m.key, { format: e.target.value || undefined })}>
            {[...new Set([...METRIC_FORMATS, m.format || ''])].map(f => (
              <option key={f} value={f}>
                {formatLabel(t, f)}
              </option>
            ))}
          </select>
        </label>
        <div className="apb-cb-row">
          <button
            type="button"
            className="apb-cb-iconbtn apb-cb-fixed"
            disabled={i === 0}
            onClick={() => setState(moveMetric(state, m.key, -1))}
            aria-label={t('chartBuilder.up', { defaultValue: 'Move up' })}
          >
            <ArrowUp size={14} />
          </button>
          <button
            type="button"
            className="apb-cb-iconbtn apb-cb-fixed"
            disabled={i === state.metrics.length - 1}
            onClick={() => setState(moveMetric(state, m.key, 1))}
            aria-label={t('chartBuilder.down', { defaultValue: 'Move down' })}
          >
            <ArrowDown size={14} />
          </button>
          <span />
          <button
            type="button"
            className="apb-cb-btn apb-cb-btn--small apb-cb-fixed"
            onClick={() => {
              setState(removeMetric(state, m.key));
              close();
            }}
          >
            <Trash2 size={13} aria-hidden="true" /> {t('chartBuilder.remove', { defaultValue: 'Remove' })}
          </button>
        </div>
      </Popover>
    );
  };

  return (
    <Slot
      label={label}
      addLabel={t('widgetEditor.slot.addMeasure', { defaultValue: 'Add something to measure' })}
      picker={
        state.metrics.length < 20
          ? close => <FieldPicker label={label} fields={fields} withMetrics accept={f => allowedUse(f, 'metric')} onPick={add} onClose={close} />
          : null
      }
    >
      {state.metrics.length === 0 && (
        <span className="apb-cb-slot__empty">{t('widgetEditor.slot.measureEmpty', { defaultValue: 'e.g. number of orders, sum of amounts' })}</span>
      )}
      {state.metrics.map((m, i) => {
        const personal = !!fields?.fields.find(f => f.name === m.column)?.personal;
        return (
          <Chip
            key={m.key}
            tone={i < info.metricsMax ? 'metric' : 'muted'}
            label={t('widgetEditor.slot.settingsOf', { defaultValue: 'Settings of {{name}}', name: name(m) })}
            hint={
              i >= info.metricsMax
                ? t('chartBuilder.chart.metricsBeyond', {
                    defaultValue: 'This type shows {{n}} metric(s); the others stay for another type.',
                    n: info.metricsMax
                  })
                : undefined
            }
            text={
              <>
                {name(m)}
                {personal && <Lock size={11} aria-hidden="true" />}
              </>
            }
            panel={panel(m, i)}
          />
        );
      })}
    </Slot>
  );
};
