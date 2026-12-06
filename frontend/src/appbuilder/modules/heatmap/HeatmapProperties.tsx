import React from 'react';
import { useTranslation } from 'react-i18next';
import { Grid, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, FieldItem, SpecFields, SpecSection } from '../../components/props';
import { aggregationOptions } from '../../components/props/fields/specs/analyticsA';
import { chartHeightField } from '../vizkit/fields';
import { paletteField } from '../vizkit/paletteField';

/** Heatmap: the two categories and the value per cell, the cell limit and the colour scale. */
export const HeatmapProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const set = (key: string, value: unknown) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const card = { component, containerId, onUpdateComponent };
  const aggs = aggregationOptions(t, ['sum', 'avg', 'count', 'min', 'max']);
  const orders = [
    { value: 'auto', label: t('props.heatmap.orderAuto', { defaultValue: 'Automatic' }) },
    { value: 'natural', label: t('props.heatmap.orderNatural', { defaultValue: 'Natural (A–Z, 2 before 10)' }) },
    { value: 'query', label: t('props.heatmap.orderQuery', { defaultValue: 'Query order' }) }
  ];

  // The heatmap's own row cap (properties.rowLimit, not the shared dataLimit) belongs with the query.
  const queryLimit: FieldItem[] = [
    { key: 'rowLimit', label: t('props.common.rowLimitQuery', { defaultValue: 'Row limit of the query' }), placeholder: '20000' }
  ];
  const fields: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          key: 'xField',
          label: t('props.heatmap.xField', { defaultValue: 'X field (column category)' }),
          placeholder: t('props.heatmap.xFieldPlaceholder', { defaultValue: 'e.g. time_window' })
        },
        {
          key: 'yField',
          label: t('props.heatmap.yField', { defaultValue: 'Y field (row category)' }),
          placeholder: t('props.heatmap.yFieldPlaceholder', { defaultValue: 'e.g. weekday' })
        }
      ]
    },
    {
      kind: 'row',
      items: [
        {
          key: 'valueField',
          label: t('props.common.valueField', { defaultValue: 'Value field' }),
          placeholder: t('props.common.egAmount', { defaultValue: 'e.g. amount' })
        },
        { kind: 'select', key: 'agg', label: t('props.common.aggregation', { defaultValue: 'Aggregation' }), options: aggs, fallback: 'sum' }
      ]
    },
    {
      kind: 'note',
      text: t('props.heatmap.aggHint', { defaultValue: 'Several rows of the same cell are folded together this way. "Count" needs no value field.' })
    },
    {
      kind: 'group',
      title: t('props.heatmap.orderSection', { defaultValue: 'Category order' }),
      items: [
        {
          kind: 'row',
          items: [
            { kind: 'select', key: 'xOrder', label: t('props.heatmap.xOrder', { defaultValue: 'X order' }), options: orders, fallback: 'auto' },
            {
              key: 'xSortField',
              label: t('props.heatmap.xSortField', { defaultValue: 'X sort field (optional)' }),
              placeholder: t('props.heatmap.sortFieldPlaceholder', { defaultValue: 'e.g. day_no' })
            }
          ]
        },
        {
          kind: 'row',
          items: [
            { kind: 'select', key: 'yOrder', label: t('props.heatmap.yOrder', { defaultValue: 'Y order' }), options: orders, fallback: 'auto' },
            {
              key: 'ySortField',
              label: t('props.heatmap.ySortField', { defaultValue: 'Y sort field (optional)' }),
              placeholder: t('props.heatmap.sortFieldPlaceholder', { defaultValue: 'e.g. day_no' })
            }
          ]
        },
        {
          kind: 'note',
          text: t('props.heatmap.orderHint', {
            defaultValue:
              'Automatic: numbers and labels starting with a number ("1 Mon", "2 Tue") ascending, other labels in the query\'s order. A sort field (numeric column, smallest value per category) takes precedence.'
          })
        }
      ]
    },
    paletteField(t),
    {
      key: 'valueFormat',
      label: t('props.heatmap.valueFormat', { defaultValue: 'Number format' }),
      placeholder: 'decimal:1',
      hint: t('props.heatmap.valueFormatHint', { defaultValue: 'Cell labels, scale and tooltip, e.g. integer, decimal:1, percent:0, currency:GBP:0. Empty: as delivered.' })
    }
  ];
  const display: FieldItem[] = [
    {
      key: 'maxCells',
      label: t('props.heatmap.cellLimit', { defaultValue: 'Cell limit' }),
      placeholder: '2500',
      hint: t('props.heatmap.cellLimitHint', {
        defaultValue: 'Above the limit the categories with the largest contribution are kept; the notice names the capping.'
      })
    },
    {
      kind: 'toggle',
      key: 'diverging',
      label: t('props.heatmap.diverging', { defaultValue: 'Diverging scale (deviation around the mean)' }),
      hint: t('props.heatmap.divergingHint', {
        defaultValue: 'The default is a sequential single-hue scale (light = near zero) for magnitude. Diverging only when the value has a direction.'
      })
    },
    chartHeightField(t)
  ];

  return (
    <>
      <DataSourceSection
        id="heatmap.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        selectionSource
        labels={{ sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }) }}
      >
        <SpecFields items={queryLimit} props={props} set={set} />
      </DataSourceSection>
      <SpecSection
        {...card}
        id="heatmap.fields"
        defaultOpen
        titleSlot
        icon={<Grid />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={fields}
        summary={v =>
          [[v.xField, v.yField].filter(Boolean).join(' × '), v.valueField ? `${aggs.find(a => a.value === (v.agg || 'sum'))?.label} ${v.valueField}` : '']
            .filter(Boolean)
            .join(' · ')
        }
      />
      <SpecSection
        {...card}
        id="heatmap.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        summary={v =>
          [
            v.diverging === 'true'
              ? t('props.heatmap.summaryDiverging', { defaultValue: 'Diverging scale' })
              : t('props.heatmap.summarySequential', { defaultValue: 'Sequential scale' }),
            v.maxCells ? `≤ ${v.maxCells}` : ''
          ]
            .filter(Boolean)
            .join(' · ')
        }
      />
    </>
  );
};

export default HeatmapProperties;
