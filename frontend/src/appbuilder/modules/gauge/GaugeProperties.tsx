import React from 'react';
import { useTranslation } from 'react-i18next';
import { Gauge, ListOrdered, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, FieldItem, SpecSection } from '../../components/props';
import { JsonListEditor } from '../../components/props/list/JsonListEditor';
import { parseJsonList } from '../../components/props/list/jsonList';
import { numberFormatRow, titleSubtitleItems } from '../../components/props/fields/specs/analyticsA';

/** Gauge: value and bounds (fixed or from fields), how it is labelled, and the status thresholds. */
export const GaugeProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const set = (key: string, value: unknown) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const card = { component, containerId, onUpdateComponent };

  const fields: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          key: 'valueField',
          label: t('props.common.valueField', { defaultValue: 'Value field' }),
          placeholder: t('props.gauge.valuePlaceholder', { defaultValue: 'e.g. utilisation' })
        },
        {
          key: 'value',
          label: t('props.common.fixedValue', { defaultValue: 'Fixed value' }),
          placeholder: t('props.gauge.fixedValuePlaceholder', { defaultValue: 'e.g. 68' })
        }
      ]
    },
    {
      kind: 'row',
      items: [
        { key: 'max', label: t('props.gauge.max', { defaultValue: 'Bound (max)' }), placeholder: '100' },
        {
          key: 'maxField',
          label: t('props.gauge.maxField', { defaultValue: 'Bound from field' }),
          placeholder: t('props.gauge.maxFieldPlaceholder', { defaultValue: 'e.g. capacity' })
        }
      ]
    },
    {
      kind: 'row',
      items: [
        {
          key: 'target',
          label: t('props.gauge.target', { defaultValue: 'Target (optional)' }),
          placeholder: t('props.gauge.targetPlaceholder', { defaultValue: 'e.g. 80' })
        },
        {
          key: 'targetField',
          label: t('props.gauge.targetField', { defaultValue: 'Target from field' }),
          placeholder: t('props.gauge.targetFieldPlaceholder', { defaultValue: 'e.g. target' })
        }
      ]
    }
  ];
  const display: FieldItem[] = [
    ...titleSubtitleItems(t, {
      title: t('props.gauge.titlePlaceholder', { defaultValue: 'e.g. utilisation' }),
      subtitle: t('props.gauge.subtitlePlaceholder', { defaultValue: 'e.g. current hour' })
    }),
    numberFormatRow(t, ['decimal', 'integer', 'compact'], 'decimal', '0'),
    { key: 'unit', label: t('props.common.unit', { defaultValue: 'Unit' }), placeholder: t('props.gauge.unitPlaceholder', { defaultValue: 'e.g. %' }) },
    {
      kind: 'toggle',
      key: 'legendLine',
      defaultOn: true,
      label: t('props.gauge.legendLine', { defaultValue: 'Status, utilisation and limit below the gauge' })
    }
  ];
  const thresholds: FieldItem[] = [
    {
      kind: 'custom',
      render: v => (
        <JsonListEditor
          label={t('props.panel.thresholdsList', { defaultValue: 'Thresholds' })}
          value={v.thresholds || ''}
          onChange={json => set('thresholds', json)}
          newRow={() => ({ max: 100, status: 'good' })}
          hint={t('props.gauge.thresholdsHint', {
            defaultValue:
              'max in PERCENT of the bound, ascending. status: good | warning | serious | critical. The status always appears as a word next to the dial, never as colour alone.'
          })}
          columns={[
            { key: 'max', label: t('props.panel.colMaxPercent', { defaultValue: 'Up to (%)' }), type: 'number' },
            {
              key: 'status',
              label: t('props.panel.colStatus', { defaultValue: 'Status' }),
              type: 'select',
              options: ['good', 'warning', 'serious', 'critical']
            }
          ]}
        />
      )
    }
  ];

  return (
    <>
      <DataSourceSection
        id="gauge.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        rowLimit
        selectionSource
        labels={{
          sql: t('props.common.sqlQueryParams', { defaultValue: 'SQL query (with ${param.x}/${field} placeholders)' }),
          rowLimit: t('props.common.limit', { defaultValue: 'Limit' }),
          selectionSource: t('props.common.selectionFromWindow', { defaultValue: 'Selection from (window variable)' })
        }}
      />
      <SpecSection
        {...card}
        id="gauge.fields"
        defaultOpen
        titleSlot
        icon={<Gauge />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={fields}
        summary={v => [v.valueField || v.value, v.max || v.maxField ? `max ${v.max || v.maxField}` : ''].filter(Boolean).join(' · ')}
      />
      <SpecSection
        {...card}
        id="gauge.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        summaryKeys={['label', 'format', 'unit']}
      />
      <SpecSection
        {...card}
        id="gauge.thresholds"
        icon={<ListOrdered />}
        title={t('props.panel.thresholdsList', { defaultValue: 'Thresholds' })}
        items={thresholds}
        summary={v => {
          const list = parseJsonList(v.thresholds || '');
          return list.invalid
            ? t('props.record.invalidList', { defaultValue: 'Invalid list' })
            : list.rows.length
              ? t('props.panel.listCount', { defaultValue: '{{count}} entries', count: list.rows.length })
              : t('props.panel.none', { defaultValue: 'None' });
        }}
      />
    </>
  );
};

export default GaugeProperties;
