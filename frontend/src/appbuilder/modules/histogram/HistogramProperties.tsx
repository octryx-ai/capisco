import React from 'react';
import { useTranslation } from 'react-i18next';
import { BarChartHorizontal, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, FieldItem, SpecSection } from '../../components/props';
import { groupFieldItem } from '../../components/props/fields/specs/analyticsA';
import { colorMapField } from '../vizkit/colorMapField';

/** Histogram: the value and its bins, an optional group, and the display options. */
export const HistogramProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const card = { component, containerId, onUpdateComponent };
  const groupModes = [
    { value: 'stacked', label: t('props.histogram.groupModeStacked', { defaultValue: 'Stacked' }) },
    { value: 'overlay', label: t('props.histogram.groupModeOverlay', { defaultValue: 'Overlaid' }) }
  ];

  const fields: FieldItem[] = [
    {
      key: 'valueField',
      label: t('props.common.valueFieldNumeric', { defaultValue: 'Value field (numeric)' }),
      placeholder: t('props.common.egAmount', { defaultValue: 'e.g. amount' })
    },
    {
      kind: 'row',
      items: [
        { key: 'bins', label: t('props.histogram.bins', { defaultValue: 'Bins' }), placeholder: '20' },
        {
          key: 'binWidth',
          label: t('props.histogram.binWidth', { defaultValue: 'Bin width (optional)' }),
          placeholder: t('props.histogram.binWidthPlaceholder', { defaultValue: 'e.g. 100' })
        }
      ]
    },
    { kind: 'note', text: t('props.histogram.binHint', { defaultValue: 'A bin width takes precedence over the bin count (max. 200 bins).' }) },
    groupFieldItem(
      t,
      'groupField',
      t('props.histogram.groupFieldHint', {
        defaultValue: 'The most frequent groups (4 unless set below) are drawn; the rest are folded into "Other" and named in the capping notice.'
      })
    ),
    {
      key: 'maxGroups',
      when: v => !!v.groupField,
      label: t('props.histogram.maxGroups', { defaultValue: 'Groups drawn separately (1-8)' }),
      placeholder: '4'
    },
    colorMapField(t, 'groupField')
  ];
  const display: FieldItem[] = [
    { kind: 'segmented', key: 'groupMode', label: t('props.histogram.groupMode', { defaultValue: 'Group display' }), options: groupModes, fallback: 'stacked' },
    { kind: 'toggle', key: 'logScale', label: t('props.histogram.logScale', { defaultValue: 'Logarithmic count axis' }) },
    { kind: 'toggle', key: 'showMarkers', defaultOn: true, label: t('props.histogram.showMarkers', { defaultValue: 'Marker lines for mean and median' }) }
  ];

  return (
    <>
      <DataSourceSection
        id="histogram.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        rowLimit
        selectionSource
        labels={{
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          sqlHint: t('props.histogram.queryHint', { defaultValue: 'The query supplies the raw rows; the bins are built in the browser.' }),
          rowLimitPlaceholder: '20000'
        }}
      />
      <SpecSection
        {...card}
        id="histogram.fields"
        defaultOpen
        titleSlot
        icon={<BarChartHorizontal />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={fields}
        summary={v =>
          [
            v.valueField,
            v.binWidth
              ? `${t('props.histogram.binWidthShort', { defaultValue: 'width' })} ${v.binWidth}`
              : v.bins
                ? t('props.histogram.binsCount', { defaultValue: '{{count}} bins', count: v.bins })
                : '',
            v.groupField
          ]
            .filter(Boolean)
            .join(' · ')
        }
      />
      <SpecSection
        {...card}
        id="histogram.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        summaryKeys={['groupMode', 'logScale', 'showMarkers']}
      />
    </>
  );
};

export default HistogramProperties;
