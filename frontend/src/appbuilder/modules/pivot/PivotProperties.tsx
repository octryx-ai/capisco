import React from 'react';
import { useTranslation } from 'react-i18next';
import { SlidersHorizontal, Table2 } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { AGG_FNS } from './pivotModel';
import { DataSourceSection, FieldItem, SpecSection } from '../../components/props';
import { JsonListEditor } from '../../components/props/list/JsonListEditor';
import { parseJsonList } from '../../components/props/list/jsonList';
import { paletteField } from '../vizkit/paletteField';

const MEASURE_FORMATS = ['compact', 'integer', 'decimal', 'percent'];

/**
 * Properties of the pivot table. Row/column dimensions and measures are maintained as field names; from
 * them the widget builds the GROUP BY in the database.
 */
export const PivotProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const set = (key: string, value: unknown) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const card = { component, containerId, onUpdateComponent };

  const fields: FieldItem[] = [
    {
      key: 'rows',
      label: t('props.pivot.rowDimensions', { defaultValue: 'Row dimensions (comma list)' }),
      placeholder: t('props.pivot.rowDimensionsPlaceholder', { defaultValue: 'region, type' }),
      hint: t('props.pivot.rowDimensionsHint', { defaultValue: 'Several fields give groups with subtotals.' })
    },
    { key: 'cols', label: t('props.pivot.columnDimensions', { defaultValue: 'Column dimensions (comma list)' }), placeholder: 'status' },
    // Measures stay the stored JSON list; the editor shows one row per measure (raw JSON one click away).
    {
      kind: 'custom',
      render: v => (
        <JsonListEditor
          label={t('props.pivot.measuresList', { defaultValue: 'Measures' })}
          value={v.measures || ''}
          onChange={json => set('measures', json)}
          newRow={() => ({ field: '', agg: 'sum', label: '' })}
          rowTitle={row => [row.label || row.field, row.agg].filter(Boolean).join(' · ')}
          hint={t('props.pivot.measuresHint', {
            defaultValue: 'Aggregates: {{aggs}}. Formats: {{formats}}.',
            aggs: AGG_FNS.join(', '),
            formats: MEASURE_FORMATS.join(', '),
            interpolation: { escapeValue: false }
          })}
          columns={[
            { key: 'field', label: t('props.panel.colField', { defaultValue: 'Field' }), type: 'field' },
            { key: 'agg', label: t('props.pivot.colAggregate', { defaultValue: 'Aggregate' }), type: 'select', options: AGG_FNS },
            { key: 'label', label: t('props.panel.colLabel', { defaultValue: 'Label' }) },
            {
              key: 'format',
              label: t('props.common.format', { defaultValue: 'Format' }),
              type: 'select',
              omitEmpty: true,
              options: [{ value: '', label: '—' }, ...MEASURE_FORMATS.map(value => ({ value, label: value }))]
            }
          ]}
        />
      )
    },
    paletteField(t)
  ];
  const display: FieldItem[] = [
    { kind: 'number', key: 'limit', label: t('props.pivot.rowLimit', { defaultValue: 'Row limit of the aggregation' }), placeholder: '5000' },
    { kind: 'toggle', key: 'showSubtotals', defaultOn: true, label: t('props.pivot.showSubtotals', { defaultValue: 'Subtotals per group' }) },
    { kind: 'toggle', key: 'showRowTotals', defaultOn: true, label: t('props.pivot.showRowTotals', { defaultValue: 'Row totals (column "Total")' }) },
    { kind: 'toggle', key: 'showColumnTotals', defaultOn: true, label: t('props.pivot.showColumnTotals', { defaultValue: 'Column totals (footer)' }) },
    { kind: 'toggle', key: 'heat', label: t('props.pivot.heat', { defaultValue: 'Colour the cells by size (one hue)' }) },
    {
      kind: 'note',
      text: t('props.pivot.avgHint', {
        defaultValue:
          'Means cannot be added across groups: for "avg" the subtotals and totals show the average of the group values, not the weighted overall average.'
      })
    }
  ];

  return (
    <>
      <DataSourceSection
        id="pivot.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        ownQueryOnlyWithoutPageQuery
        labels={{
          pageQuery: t('props.pivot.pageQuery', { defaultValue: 'Data source: page query' }),
          pageQueryHint: t('props.pivot.sourceHint', { defaultValue: 'The source is used as a subquery; the widget puts the aggregation on top of it.' }),
          sql: t('props.pivot.sourceSql', { defaultValue: 'Source SQL' }),
          sqlPlaceholder: t('props.pivot.sourceSqlPlaceholder', { defaultValue: 'SELECT region, type, amount FROM orders' })
        }}
      />
      <SpecSection
        {...card}
        id="pivot.fields"
        defaultOpen
        titleSlot
        icon={<Table2 />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={fields}
        summary={v => {
          const measures = parseJsonList(v.measures || '');
          return [
            [v.rows, v.cols].filter(Boolean).join(' × '),
            !measures.invalid && measures.rows.length
              ? t('props.pivot.summaryMeasures', { defaultValue: '{{count}} measures', count: measures.rows.length })
              : ''
          ]
            .filter(Boolean)
            .join(' · ');
        }}
      />
      <SpecSection
        {...card}
        id="pivot.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        summaryKeys={['showSubtotals', 'showRowTotals', 'showColumnTotals', 'heat']}
      />
    </>
  );
};

export default PivotProperties;
