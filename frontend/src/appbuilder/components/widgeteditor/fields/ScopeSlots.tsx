import React from 'react';
import { useTranslation } from 'react-i18next';
import { Lock, Trash2 } from 'lucide-react';
import type { DatasetFields, FilterOp } from '../../../chartquery/types';
import type { BuilderFilter, BuilderState } from '../../chartbuilder/state';
import { RANGES } from '../../chartbuilder/state';
import { filterOpsOf } from '../../chartbuilder/spec';
import { applyFieldUse, setDataset } from '../../chartbuilder/actions';
import { opLabels, rangeLabel } from '../../chartbuilder/texts';
import type { PageFilterOption } from '../../chartbuilder/pageFilters';
import { Chip, Slot } from './Slot';
import { FieldPicker } from './FieldPicker';
import { Popover } from './Popover';
import { timeZoneList } from '../../../../utils/timeZones';

interface Props {
  state: BuilderState;
  setState: (s: BuilderState) => void;
  fields: DatasetFields | null;
  pageFilters: PageFilterOption[];
}

const labelOf = (fields: DatasetFields | null, name: string) => fields?.fields.find(f => f.name === name)?.label || name;
const filterLabel = (pageFilters: PageFilterOption[], name: string) => pageFilters.find(f => f.name === name)?.label || name;

/** A fixed value, or a page filter (the filter bar of the page) - what a filter or the time range is compared with. */
const BindSelect: React.FC<{ value?: string; pageFilters: PageFilterOption[]; onChange: (bind?: string) => void; label: string }> = ({
  value,
  pageFilters,
  onChange,
  label
}) => {
  const { t } = useTranslation();
  const known = !value || pageFilters.some(f => f.name === value);
  return (
    <label className="apb-cb-field">
      {label}
      <select value={value || ''} onChange={e => onChange(e.target.value || undefined)}>
        <option value="">{t('widgetEditor.filter.fixed', { defaultValue: 'a fixed value' })}</option>
        {pageFilters.map(f => (
          <option key={f.name} value={f.name}>
            {t('widgetEditor.filter.pageFilter', { defaultValue: 'the page filter "{{name}}"', name: f.label })}
          </option>
        ))}
        {!known && <option value={value}>{value}</option>}
      </select>
    </label>
  );
};

/** "Dataset": where the fields come from. A different dataset has other fields, so the choice starts over. */
export const DatasetSlot: React.FC<Props & { datasets: Array<{ id: string | number; name: string }> }> = ({ state, setState, datasets }) => {
  const { t } = useTranslation();
  const label = t('widgetEditor.slot.dataset', { defaultValue: 'Dataset' });
  return (
    <div className="apb-we-slot" role="group" aria-label={label}>
      <span className="apb-cb-lbl">{label}</span>
      <select
        className="apb-we-select"
        aria-label={label}
        value={state.datasetId}
        onChange={e => setState(setDataset(state, e.target.value))}
        title={
          state.metrics.length
            ? t('widgetEditor.slot.datasetChange', { defaultValue: 'Another dataset has other fields - the choice starts over.' })
            : undefined
        }
      >
        <option value="">{t('chartBuilder.fields.chooseDataset', { defaultValue: '-- choose dataset --' })}</option>
        {datasets.map(d => (
          <option key={d.id} value={String(d.id)}>
            {d.name}
          </option>
        ))}
        {state.datasetId && !datasets.some(d => String(d.id) === state.datasetId) && <option value={state.datasetId}>{state.datasetId}</option>}
      </select>
    </div>
  );
};

/** "Filters": which rows count - fixed values, or a filter of the page the viewer sets. */
export const FilterSlot: React.FC<Props> = ({ state, setState, fields, pageFilters }) => {
  const { t } = useTranslation();
  const ops = opLabels(t);
  const label = t('widgetEditor.slot.filters', { defaultValue: 'Filters' });
  const setFilter = (key: string, patch: Partial<BuilderFilter>) =>
    setState({ ...state, filters: state.filters.map(f => (f.key === key ? { ...f, ...patch } : f)) });

  const text = (f: BuilderFilter): string => {
    const name = labelOf(fields, f.column);
    if (f.op === 'is null' || f.op === 'is not null') return `${name} ${ops[f.op]}`;
    if (f.bind)
      return t('widgetEditor.filter.fromPage', { defaultValue: '{{field}} (page: {{filter}})', field: name, filter: filterLabel(pageFilters, f.bind) });
    const value =
      f.op === 'in' || f.op === 'not in'
        ? (f.values || []).filter(Boolean).join(', ')
        : f.op === 'between'
          ? `${f.value ?? ''} – ${f.value2 ?? ''}`
          : (f.value ?? '');
    return `${name} ${ops[f.op]} ${value}`.trim();
  };

  return (
    <Slot
      label={label}
      addLabel={t('widgetEditor.slot.addFilter', { defaultValue: 'Add a filter' })}
      picker={close => (
        <FieldPicker
          label={label}
          fields={fields}
          accept={() => true}
          onPick={p => {
            const f = p.kind === 'field' ? fields?.fields.find(x => x.name === p.name) : undefined;
            if (f) setState(applyFieldUse(state, f, 'filter'));
          }}
          onClose={close}
        />
      )}
    >
      {state.filters.length === 0 && <span className="apb-cb-slot__empty">{t('widgetEditor.slot.filtersEmpty', { defaultValue: 'all rows' })}</span>}
      {state.filters.map(f => {
        const field = fields?.fields.find(x => x.name === f.column);
        const allowed: FilterOp[] = field ? filterOpsOf(field) : [f.op];
        const noValue = f.op === 'is null' || f.op === 'is not null';
        return (
          <Chip
            key={f.key}
            text={
              <>
                {text(f)}
                {field?.personal && <Lock size={11} aria-hidden="true" />}
              </>
            }
            label={t('widgetEditor.slot.settingsOf', { defaultValue: 'Settings of {{name}}', name: text(f) })}
            panel={close => (
              <Popover label={labelOf(fields, f.column)} onClose={close}>
                <label className="apb-cb-field">
                  {t('widgetEditor.filter.condition', { defaultValue: 'Condition' })}
                  <select value={f.op} onChange={e => setFilter(f.key, { op: e.target.value as FilterOp })}>
                    {allowed.map(op => (
                      <option key={op} value={op}>
                        {ops[op]}
                      </option>
                    ))}
                  </select>
                </label>
                {!noValue && (
                  <BindSelect
                    value={f.bind}
                    pageFilters={pageFilters}
                    onChange={bind => setFilter(f.key, { bind })}
                    label={t('widgetEditor.filter.compareWith', { defaultValue: 'Compared with' })}
                  />
                )}
                {!noValue && !f.bind && f.op === 'between' && (
                  <div className="apb-cb-row">
                    <input
                      type="text"
                      aria-label={t('chartBuilder.data.from', { defaultValue: 'from' })}
                      value={f.value || ''}
                      onChange={e => setFilter(f.key, { value: e.target.value })}
                    />
                    <input
                      type="text"
                      aria-label={t('chartBuilder.data.to', { defaultValue: 'to' })}
                      value={f.value2 || ''}
                      onChange={e => setFilter(f.key, { value2: e.target.value })}
                    />
                  </div>
                )}
                {!noValue && !f.bind && (f.op === 'in' || f.op === 'not in') && (
                  <input
                    type="text"
                    aria-label={t('chartBuilder.data.values', { defaultValue: 'Values, comma separated' })}
                    placeholder="a, b, c"
                    value={(f.values || []).join(', ')}
                    onChange={e => setFilter(f.key, { values: e.target.value.split(',').map(v => v.trim()) })}
                  />
                )}
                {!noValue && !f.bind && f.op !== 'between' && f.op !== 'in' && f.op !== 'not in' && (
                  <input
                    type="text"
                    aria-label={t('chartBuilder.data.value', { defaultValue: 'Value' })}
                    value={f.value || ''}
                    onChange={e => setFilter(f.key, { value: e.target.value })}
                  />
                )}
                {!noValue && f.bind && (
                  <label className="apb-cb-check">
                    <input type="checkbox" checked={!!f.required} onChange={e => setFilter(f.key, { required: e.target.checked || undefined })} />
                    {t('widgetEditor.filter.required', { defaultValue: 'only show data once the filter is set' })}
                  </label>
                )}
                <button
                  type="button"
                  className="apb-cb-btn apb-cb-btn--small"
                  style={{ alignSelf: 'flex-start' }}
                  onClick={() => {
                    setState({ ...state, filters: state.filters.filter(x => x.key !== f.key) });
                    close();
                  }}
                >
                  <Trash2 size={13} aria-hidden="true" /> {t('chartBuilder.remove', { defaultValue: 'Remove' })}
                </button>
              </Popover>
            )}
          />
        );
      })}
    </Slot>
  );
};

/** "Time range": a relative range (last 30 days), fixed dates, or the page's time filter. */
export const TimeSlot: React.FC<Props> = ({ state, setState, fields, pageFilters }) => {
  const { t } = useTranslation();
  const label = t('widgetEditor.slot.time', { defaultValue: 'Time range' });
  const time = state.time || {};
  const setTime = (patch: Partial<NonNullable<BuilderState['time']>>) => setState({ ...state, time: { ...time, ...patch } });
  const timeFields = (fields?.fields || []).filter(f => f.type === 'time' && !f.personal);
  const rangeKnown = !time.range || RANGES.includes(time.range);
  const text = time.bind
    ? t('widgetEditor.time.fromFilter', { defaultValue: 'from the page filter "{{name}}"', name: filterLabel(pageFilters, time.bind) })
    : time.range
      ? rangeLabel(t, time.range)
      : t('widgetEditor.time.all', { defaultValue: 'all time' });
  const fieldText = time.column ? labelOf(fields, time.column) : '';
  return (
    <Slot label={label}>
      <Chip
        text={
          <>
            {text}
            {fieldText && <span className="apb-we-chip__sub">{fieldText}</span>}
          </>
        }
        label={t('widgetEditor.slot.settingsOf', { defaultValue: 'Settings of {{name}}', name: label })}
        panel={close => (
          <Popover label={label} onClose={close} wide>
            <label className="apb-cb-field">
              {t('widgetEditor.time.range', { defaultValue: 'Range' })}
              <select
                value={rangeKnown ? time.range || '' : '__custom'}
                onChange={e => setTime({ range: e.target.value === '__custom' ? 'between 2026-01-01 and 2026-02-01' : e.target.value || undefined })}
              >
                <option value="">{t('widgetEditor.time.all', { defaultValue: 'all time' })}</option>
                {RANGES.map(r => (
                  <option key={r} value={r}>
                    {rangeLabel(t, r)}
                  </option>
                ))}
                <option value="__custom">{t('chartBuilder.data.rangeCustom', { defaultValue: 'between dates…' })}</option>
              </select>
            </label>
            {!rangeKnown && (
              <label className="apb-cb-field">
                {t('chartBuilder.data.rangeText', { defaultValue: 'Range (between 2026-10-01 and 2026-11-01, end exclusive)' })}
                <input type="text" value={time.range || ''} onChange={e => setTime({ range: e.target.value })} />
              </label>
            )}
            <BindSelect
              value={time.bind}
              pageFilters={pageFilters}
              onChange={bind => setTime({ bind })}
              label={t('widgetEditor.time.viewerPicks', { defaultValue: 'The viewer changes it with' })}
            />
            {time.bind && (
              <p className="apb-cb-muted">
                {t('chartBuilder.data.rangeBindHint', { defaultValue: 'The page filter replaces the range when it has a value, e.g. "last 7 days".' })}
              </p>
            )}
            <div className="apb-cb-row">
              <label className="apb-cb-field">
                {t('widgetEditor.time.field', { defaultValue: 'Time field' })}
                <select value={time.column || ''} onChange={e => setTime({ column: e.target.value || undefined })}>
                  <option value="">
                    {t('widgetEditor.time.fieldDefault', { defaultValue: 'standard ({{name}})', name: labelOf(fields, fields?.defaultTimeColumn || '—') })}
                  </option>
                  {timeFields.map(f => (
                    <option key={f.name} value={f.name}>
                      {f.label || f.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="apb-cb-field">
                {t('chartBuilder.data.timeZone', { defaultValue: 'Time zone' })}
                <select value={state.timeZone} onChange={e => setState({ ...state, timeZone: e.target.value })}>
                  {timeZoneList(state.timeZone).map(z => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                  <option value="">{t('chartBuilder.data.zoneDatabase', { defaultValue: 'as the database' })}</option>
                </select>
              </label>
            </div>
          </Popover>
        )}
      />
    </Slot>
  );
};
