import React from 'react';
import { useTranslation } from 'react-i18next';
import { PropField, PropGroup, PropRow, ToggleField } from '../../components/props';
import type { HeaderTime } from '../model';
import { DEFAULT_RANGES, defaultTimeOf, rangesOf } from '../model';
import { rangeText } from '../labels';

const OFFERED = ['15m', '1h', '6h', '24h', '7d', '30d', 'today', 'yesterday', 'thisWeek', 'thisMonth', 'prevMonth'];

/** The time range part of the card: on/off, default, the quick ranges offered, custom from-to, value format. */
export const TimeSettings: React.FC<{ time: HeaderTime | null | undefined; onChange: (time: HeaderTime | null) => void }> = ({ time, onChange }) => {
  const { t } = useTranslation();
  const title = t('pageFilters.settings.time', { defaultValue: 'Time range' });
  if (!time) {
    return (
      <PropGroup title={title}>
        <ToggleField
          label={t('pageFilters.settings.timeOn', { defaultValue: 'The page has a time range' })}
          checked={false}
          onChange={() => onChange({ name: 'range', defaultValue: '24h', ranges: DEFAULT_RANGES })}
        />
      </PropGroup>
    );
  }
  const ranges = rangesOf(time);
  const offered = [...OFFERED, ...ranges.filter(r => !OFFERED.includes(r))];
  const set = (patch: Partial<HeaderTime>) => onChange({ ...time, ...patch });
  const toggleRange = (token: string, on: boolean) => {
    const next = offered.filter(r => (r === token ? on : ranges.includes(r)));
    if (next.length) set({ ranges: next, defaultValue: next.includes(defaultTimeOf(time)) ? time.defaultValue : next[0] });
  };
  const name = time.name;
  return (
    <PropGroup title={title}>
      <ToggleField label={t('pageFilters.settings.timeOn', { defaultValue: 'The page has a time range' })} checked onChange={() => onChange(null)} />
      <PropRow>
        <PropField label={t('pageFilters.settings.default', { defaultValue: 'When the page opens' })}>
          <select value={defaultTimeOf(time)} onChange={e => set({ defaultValue: e.target.value })}>
            {ranges.map(r => (
              <option key={r} value={r}>
                {rangeText(t, r)}
              </option>
            ))}
          </select>
        </PropField>
        <PropField
          label={t('pageFilters.settings.name', { defaultValue: 'Filter name' })}
          hint={t('pageFilters.settings.timeNameHint', { defaultValue: 'Queries read ${filter.{{name}}}, SQL also ${filter.{{name}}.from} / .to', name })}
        >
          <input type="text" value={name} onChange={e => set({ name: e.target.value.replace(/[^A-Za-z0-9_-]/g, '') || 'range' })} />
        </PropField>
      </PropRow>
      <fieldset className="apb-pf-settings__ranges">
        <legend className="apb-prop-field__label">{t('pageFilters.settings.quick', { defaultValue: 'Quick ranges offered' })}</legend>
        {offered.map(r => (
          <label key={r}>
            <input type="checkbox" checked={ranges.includes(r)} onChange={e => toggleRange(r, e.target.checked)} /> {rangeText(t, r)}
          </label>
        ))}
      </fieldset>
      <ToggleField
        label={t('pageFilters.settings.custom', { defaultValue: 'Custom from–to' })}
        checked={time.custom !== false}
        onChange={on => set({ custom: on ? undefined : false })}
      />
      <PropField
        label={t('pageFilters.settings.format', { defaultValue: 'Value for queries' })}
        hint={
          time.format === 'short'
            ? t('pageFilters.settings.formatShortHint', {
                defaultValue: 'Short durations such as 24h (metric windows). Charts built from fields read ${filter.{{name}}.spec}.',
                name
              })
            : t('pageFilters.settings.formatSpecHint', { defaultValue: 'Text such as "last 24 hours" - what charts built from fields read.' })
        }
      >
        <select value={time.format === 'short' ? 'short' : 'spec'} onChange={e => set({ format: e.target.value === 'short' ? 'short' : undefined })}>
          <option value="spec">{t('pageFilters.settings.formatSpec', { defaultValue: 'Range text (last 24 hours)' })}</option>
          <option value="short">{t('pageFilters.settings.formatShort', { defaultValue: 'Short duration (24h)' })}</option>
        </select>
      </PropField>
    </PropGroup>
  );
};

export default TimeSettings;
