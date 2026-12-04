import React from 'react';
import { useTranslation } from 'react-i18next';
import { Activity, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, FieldItem, SpecSection } from '../../components/props';

/** Sparkline: value over an optional X order, caption and value/trend display. */
export const SparklineProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const card = { component, containerId, onUpdateComponent };

  const fields: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          key: 'valueField',
          label: t('props.common.valueFieldNumeric', { defaultValue: 'Value field (numeric)' }),
          placeholder: t('props.common.egValue', { defaultValue: 'e.g. value' })
        },
        {
          key: 'xField',
          label: t('props.sparkline.xField', { defaultValue: 'X field (optional, sort order)' }),
          placeholder: t('props.common.egDate', { defaultValue: 'e.g. date' })
        }
      ]
    },
    {
      kind: 'note',
      text: t('props.sparkline.xFieldHint', {
        defaultValue: 'Without an X field the row order of the query applies; otherwise sorting is numeric, by date or alphabetical.'
      })
    }
  ];
  const display: FieldItem[] = [
    {
      key: 'label',
      label: t('props.common.captionOptional', { defaultValue: 'Caption (optional)' }),
      placeholder: t('props.sparkline.labelPlaceholder', { defaultValue: 'e.g. revenue 30 days' }),
      hint: t('props.sparkline.labelHint', { defaultValue: 'Shown small above the current value to the right of the line.' })
    },
    { kind: 'toggle', key: 'showValue', defaultOn: true, label: t('props.sparkline.showValue', { defaultValue: 'Show current value (last data point)' }) },
    { kind: 'toggle', key: 'trendColor', label: t('props.sparkline.trendColor', { defaultValue: 'Trend colour (rising green, falling red)' }) }
  ];

  return (
    <>
      <DataSourceSection
        id="sparkline.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        rowLimit
        selectionSource
        labels={{
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          rowLimit: t('props.sparkline.pointLimit', { defaultValue: 'Point limit' }),
          rowLimitHint: t('props.sparkline.pointLimitHint', {
            defaultValue: 'Above the limit the points are thinned out evenly; the last point is always kept.'
          })
        }}
      />
      <SpecSection
        {...card}
        id="sparkline.fields"
        defaultOpen
        titleSlot
        icon={<Activity />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={fields}
        summary={v => [v.valueField, v.xField].filter(Boolean).join(' · ')}
      />
      <SpecSection
        {...card}
        id="sparkline.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        summaryKeys={['label', 'showValue', 'trendColor']}
      />
    </>
  );
};

export default SparklineProperties;
