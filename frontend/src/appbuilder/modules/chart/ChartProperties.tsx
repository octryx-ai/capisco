import React from 'react';
import { useTranslation } from 'react-i18next';
import { BarChart3, Flag, Hash, MousePointerClick, Move, Palette, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { MappingListPicker } from '../../components/common/MappingListPicker';
import { DataSourceSection, FieldItem, IconField, PropField, SpecSection } from '../../components/props';
import { useFormatItems, useMarkItems } from './ChartMarksProperties';
import { pageCrossFilterOn } from '../../crossfilter/state';

/**
 * The chart's settings: which fields are plotted, the axes, how it is shown
 * and its colours. Same properties as always; cards and summaries from specs.
 */
export const ChartProperties: React.FC<ComponentPropertiesProps> = p => {
  const { component, containerId, onUpdateComponent, datasets = [] } = p;
  const { t } = useTranslation();
  const props = component.properties || {};
  const set = (key: string, value: unknown) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const card = { component, containerId, onUpdateComponent };
  const chartTypes = [
    { value: 'bar', label: t('props.chart.typeBar', { defaultValue: 'Bar' }) },
    { value: 'line', label: t('props.chart.typeLine', { defaultValue: 'Line' }) },
    { value: 'area', label: t('props.chart.typeArea', { defaultValue: 'Area' }) },
    { value: 'pie', label: t('props.chart.typePie', { defaultValue: 'Pie' }) }
  ];
  const hasY2 = (v: Record<string, any>) => Boolean(v.y2Fields);
  const isPie = (v: Record<string, any>) => v.chartType === 'pie';
  const isBar = (v: Record<string, any>) => !['line', 'area', 'pie'].includes(v.chartType);
  const markItems = useMarkItems(set);
  const formatItems = useFormatItems(set);

  const fields: FieldItem[] = [
    { kind: 'segmented', key: 'chartType', label: t('props.chart.type', { defaultValue: 'Chart type' }), options: chartTypes, fallback: 'bar' },
    {
      key: 'xField',
      label: t('props.chart.xField', { defaultValue: 'X field (category/time)' }),
      placeholder: t('props.chart.xFieldPlaceholder', { defaultValue: 'e.g. status_type' })
    },
    {
      key: 'yFields',
      label: t('props.chart.yFields', { defaultValue: 'Y fields (comma list, numeric)' }),
      placeholder: t('props.chart.yFieldsPlaceholder', { defaultValue: 'e.g. total,error_count' })
    },
    {
      key: 'y2Fields',
      label: t('props.chart.y2Fields', { defaultValue: 'Y2 fields for the right axis (optional, e.g. a rate next to a volume)' }),
      placeholder: t('props.chart.y2FieldsPlaceholder', { defaultValue: 'e.g. error_rate' })
    },
    {
      kind: 'select',
      key: 'orientation',
      when: v => isBar(v) && !hasY2(v),
      label: t('props.chart.orientation', { defaultValue: 'Bar direction' }),
      fallback: 'vertical',
      options: [
        { value: 'vertical', label: t('props.chart.orientationVertical', { defaultValue: 'Upright (columns)' }) },
        { value: 'horizontal', label: t('props.chart.orientationHorizontal', { defaultValue: 'Lying (bars)' }) }
      ]
    },
    {
      kind: 'select',
      key: 'pieVariant',
      when: isPie,
      label: t('props.chart.pieVariant', { defaultValue: 'Pie form' }),
      fallback: 'pie',
      options: [
        { value: 'pie', label: t('props.chart.typePie', { defaultValue: 'Pie' }) },
        { value: 'donut', label: t('props.chart.donut', { defaultValue: 'Donut (total in the middle)' }) }
      ]
    },
    {
      kind: 'select',
      key: 'y2ChartType',
      when: hasY2,
      label: t('props.chart.y2Display', { defaultValue: 'Y2 display' }),
      fallback: 'line',
      options: [
        { value: 'line', label: t('props.chart.y2Line', { defaultValue: 'Y2 as a line (recommended)' }) },
        { value: 'bar', label: t('props.chart.y2Bar', { defaultValue: 'Y2 as bars' }) }
      ]
    },
    {
      kind: 'row',
      items: [
        {
          kind: 'select',
          key: 'xValueType',
          label: t('workbench.chartXValueType', { defaultValue: 'X value type' }),
          fallback: '',
          options: [
            { value: '', label: t('props.chart.xFormatExisting', { defaultValue: 'As delivered' }) },
            { value: 'timestamp', label: t('props.chart.xFormatTimestamp', { defaultValue: 'Timestamp' }) }
          ]
        },
        { key: 'xTimeZone', label: t('workbench.chartXTimeZone', { defaultValue: 'X timestamp zone' }) }
      ]
    },
    /* Mapping list: turns raw codes into label and colour. Empty is the normal
       case - labels from the field/series value, colours by palette slot. */
    {
      kind: 'custom',
      render: v => (
        <MappingListPicker
          value={v.mappingListId || ''}
          onChange={id => set('mappingListId', id)}
          label={t('chart.props.mappingList', { defaultValue: 'Mapping list for labels and colours' })}
          noneText={t('chart.props.mappingListNone', { defaultValue: '-- none (raw values, palette by position) --' })}
          hint={t('chart.props.mappingListHint', {
            defaultValue:
              'Set this when the query returns raw codes: the label comes from the list entry and so does the colour, so the same code always keeps the same colour. Unknown codes keep their raw value.'
          })}
        />
      )
    }
  ];

  const margins = (
    [
      ['marginTop', t('chart.props.marginTop', { defaultValue: 'Top' })],
      ['marginRight', t('chart.props.marginRight', { defaultValue: 'Right' })],
      ['marginBottom', t('chart.props.marginBottom', { defaultValue: 'Bottom' })],
      ['marginLeft', t('chart.props.marginLeft', { defaultValue: 'Left' })]
    ] as const
  ).map(([key, label]): FieldItem => ({ kind: 'number', key, label, min: 0, placeholder: t('chart.props.marginAuto', { defaultValue: 'auto' }) }));
  const axes: FieldItem[] = [
    /* Axis titles: tick labels alone ("0 ... 144") do not say what the axis shows. Empty = no title. */
    {
      kind: 'row',
      items: [
        { key: 'xAxisLabel', label: t('props.chart.xAxisTitle', { defaultValue: 'Title of the X axis' }) },
        { key: 'yAxisLabel', label: t('props.chart.yAxisTitle', { defaultValue: 'Title of the Y axis' }) }
      ]
    },
    { key: 'y2AxisLabel', when: hasY2, label: t('props.chart.y2AxisTitle', { defaultValue: 'Title of the right Y axis' }) },
    // Legacy reading: anything but 'linear' shows (and keeps rendering) as smoothed.
    {
      kind: 'custom',
      when: v => ['line', 'area'].includes(v.chartType) || hasY2(v),
      render: v => (
        <PropField label={t('props.chart.lineInterpolation', { defaultValue: 'Line interpolation' })}>
          <select
            value={v.lineInterpolation === 'linear' || v.lineInterpolation === 'step' ? v.lineInterpolation : 'monotone'}
            onChange={e => set('lineInterpolation', e.target.value)}
          >
            <option value="monotone">{t('props.chart.interpolationMonotone', { defaultValue: 'Smoothed (existing default)' })}</option>
            <option value="linear">{t('props.chart.interpolationLinear', { defaultValue: 'Linear' })}</option>
            <option value="step">{t('props.chart.interpolationStep', { defaultValue: 'Steps (value holds until the next point)' })}</option>
          </select>
        </PropField>
      )
    },
    {
      kind: 'row',
      cols: 3,
      when: v => !isPie(v),
      items: [
        {
          kind: 'select',
          key: 'yScale',
          label: t('props.chart.yScale', { defaultValue: 'Y scale' }),
          fallback: 'linear',
          options: [
            { value: 'linear', label: t('props.chart.scaleLinear', { defaultValue: 'Linear' }) },
            { value: 'log', label: t('props.chart.scaleLog', { defaultValue: 'Logarithmic' }) }
          ]
        },
        {
          kind: 'number',
          key: 'yMin',
          label: t('props.chart.yMin', { defaultValue: 'Y min' }),
          placeholder: t('chart.props.marginAuto', { defaultValue: 'auto' })
        },
        {
          kind: 'number',
          key: 'yMax',
          label: t('props.chart.yMax', { defaultValue: 'Y max' }),
          placeholder: t('chart.props.marginAuto', { defaultValue: 'auto' })
        }
      ]
    },
    {
      kind: 'row',
      when: hasY2,
      items: [
        {
          kind: 'number',
          key: 'y2Min',
          label: t('props.chart.y2Min', { defaultValue: 'Y2 min' }),
          placeholder: t('chart.props.marginAuto', { defaultValue: 'auto' })
        },
        {
          kind: 'number',
          key: 'y2Max',
          label: t('props.chart.y2Max', { defaultValue: 'Y2 max' }),
          placeholder: t('chart.props.marginAuto', { defaultValue: 'auto' })
        }
      ]
    },
    {
      kind: 'row',
      when: v => !isPie(v),
      items: [
        {
          kind: 'select',
          key: 'xSort',
          label: t('props.chart.xSort', { defaultValue: 'X order' }),
          fallback: '',
          options: [
            { value: '', label: t('props.chart.xSortNone', { defaultValue: 'As the query delivers' }) },
            { value: 'asc', label: t('props.chart.xSortAsc', { defaultValue: 'X ascending' }) },
            { value: 'desc', label: t('props.chart.xSortDesc', { defaultValue: 'X descending' }) },
            { value: 'valueDesc', label: t('props.chart.xSortValueDesc', { defaultValue: 'Largest value first' }) },
            { value: 'valueAsc', label: t('props.chart.xSortValueAsc', { defaultValue: 'Smallest value first' }) }
          ]
        },
        {
          kind: 'select',
          key: 'xLabelAngle',
          label: t('props.chart.xLabelAngle', { defaultValue: 'X label rotation' }),
          fallback: '',
          options: [
            { value: '', label: t('props.chart.angleNone', { defaultValue: 'Horizontal' }) },
            { value: '-30', label: '-30°' },
            { value: '-45', label: '-45°' },
            { value: '-90', label: '-90°' }
          ]
        }
      ]
    },
    /* Plot margins: empty = computed from the content. A tool you CAN set, not one you MUST. */
    {
      kind: 'group',
      title: t('props.chart.plotMargins', { defaultValue: 'Plot margins' }),
      items: [
        { kind: 'row', cols: 4, items: margins },
        {
          kind: 'note',
          text: t('props.chart.plotMarginsHint', {
            defaultValue:
              'In px. Empty = automatic: the right margin follows the widest series label at the end of the line, bottom and left follow the axis titles.'
          })
        }
      ]
    }
  ];

  const display: FieldItem[] = [
    {
      kind: 'row',
      items: [
        { kind: 'number', key: 'chartHeight', label: t('props.chart.height', { defaultValue: 'Chart height' }), unit: 'px', min: 100, max: 600 },
        {
          kind: 'select',
          key: 'singlePointMode',
          label: t('workbench.chartSinglePointMode', { defaultValue: 'Single observation' }),
          fallback: '',
          options: [
            { value: '', label: t('props.chart.singlePointChart', { defaultValue: 'Chart' }) },
            { value: 'summary', label: t('props.chart.singlePointSummary', { defaultValue: 'Compact observation' }) }
          ]
        }
      ]
    },
    { key: 'singlePointMappingListId', label: t('workbench.chartSinglePointMapping', { defaultValue: 'Single observation reference list' }) },
    { key: 'singlePointNotice', label: t('chartSource.singlePointNotice') },
    { key: 'sourceNotice', label: t('workbench.sourceNotice') },
    // Icon before the chart title - the same choice as on tile and table.
    {
      kind: 'custom',
      render: v => (
        <IconField label={t('props.chart.titleIcon', { defaultValue: 'Title icon' })} value={v.titleIcon || ''} onChange={name => set('titleIcon', name)} />
      )
    },
    { kind: 'toggle', key: 'stacked', label: t('props.histogram.groupModeStacked', { defaultValue: 'Stacked' }) },
    /* The form of the stack - only while stacking is on (the switch above stays the on/off). */
    {
      kind: 'select',
      key: 'stackMode',
      when: v => v.stacked === 'true' && !isPie(v) && v.chartType !== 'line',
      label: t('props.chart.stackMode', { defaultValue: 'Stack form' }),
      fallback: 'normal',
      options: [
        { value: 'normal', label: t('props.chart.stackNormal', { defaultValue: 'Values on top of each other' }) },
        { value: 'expand', label: t('props.chart.stackExpand', { defaultValue: '100 % stacked (shares)' }) },
        { value: 'stream', label: t('props.chart.stackStream', { defaultValue: 'Stream (around a centre line)' }) }
      ]
    },
    {
      kind: 'row',
      when: v => !isPie(v),
      items: [
        {
          kind: 'select',
          key: 'valueLabels',
          label: t('props.chart.valueLabels', { defaultValue: 'Values at the marks' }),
          fallback: 'none',
          options: [
            { value: 'none', label: t('props.chart.valueLabelsNone', { defaultValue: 'None' }) },
            { value: 'all', label: t('props.chart.valueLabelsAll', { defaultValue: 'At every mark' }) },
            { value: 'last', label: t('props.chart.valueLabelsLast', { defaultValue: 'Last value only' }) }
          ]
        },
        {
          kind: 'select',
          key: 'zoom',
          label: t('props.chart.zoom', { defaultValue: 'Zoom' }),
          fallback: 'none',
          options: [
            { value: 'none', label: t('props.chart.zoomNone', { defaultValue: 'Off' }) },
            { value: 'drag', label: t('props.chart.zoomDrag', { defaultValue: 'Drag across the chart' }) },
            { value: 'brush', label: t('props.chart.zoomBrush', { defaultValue: 'Range slider below' }) }
          ]
        }
      ]
    },
    {
      kind: 'row',
      items: [
        {
          kind: 'select',
          key: 'tooltipSort',
          label: t('props.chart.tooltipSort', { defaultValue: 'Tooltip order' }),
          fallback: 'none',
          options: [
            { value: 'none', label: t('props.chart.tooltipSortNone', { defaultValue: 'Series order' }) },
            { value: 'desc', label: t('props.chart.tooltipSortDesc', { defaultValue: 'Largest first' }) },
            { value: 'asc', label: t('props.chart.tooltipSortAsc', { defaultValue: 'Smallest first' }) }
          ]
        },
        { kind: 'toggle', key: 'tooltipTotal', label: t('props.chart.tooltipTotal', { defaultValue: 'Total in the tooltip' }) },
        { kind: 'toggle', key: 'markRightAxis', defaultOn: true, label: t('props.chart.markRightAxis', { defaultValue: 'Name right-axis series "(right)"' }) }
      ]
    },
    { kind: 'toggle', key: 'exportMenu', label: t('props.chart.exportMenu', { defaultValue: 'Export menu (PNG, CSV, Excel)' }) },
    { kind: 'toggle', key: 'showLegend', defaultOn: true, label: t('props.chart.legend', { defaultValue: 'Legend' }) },
    { kind: 'toggle', key: 'showGrid', defaultOn: true, label: t('props.chart.grid', { defaultValue: 'Grid' }) }
  ];

  const colours: FieldItem[] = [
    {
      kind: 'row',
      items: [
        { kind: 'color', key: 'titleIconColor', label: t('props.common.iconColor', { defaultValue: 'Icon colour' }), fallback: '#4a5058', resettable: true }
      ]
    },
    { key: 'colors', label: t('props.chart.colors', { defaultValue: 'Colours (comma list, optional)' }), placeholder: '#2f5ba8,#1c7a52' },
    {
      kind: 'select',
      key: 'colorScheme',
      label: t('props.chart.colorScheme', { defaultValue: 'Colour per series' }),
      fallback: '',
      options: [
        { value: '', label: t('props.chart.colorSchemePosition', { defaultValue: 'By position (series 1 = colour 1)' }) },
        { value: 'stable', label: t('props.chart.colorSchemeStable', { defaultValue: 'By value, the same in every chart of the page' }) }
      ],
      hint: t('props.chart.colorSchemeHint', {
        defaultValue: 'A mapping list still wins. "By value" keeps e.g. a tenant in the same colour across all charts of this page.'
      })
    }
  ];

  const clickOptions = [
    {
      value: '',
      label: pageCrossFilterOn()
        ? t('props.chart.pointClickPageDefault', { defaultValue: 'Page default: filter the page (cross-filter)' })
        : t('props.chart.pointClickNone', { defaultValue: 'Nothing' })
    },
    { value: 'drill', label: t('props.chart.pointClickDrill', { defaultValue: 'Show the rows behind it (drill)' }) },
    { value: 'select', label: t('props.chart.pointClickSelect', { defaultValue: 'Select it for the page (cross filter)' }) },
    { value: 'param', label: t('props.chart.pointClickParam', { defaultValue: 'Write the x value into a page parameter' }) },
    { value: 'crossfilter', label: t('props.chart.pointClickCrossfilter', { defaultValue: 'Filter the page (cross-filter; Alt+click shows the rows)' }) }
  ];
  const interaction: FieldItem[] = [
    { kind: 'select', key: 'pointClick', label: t('props.chart.pointClick', { defaultValue: 'Click on a point' }), fallback: '', options: clickOptions },
    { key: 'pointParam', when: v => v.pointClick === 'param', label: t('props.chart.pointParam', { defaultValue: 'Page parameter' }), placeholder: 'day' }
  ];

  const typeLabel = chartTypes.find(type => type.value === (props.chartType || 'bar'))?.label;
  return (
    <>
      <DataSourceSection
        id="chart.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        rowLimit
        labels={{ rowLimit: t('props.common.limit', { defaultValue: 'Limit' }) }}
      />
      <SpecSection
        {...card}
        id="chart.fields"
        defaultOpen
        titleSlot
        icon={<BarChart3 />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={fields}
        summary={v => [typeLabel, [v.xField, v.yFields].filter(Boolean).join(' → ')].filter(Boolean).join(' · ')}
      />
      <SpecSection
        {...card}
        id="chart.axes"
        icon={<Move />}
        title={t('props.panel.axesSection', { defaultValue: 'Axes' })}
        items={axes}
        summary={v =>
          [v.xAxisLabel, v.yAxisLabel, v.y2Fields ? v.y2AxisLabel : ''].filter(Boolean).join(' · ') ||
          t('props.chart.noAxisTitles', { defaultValue: 'No axis titles' })
        }
      />
      <SpecSection
        {...card}
        id="chart.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        summary={v =>
          [
            v.chartHeight ? `${v.chartHeight} px` : '',
            v.stacked !== 'true'
              ? ''
              : v.stackMode === 'expand'
                ? t('props.chart.stackExpand', { defaultValue: '100 % stacked (shares)' })
                : v.stackMode === 'stream'
                  ? t('props.chart.stackStream', { defaultValue: 'Stream (around a centre line)' })
                  : t('props.histogram.groupModeStacked', { defaultValue: 'Stacked' }),
            v.showLegend !== 'false' ? t('props.chart.legend', { defaultValue: 'Legend' }) : '',
            v.showGrid !== 'false' ? t('props.chart.grid', { defaultValue: 'Grid' }) : ''
          ]
            .filter(Boolean)
            .join(' · ')
        }
      />
      <SpecSection
        {...card}
        id="chart.marks"
        icon={<Flag />}
        title={t('props.chart.marksSection', { defaultValue: 'Marks' })}
        items={markItems}
        summary={v =>
          [
            v.bands ? t('props.chart.band', { defaultValue: 'Band between two edges' }) : '',
            v.referenceLines ? t('props.chart.referenceLines', { defaultValue: 'Thresholds and reference lines' }) : '',
            v.referenceAreas ? t('props.chart.referenceAreas', { defaultValue: 'Reference areas' }) : '',
            v.eventsQuery || v.eventColumn ? t('props.chart.events', { defaultValue: 'Event markers' }) : ''
          ]
            .filter(Boolean)
            .join(' · ') || t('props.chart.noMarks', { defaultValue: 'No marks' })
        }
      />
      <SpecSection
        {...card}
        id="chart.formats"
        icon={<Hash />}
        title={t('props.chart.formatsSection', { defaultValue: 'Formats' })}
        items={formatItems}
        summary={v =>
          [v.yFormat, v.y2Format, v.xFormat].filter(Boolean).join(' · ') ||
          (v.seriesFormats
            ? t('props.chart.seriesFormats', { defaultValue: 'Format per series' })
            : t('props.chart.formatsDefault', { defaultValue: 'As delivered' }))
        }
      />
      <SpecSection
        {...card}
        id="chart.interaction"
        icon={<MousePointerClick />}
        title={t('props.chart.interactionSection', { defaultValue: 'Interaction' })}
        items={interaction}
        summary={v => (clickOptions.find(o => o.value === (v.pointClick || '')) || clickOptions[0]).label}
      />
      <SpecSection
        {...card}
        id="chart.colours"
        icon={<Palette />}
        title={t('props.panel.coloursSection', { defaultValue: 'Colours' })}
        items={colours}
        summary={v =>
          v.colors ||
          (v.mappingListId
            ? t('props.chart.coloursFromList', { defaultValue: 'From the mapping list' })
            : t('props.chart.coloursPalette', { defaultValue: 'Palette' }))
        }
      />
    </>
  );
};
