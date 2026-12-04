import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpToLine, CalendarRange } from 'lucide-react';
import { JsonListEditor, PropGroup, PropSection, ToggleField } from '../components/props';
import { FilterEntryChoices } from '../modules/filterbar/properties/FilterEntryChoices';
import { useAppBuilderStore } from '../store';
import { resolveI18n } from '../utils/textResolve';
import type { HeaderFilter, PageFiltersDef } from './model';
import { DEFAULT_LIVE, DEFAULT_RANGES, defaultTimeOf, parsePageFilters, storedPageFilters } from './model';
import { rangeText } from './labels';
import { pageBarsOf } from './convert';
import { moveFilterBarsToHeader, savePageFilters } from './actions';
import { TimeSettings } from './settings/TimeSettings';
import { LiveSettings } from './settings/LiveSettings';
import './pageFilters.css';

/**
 * Page settings, card "Time range & filters": the page-level definition the header strip renders. A page without it
 * gets one click to start (time range 24 h, auto refresh off) - or, when it still has a filter bar, one click that
 * moves the bar into the header with every ${filter.x} and refreshFrom left as it was.
 */
export const PageFiltersSection: React.FC = () => {
  const { t } = useTranslation();
  const raw = useAppBuilderStore(s => (s.settings as any)?.pageFilters);
  const containers = useAppBuilderStore(s => s.containers);
  const queryNames = useAppBuilderStore(s => Object.keys(s.pageQueries || {}));
  const stored = storedPageFilters({ pageFilters: raw });
  const def = parsePageFilters({ pageFilters: raw });
  const bars = pageBarsOf(containers);
  const save = (patch: Partial<PageFiltersDef>) => {
    const next: PageFiltersDef = { ...(stored || {}), ...patch };
    if (!next.time) delete next.time;
    if (!next.live) delete next.live;
    savePageFilters(next.time || next.live || (Array.isArray(next.filters) && next.filters.length) ? next : null);
  };
  const rows = Array.isArray(stored?.filters) ? stored!.filters : def?.filters || [];

  const summary = def
    ? [
        def.time ? rangeText(t, defaultTimeOf(def.time)) : '',
        def.live ? t('pageFilters.settings.live', { defaultValue: 'Auto refresh' }) : '',
        def.filters?.length ? t('pageFilters.settings.filterCount', { defaultValue: '{{count}} filters', count: def.filters.length }) : ''
      ]
        .filter(Boolean)
        .join(' · ')
    : t('crossFilter.settings.off', { defaultValue: 'Off' });

  return (
    <PropSection
      id="settings.pagefilters"
      icon={<CalendarRange />}
      title={t('pageFilters.settings.section', { defaultValue: 'Time range & filters' })}
      summary={summary}
    >
      <p className="apb-prop-note">
        {t('pageFilters.settings.intro', {
          defaultValue:
            'Shown at the top of the page: filters on the left, the time range on the right. New tiles follow them by themselves; queries read them as ${filter.<name>}.'
        })}
      </p>
      {bars.length > 0 && (
        <div className="apb-pf-settings__convert">
          <p className="apb-prop-note">
            {t('pageFilters.convert.hint', {
              defaultValue: 'This page has {{n}} filter bar(s). Moving them keeps every filter name, so all queries and live updates keep working.',
              n: bars.length
            })}
          </p>
          <button type="button" className="apb-prop-button" onClick={moveFilterBarsToHeader}>
            <ArrowUpToLine size={13} aria-hidden="true" /> {t('pageFilters.convert.button', { defaultValue: 'Move into the page header' })}
          </button>
        </div>
      )}
      {!stored && (
        <button
          type="button"
          className="apb-prop-button"
          onClick={() =>
            savePageFilters({
              time: { name: 'range', defaultValue: '24h', ranges: DEFAULT_RANGES },
              live: { name: 'live', defaultValue: 'off', options: DEFAULT_LIVE },
              filters: []
            })
          }
        >
          {t('pageFilters.settings.start', { defaultValue: 'Add time range & filters to this page' })}
        </button>
      )}
      {stored && (
        <>
          <TimeSettings time={def?.time} onChange={time => save({ time })} />
          <LiveSettings live={def?.live} onChange={live => save({ live })} />
          <PropGroup title={t('pageFilters.settings.filters', { defaultValue: 'Filters' })}>
            <JsonListEditor
              label={t('pageFilters.settings.filters', { defaultValue: 'Filters' })}
              value={rows}
              onChange={json => {
                try {
                  save({ filters: JSON.parse(json) as HeaderFilter[] });
                } catch {
                  /* the editor keeps unreadable text itself */
                }
              }}
              hint={t('props.filterbar.publishHint', { defaultValue: 'Each filter publishes ${filter.<name>} for the queries of the other widgets.' })}
              newRow={() => ({ name: '', label: '', type: 'select' })}
              rowsOpen={false}
              rowTitle={row => resolveI18n(String(row.label || ''), t) || String(row.name || '')}
              columns={[
                { key: 'name', label: t('props.panel.colName', { defaultValue: 'Name' }), placeholder: 'tenant', omitEmpty: true },
                { key: 'label', label: t('props.panel.colLabel', { defaultValue: 'Label' }), omitEmpty: true },
                {
                  key: 'type',
                  label: t('props.panel.colType', { defaultValue: 'Type' }),
                  type: 'select',
                  options: [
                    { value: 'select', label: t('props.filterbar.typeSelection', { defaultValue: 'Selection' }) },
                    { value: 'text', label: t('props.common.typeText', { defaultValue: 'Text' }) },
                    { value: 'number', label: t('props.common.typeNumber', { defaultValue: 'Number' }) },
                    { value: 'date', label: t('props.common.typeDate', { defaultValue: 'Date' }) }
                  ]
                },
                {
                  key: 'optionsSource',
                  label: t('props.filterbar.optionsSource', { defaultValue: 'Options from' }),
                  type: 'select',
                  omitEmpty: true,
                  hidden: row => row.type !== 'select',
                  options: [
                    { value: '', label: t('props.filterbar.optionsFromList', { defaultValue: 'Options from the list below' }) },
                    { value: 'tenants', label: t('props.filterbar.optionsTenants', { defaultValue: 'Tenants the user may see' }) }
                  ]
                },
                {
                  key: 'optionsQuery',
                  label: t('pageFilters.settings.optionsQuery', { defaultValue: 'Options from a page query' }),
                  type: 'select',
                  omitEmpty: true,
                  hidden: row => row.type !== 'select' || row.optionsSource === 'tenants',
                  options: [{ value: '', label: t('props.panel.none', { defaultValue: 'None' }) }, ...queryNames.map(n => ({ value: n, label: n }))]
                },
                {
                  key: 'required',
                  label: t('props.filterbar.selectionRequired', { defaultValue: 'Selection required' }),
                  type: 'checkbox',
                  hidden: row => row.type !== 'select'
                }
              ]}
              renderRowExtras={(row, _i, update) => <FilterEntryChoices row={row} update={update} />}
            />
          </PropGroup>
          <ToggleField
            label={t('pageFilters.settings.applyButton', { defaultValue: 'Changes wait for an "Apply" button' })}
            hint={t('pageFilters.settings.applyHint', { defaultValue: 'Off: a selection applies at once, a text on Enter.' })}
            checked={stored.applyButton === true}
            onChange={on => save({ applyButton: on || undefined })}
          />
          <button type="button" className="apb-prop-button apb-prop-button--danger" onClick={() => savePageFilters(null)}>
            {t('pageFilters.settings.remove', { defaultValue: 'Remove time range & filters from the page' })}
          </button>
        </>
      )}
    </PropSection>
  );
};

export default PageFiltersSection;
