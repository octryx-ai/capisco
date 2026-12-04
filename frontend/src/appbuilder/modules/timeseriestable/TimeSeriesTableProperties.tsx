import React from 'react';
import { useTranslation } from 'react-i18next';
import { TableProperties, SlidersHorizontal } from 'lucide-react';
import type { ComponentPropertiesProps } from '../registry';
import { FieldMappingPanel, SpecSection } from '../../components/props';
import type { FieldItem } from '../../components/props';
import { VizInteractionSection } from '../vizkit';
import { aggField, chartQueryNote, formatField } from '../vizkit/fields';

/** Time-series table: entity, time and value columns, the comparison and the change colouring. */
export const TimeSeriesTableProperties: React.FC<ComponentPropertiesProps> = panel => {
  const { t } = useTranslation();
  const { component, containerId, onUpdateComponent } = panel;
  const fields: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          key: 'entityField',
          label: t('props.timeSeriesTable.entityField', { defaultValue: 'Row column (entity)' }),
          placeholder: 'store',
          hint: t('props.timeSeriesTable.entityFieldHint', { defaultValue: 'One table row per value. Empty: every value column is one row.' })
        },
        { key: 'timeField', label: t('props.timeSeriesTable.timeField', { defaultValue: 'Time column' }), placeholder: 'day' }
      ]
    },
    {
      key: 'valueFields',
      label: t('props.timeSeriesTable.valueFields', { defaultValue: 'Value column(s)' }),
      placeholder: 'returns',
      hint: t('props.timeSeriesTable.valueFieldsHint', { defaultValue: 'With a row column the first one counts; without, each column is a row.' })
    },
    { kind: 'row', items: [aggField(t), formatField(t)] },
    chartQueryNote(t)
  ];
  const display: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          kind: 'select',
          key: 'compare',
          label: t('props.timeSeriesTable.compare', { defaultValue: 'Compare with' }),
          fallback: '',
          options: [
            { value: '', label: t('props.timeSeriesTable.compareAuto', { defaultValue: 'Automatic (comparison column, else previous point)' }) },
            { value: 'previous', label: t('props.timeSeriesTable.comparePrevious', { defaultValue: 'Previous point' }) },
            { value: 'first', label: t('props.timeSeriesTable.compareFirst', { defaultValue: 'First point of the range' }) },
            { value: 'column', label: t('props.timeSeriesTable.compareColumn', { defaultValue: 'Comparison column' }) }
          ]
        },
        {
          key: 'compareField',
          when: v => v.compare === 'column',
          label: t('props.timeSeriesTable.compareField', { defaultValue: 'Comparison column' }),
          placeholder: 'returns__prev_1w'
        }
      ]
    },
    {
      kind: 'row',
      items: [
        {
          kind: 'select',
          key: 'changeAs',
          label: t('props.timeSeriesTable.changeAs', { defaultValue: 'Change as' }),
          fallback: 'percent',
          options: [
            { value: 'percent', label: t('props.timeSeriesTable.changePercent', { defaultValue: 'Percent' }) },
            { value: 'absolute', label: t('props.timeSeriesTable.changeAbsolute', { defaultValue: 'Difference' }) }
          ]
        },
        {
          kind: 'select',
          key: 'colorRule',
          label: t('props.timeSeriesTable.colorRule', { defaultValue: 'Colour of the change' }),
          fallback: 'none',
          options: [
            { value: 'none', label: t('props.timeSeriesTable.colorNone', { defaultValue: 'Neutral' }) },
            { value: 'upBad', label: t('props.timeSeriesTable.colorUpBad', { defaultValue: 'Increase is bad (red)' }) },
            { value: 'upGood', label: t('props.timeSeriesTable.colorUpGood', { defaultValue: 'Increase is good (green)' }) }
          ]
        }
      ]
    },
    {
      kind: 'row',
      items: [
        { key: 'alertAbove', label: t('props.timeSeriesTable.alertAbove', { defaultValue: 'Alert above (current value)' }), placeholder: '100' },
        { key: 'maxRows', label: t('props.timeSeriesTable.maxRows', { defaultValue: 'Rows shown' }), placeholder: '50' }
      ]
    },
    {
      kind: 'row',
      items: [
        {
          kind: 'select',
          key: 'sortBy',
          label: t('props.timeSeriesTable.sortBy', { defaultValue: 'Sorted by' }),
          fallback: 'current',
          options: [
            { value: 'current', label: t('widget.timeSeriesTable.current', { defaultValue: 'Current' }) },
            { value: 'changePct', label: t('widget.timeSeriesTable.changePct', { defaultValue: 'Change %' }) },
            { value: 'change', label: t('widget.timeSeriesTable.change', { defaultValue: 'Change' }) },
            { value: 'label', label: t('props.timeSeriesTable.sortName', { defaultValue: 'Name' }) }
          ]
        },
        {
          kind: 'select',
          key: 'sortDir',
          label: t('props.timeSeriesTable.sortDir', { defaultValue: 'Order' }),
          fallback: 'desc',
          options: [
            { value: 'desc', label: t('props.timeSeriesTable.sortDesc', { defaultValue: 'Largest first' }) },
            { value: 'asc', label: t('props.timeSeriesTable.sortAsc', { defaultValue: 'Smallest first' }) }
          ]
        }
      ]
    }
  ];
  return (
    <FieldMappingPanel
      panel={panel}
      type="timeseriestable"
      icon={<TableProperties />}
      fields={fields}
      summary={v => [v.entityField, v.timeField, v.valueFields].filter(Boolean).join(' · ')}
      data={{
        rowLimit: true,
        selectionSource: true,
        labels: {
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          rowLimitHint: t('props.timeSeriesTable.rowLimitHint', { defaultValue: 'Entities × points; 50 stores over 30 days are 1500 rows.' })
        }
      }}
    >
      <SpecSection
        id="timeseriestable.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        summary={v =>
          [v.compare || t('props.timeSeriesTable.compareAutoShort', { defaultValue: 'automatic' }), v.colorRule && v.colorRule !== 'none' ? v.colorRule : '']
            .filter(Boolean)
            .join(' · ')
        }
      />
      <VizInteractionSection
        panel={panel}
        type="timeseriestable"
        clickHint={t('props.timeSeriesTable.clickHint', { defaultValue: 'A row click sends the entity as group and its last time point as x.' })}
      />
    </FieldMappingPanel>
  );
};

export default TimeSeriesTableProperties;
