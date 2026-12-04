import React from 'react';
import { useTranslation } from 'react-i18next';
import { ListFilter } from 'lucide-react';
import type { ContainerComponent } from '../types';
import { SpecSection } from '../components/props';
import type { FieldItem } from '../components/props';
import { useAppBuilderStore } from '../store';
import { emitSettings, receiveSettings, xFieldOf } from './model';

/**
 * The widget's cross-filter card, shown while the page has cross-filtering on: what it sends (automatic, named fields
 * or nothing) and whether it receives. Fields can be ignored or mapped (page field = own field).
 */
export const CrossFilterSection: React.FC<{
  component: ContainerComponent;
  containerId: string;
  onUpdateComponent: (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => void;
}> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const on = useAppBuilderStore(s => s.settings?.crossFilter === 'on');
  const def = useAppBuilderStore(s => {
    const name = component.properties?.queryName;
    return name ? (s.pageQueries as any)?.[name] : undefined;
  });
  if (!on) return null;
  const props = (component.properties || {}) as Record<string, unknown>;
  const x = xFieldOf(props, def);
  const groups: string[] = def?.kind === 'chart' ? def.chart?.groupBy || [] : props.seriesField ? [String(props.seriesField)] : [];
  const auto = [x, ...groups].filter(Boolean).join(', ');
  const isChartQuery = def?.kind === 'chart';
  const notTaking = isChartQuery && def.chart?.crossFilter !== true;

  const items: FieldItem[] = [
    {
      kind: 'select',
      key: 'crossFilterEmit',
      label: t('crossFilter.widget.emit', { defaultValue: 'A click sends' }),
      fallback: '',
      options: [
        {
          value: '',
          label: auto
            ? t('crossFilter.widget.emitAutoFields', { defaultValue: 'automatically: {{fields}}', fields: auto })
            : t('crossFilter.widget.emitAuto', { defaultValue: 'automatically (x and split of the clicked point)' })
        },
        { value: 'fields', label: t('crossFilter.widget.emitFields', { defaultValue: 'these fields (also a selected table row)' }) },
        { value: 'off', label: t('crossFilter.widget.emitOff', { defaultValue: 'nothing' }) }
      ]
    },
    {
      key: 'crossFilterFields',
      when: v => v.crossFilterEmit === 'fields',
      label: t('crossFilter.widget.fields', { defaultValue: 'Fields (comma separated)' }),
      placeholder: 'customer, country'
    },
    {
      kind: 'select',
      key: 'crossFilterReceive',
      label: t('crossFilter.widget.receive', { defaultValue: 'Is filtered by the page' }),
      fallback: '',
      options: [
        { value: '', label: t('crossFilter.widget.receiveAuto', { defaultValue: 'yes - on fields of the same name' }) },
        { value: 'off', label: t('crossFilter.widget.receiveOff', { defaultValue: 'no' }) }
      ]
    },
    {
      key: 'crossFilterIgnore',
      when: v => v.crossFilterReceive !== 'off',
      label: t('crossFilter.widget.ignore', { defaultValue: 'Ignore these fields' }),
      placeholder: 'zone'
    },
    {
      key: 'crossFilterMap',
      when: v => v.crossFilterReceive !== 'off',
      label: t('crossFilter.widget.map', { defaultValue: 'Other field names (page field = own field)' }),
      placeholder: 'customer_name = customer',
      hint: t('crossFilter.widget.mapHint', { defaultValue: 'For a dataset whose field is named differently.' })
    },
    ...(notTaking
      ? [
          {
            kind: 'note',
            tone: 'warn',
            text: t('crossFilter.widget.notTaking', {
              defaultValue: 'This chart query does not take cross-filters yet - open "Build chart" and apply, or connect all charts in the page settings.'
            })
          } as FieldItem
        ]
      : []),
    ...(!isChartQuery
      ? [
          {
            kind: 'note',
            tone: 'muted',
            text: t('crossFilter.widget.sqlHint', {
              defaultValue: 'SQL reads a cross-filter as ${filter.cf.<field>} (a time bucket: ${filter.cf.<field>.from} / .to).'
            })
          } as FieldItem
        ]
      : [])
  ];
  const emit = emitSettings(props);
  const receive = receiveSettings(props);
  const summary = [
    emit.mode === 'off'
      ? t('crossFilter.widget.summarySendsNothing', { defaultValue: 'sends nothing' })
      : t('crossFilter.widget.summarySends', { defaultValue: 'sends {{fields}}', fields: emit.mode === 'fields' ? emit.fields.join(', ') : auto || '–' }),
    receive.off
      ? t('crossFilter.widget.summaryNotFiltered', { defaultValue: 'not filtered' })
      : t('crossFilter.widget.summaryFiltered', { defaultValue: 'filtered' })
  ].join(' · ');
  return (
    <SpecSection
      id="common.crossfilter"
      icon={<ListFilter />}
      title={t('crossFilter.widget.section', { defaultValue: 'Cross-filter' })}
      items={items}
      component={component}
      containerId={containerId}
      onUpdateComponent={onUpdateComponent}
      summary={summary}
    />
  );
};

export default CrossFilterSection;
