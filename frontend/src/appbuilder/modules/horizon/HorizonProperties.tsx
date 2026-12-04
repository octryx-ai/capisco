import React from 'react';
import { useTranslation } from 'react-i18next';
import { Waves, SlidersHorizontal } from 'lucide-react';
import type { ComponentPropertiesProps } from '../registry';
import { FieldMappingPanel, SpecSection } from '../../components/props';
import type { FieldItem } from '../../components/props';
import { VizInteractionSection } from '../vizkit';
import { chartQueryNote, formatField } from '../vizkit/fields';

/** Horizon: time, series and value columns, layers, baseline and row height. */
export const HorizonProperties: React.FC<ComponentPropertiesProps> = panel => {
  const { t } = useTranslation();
  const { component, containerId, onUpdateComponent } = panel;
  const fields: FieldItem[] = [
    {
      kind: 'row',
      items: [
        { key: 'timeField', label: t('props.timeSeriesTable.timeField', { defaultValue: 'Time column' }), placeholder: 'hour' },
        {
          key: 'seriesField',
          label: t('props.horizon.seriesField', { defaultValue: 'Series column' }),
          placeholder: 'tenant',
          hint: t('props.horizon.seriesFieldHint', { defaultValue: 'One band per value. Empty: every value column is one band.' })
        }
      ]
    },
    {
      kind: 'row',
      items: [{ key: 'valueFields', label: t('props.timeSeriesTable.valueFields', { defaultValue: 'Value column(s)' }), placeholder: 'orders' }, formatField(t)]
    },
    chartQueryNote(t)
  ];
  const display: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          kind: 'select',
          key: 'bands',
          label: t('props.horizon.bands', { defaultValue: 'Layers' }),
          fallback: '3',
          options: [
            { value: '2', label: '2' },
            { value: '3', label: '3' },
            { value: '4', label: '4' }
          ]
        },
        {
          kind: 'select',
          key: 'baseline',
          label: t('props.horizon.baseline', { defaultValue: 'Baseline' }),
          fallback: 'zero',
          options: [
            { value: 'zero', label: t('props.horizon.baselineZero', { defaultValue: 'Zero' }) },
            { value: 'mean', label: t('props.horizon.baselineMean', { defaultValue: 'Mean of the series (deviation)' }) }
          ]
        }
      ]
    },
    {
      kind: 'row',
      items: [
        {
          kind: 'select',
          key: 'scale',
          label: t('props.horizon.scale', { defaultValue: 'Scale' }),
          fallback: 'shared',
          options: [
            { value: 'shared', label: t('props.horizon.scaleShared', { defaultValue: 'Same for all rows (comparable)' }) },
            { value: 'row', label: t('props.horizon.scaleRow', { defaultValue: 'Per row (shape only)' }) }
          ]
        },
        {
          kind: 'select',
          key: 'sort',
          label: t('props.timeSeriesTable.sortBy', { defaultValue: 'Sorted by' }),
          fallback: '',
          options: [
            { value: '', label: t('props.horizon.sortQuery', { defaultValue: 'Query order' }) },
            { value: 'name', label: t('props.timeSeriesTable.sortName', { defaultValue: 'Name' }) },
            { value: 'max', label: t('props.horizon.sortMax', { defaultValue: 'Largest deviation' }) },
            { value: 'last', label: t('props.horizon.sortLast', { defaultValue: 'Last value' }) }
          ]
        }
      ]
    },
    {
      kind: 'row',
      items: [
        { key: 'rowHeight', label: t('props.horizon.rowHeight', { defaultValue: 'Row height (px)' }), placeholder: '28' },
        { key: 'maxSeries', label: t('props.horizon.maxSeries', { defaultValue: 'Series shown' }), placeholder: '40' }
      ]
    }
  ];
  return (
    <FieldMappingPanel
      panel={panel}
      type="horizon"
      icon={<Waves />}
      fields={fields}
      summary={v => [v.timeField, v.seriesField, v.valueFields].filter(Boolean).join(' · ')}
      data={{
        rowLimit: true,
        selectionSource: true,
        labels: {
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          rowLimitHint: t('props.horizon.rowLimitHint', { defaultValue: 'Series × points; 30 tenants over 96 hours are 2880 rows.' })
        }
      }}
    >
      <SpecSection
        id="horizon.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        summary={v =>
          [
            `${v.bands || 3} ${t('props.horizon.bands', { defaultValue: 'Layers' })}`,
            v.baseline === 'mean' ? t('props.horizon.baselineMean', { defaultValue: 'Mean of the series (deviation)' }) : ''
          ]
            .filter(Boolean)
            .join(' · ')
        }
      />
      <VizInteractionSection
        panel={panel}
        type="horizon"
        clickHint={t('props.horizon.clickHint', { defaultValue: "A click sends the time under the pointer as x and the row's series as group." })}
      />
    </FieldMappingPanel>
  );
};

export default HorizonProperties;
