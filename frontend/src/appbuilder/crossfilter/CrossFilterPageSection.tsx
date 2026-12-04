import React from 'react';
import { useTranslation } from 'react-i18next';
import { ListFilter } from 'lucide-react';
import { PropField, PropSection } from '../components/props';
import { useAppBuilderStore } from '../store';
import { emitSettings, pointIntent, templateCrossFields, widgetsOf } from './model';

/** Chart-family widgets: they emit the point event (modules/chart/pointClick, modules/vizkit). */
const CHART_WIDGETS = new Set(['chart', 'calendarheatmap', 'sunburst', 'partition', 'choropleth', 'timeseriestable', 'bullet', 'gantt', 'horizon', 'geomap']);

/**
 * Page settings, card "Cross-Filter": the switch (settings.crossFilter = 'on'), what the page has (tiles that send,
 * queries that are filtered) and one action that connects what was built before the feature existed: chart queries
 * get crossFilter: true, charts whose click opens the rows switch to filtering (Alt+click keeps the rows).
 */
export const CrossFilterPageSection: React.FC<{ settings: Record<string, string>; set: (key: string, value: string | undefined) => void }> = ({
  settings,
  set
}) => {
  const { t } = useTranslation();
  const containers = useAppBuilderStore(s => s.containers);
  const pageQueries = useAppBuilderStore(s => s.pageQueries);
  const on = settings.crossFilter === 'on';
  const widgets = widgetsOf(containers);
  const senders = widgets.filter(
    w => (CHART_WIDGETS.has(w.type) && pointIntent(w.properties, true) === 'crossfilter') || emitSettings(w.properties).mode === 'fields'
  );
  const queries = Object.values(pageQueries || {}) as any[];
  const receivers = queries.filter(
    q =>
      (q.kind === 'chart' && q.chart?.crossFilter === true) ||
      (q.kind !== 'chart' && templateCrossFields(q.kind === 'provider' ? Object.values(q.params || {}).join('\n') : String(q.sql || '')).length > 0)
  );
  const unlinked = queries.filter(q => q.kind === 'chart' && q.chart && q.chart.crossFilter !== true);
  // only top-level tiles: updateComponent addresses container + component
  const drilling = (containers || []).flatMap((c: any) =>
    (c.components || [])
      .filter((w: any) => CHART_WIDGETS.has(w.type) && w.properties?.pointClick === 'drill' && emitSettings(w.properties).mode !== 'off')
      .map((w: any) => ({ containerId: c.id, id: w.id }))
  );

  const connect = () => {
    const store = useAppBuilderStore.getState();
    if (unlinked.length) {
      store.setPageQueries(
        queries.map(q => (q.kind === 'chart' && q.chart && q.chart.crossFilter !== true ? { ...q, chart: { ...q.chart, crossFilter: true } } : q))
      );
    }
    drilling.forEach((d, i) =>
      store.updateComponent(d.containerId, d.id, (w: any) => ({ ...w, properties: { ...(w.properties || {}), pointClick: 'crossfilter' } }), {
        pushToHistory: i === 0
      })
    );
  };

  return (
    <PropSection
      id="settings.crossfilter"
      icon={<ListFilter />}
      title={t('crossFilter.settings.section', { defaultValue: 'Cross-filter' })}
      summary={
        on
          ? t('crossFilter.settings.summaryOn', {
              defaultValue: 'On · {{senders}} send, {{receivers}} filtered',
              senders: senders.length,
              receivers: receivers.length
            })
          : t('crossFilter.settings.off', { defaultValue: 'Off' })
      }
    >
      <PropField
        label={t('crossFilter.settings.enable', { defaultValue: 'Clicking a value filters the other tiles' })}
        hint={t('crossFilter.settings.hint', {
          defaultValue:
            'A click on a bar, slice or point sets a page filter cf.<field>; a strip under the page header shows it and removes it. Alt + click shows the rows behind a point.'
        })}
      >
        <select value={on ? 'on' : ''} onChange={e => set('crossFilter', e.target.value || undefined)}>
          <option value="">{t('crossFilter.settings.off', { defaultValue: 'Off' })}</option>
          <option value="on">{t('crossFilter.settings.on', { defaultValue: 'On' })}</option>
        </select>
      </PropField>
      {on && (
        <>
          <p className="apb-prop-field__hint" role="status">
            {t('crossFilter.settings.overview', {
              defaultValue: '{{senders}} tiles send, {{receivers}} queries are filtered.',
              senders: senders.length,
              receivers: receivers.length
            })}
          </p>
          {(unlinked.length > 0 || drilling.length > 0) && (
            <>
              <p className="apb-prop-field__hint">
                {[
                  unlinked.length
                    ? t('crossFilter.settings.unlinked', { defaultValue: '{{n}} chart queries do not take cross-filters yet.', n: unlinked.length })
                    : '',
                  drilling.length ? t('crossFilter.settings.drilling', { defaultValue: '{{n}} charts open the rows on a click.', n: drilling.length }) : ''
                ]
                  .filter(Boolean)
                  .join(' ')}
              </p>
              <button type="button" className="apb-prop-button" onClick={connect}>
                {t('crossFilter.settings.connect', { defaultValue: 'Connect them (Alt+click keeps the rows)' })}
              </button>
            </>
          )}
        </>
      )}
    </PropSection>
  );
};

export default CrossFilterPageSection;
