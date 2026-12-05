import React from 'react';
import { useTranslation } from 'react-i18next';
import { Radar } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { FieldItem, FieldMappingPanel, specSummary } from '../../components/props';
import { chartHeightField } from '../vizkit/fields';

/** Radar: one axis per value of the axis field, one area per value column or series. */
export const RadarProperties: React.FC<ComponentPropertiesProps> = panel => {
  const { t } = useTranslation();
  const fields: FieldItem[] = [
    {
      key: 'axisField',
      label: t('props.radar.axisField', { defaultValue: 'Axis field (dimension)' }),
      placeholder: t('props.radar.axisFieldPlaceholder', { defaultValue: 'e.g. attribute' }),
      hint: t('props.radar.axisFieldHint', { defaultValue: 'Every value is one axis of the radar; at most 12 axes, the rest are named in the capping notice.' })
    },
    {
      key: 'valueFields',
      label: t('props.radar.valueFields', { defaultValue: 'Value columns (comma list)' }),
      placeholder: t('props.radar.valueFieldsPlaceholder', { defaultValue: 'e.g. product_a,product_b' }),
      hint: t('props.radar.valueFieldsHint', {
        defaultValue: 'Each column becomes one radar area (max. 8). With a series field only the first column serves as the value.'
      })
    },
    {
      key: 'seriesField',
      label: t('props.radar.seriesField', { defaultValue: 'Series field (optional, groups rows)' }),
      placeholder: t('props.radar.seriesFieldPlaceholder', { defaultValue: 'e.g. product' }),
      hint: t('props.radar.seriesFieldHint', {
        defaultValue: 'Alternative to the comma list: each group becomes one area (max. 8, chosen by frequency); several rows per axis are averaged.'
      })
    },
    {
      key: 'seriesLabels',
      kind: 'textarea',
      rows: 3,
      label: t('props.radar.seriesLabels', { defaultValue: 'Series labels (JSON, optional)' }),
      placeholder: '{"product_a": "Product A", "product_b": "t:labels.productB"}',
      hint: t('props.radar.seriesLabelsHint', {
        defaultValue: 'Value column or series value -> label in legend, tooltip and table; t:key allowed. Without an entry a column shows its field label.'
      })
    },
    chartHeightField(t)
  ];
  return (
    <FieldMappingPanel
      panel={panel}
      type="radar"
      icon={<Radar />}
      fields={fields}
      summary={props => specSummary(fields, props, { keys: ['axisField', 'valueFields', 'seriesField'] })}
      data={{
        rowLimit: true,
        selectionSource: true,
        labels: {
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          rowLimitHint: t('props.radar.rowLimitHint', { defaultValue: 'Maximum rows loaded; cappings are reported in the chart.' })
        }
      }}
    />
  );
};

export default RadarProperties;
