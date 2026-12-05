import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScatterChart, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, FieldItem, SpecSection } from '../../components/props';
import { groupFieldItem } from '../../components/props/fields/specs/analyticsA';
import { colorMapField } from '../vizkit/colorMapField';

/** Scatter plot: X/Y, optional group and size, and the trend line. */
export const ScatterProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const card = { component, containerId, onUpdateComponent };

  const fields: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          key: 'xField',
          label: t('props.scatter.xField', { defaultValue: 'X field (numeric)' }),
          placeholder: t('props.common.egAmount', { defaultValue: 'e.g. amount' })
        },
        {
          key: 'yField',
          label: t('props.scatter.yField', { defaultValue: 'Y field (numeric)' }),
          placeholder: t('props.scatter.yFieldPlaceholder', { defaultValue: 'e.g. value' })
        }
      ]
    },
    groupFieldItem(
      t,
      'seriesField',
      t('props.scatter.groupFieldHint', { defaultValue: 'At most 8 groups; the rest are folded into "Other" and named in the capping notice.' })
    ),
    colorMapField(t, 'seriesField'),
    {
      key: 'sizeField',
      label: t('props.scatter.sizeField', { defaultValue: 'Size field (optional)' }),
      placeholder: t('props.common.egCount', { defaultValue: 'e.g. count' }),
      hint: t('props.scatter.sizeFieldHint', { defaultValue: 'Point radius between 4 and 12px; the subtitle names the mapping.' })
    }
  ];
  const display: FieldItem[] = [
    { kind: 'toggle', key: 'showTrend', label: t('props.scatter.trendline', { defaultValue: 'Trend line (linear regression, R² in the subtitle)' }) }
  ];

  return (
    <>
      <DataSourceSection
        id="scatter.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        rowLimit
        selectionSource
        labels={{
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          rowLimit: t('props.common.pointLimit', { defaultValue: 'Point limit' }),
          rowLimitHint: t('props.scatter.rowLimitHint', {
            defaultValue: 'Above the limit the points are thinned out evenly (not cut off) and this is pointed out.'
          })
        }}
      />
      <SpecSection
        {...card}
        id="scatter.fields"
        defaultOpen
        titleSlot
        icon={<ScatterChart />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={fields}
        summary={v => [[v.xField, v.yField].filter(Boolean).join(' × '), v.seriesField, v.sizeField].filter(Boolean).join(' · ')}
      />
      <SpecSection
        {...card}
        id="scatter.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        summary={v =>
          v.showTrend === 'true'
            ? t('props.scatter.summaryTrend', { defaultValue: 'Trend line' })
            : t('props.scatter.summaryNoTrend', { defaultValue: 'No trend line' })
        }
      />
    </>
  );
};

export default ScatterProperties;
