import { useChartRows } from './useChartRows';
import { useChartSeries } from './useChartSeries';
import { useChartAxes } from './useChartAxes';
import { useChartPlotPresentation } from './useChartPlotPresentation';
import { getChartDirectLabels } from './getChartDirectLabels';
import { getChartPointInteractions } from './getChartPointInteractions';
import { getChartMarks } from './getChartMarks';
import { recordDate } from '../recordtimeline/recordDate';
import React, { useState, useRef, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ResponsiveContainer } from 'recharts';
import { parseChartOptions } from './chartOptions';
import { toneStyle } from './overlays';
import { useCrossFilters } from '../../crossfilter/state';
import { usePagePresentation } from '../../utils/usePagePresentation';
import { ComponentRenderProps } from '../registry';
import { usePageQuery } from '../../hooks/usePageData';
import { resolveI18n, substituteVarsInTitle } from '../../utils/textResolve';
import { needsTenants, useTenants } from '../../utils/tenants';
import { ChartFrame, LegendEntry, useVizTheme } from '../../viz';
import { chartExportMenuItems } from './chartExportMenu';
import { ChartSinglePointSummary } from './ChartSinglePointSummary';
import { ChartFrameActions } from './ChartFrameActions';
import { chartTableTwin } from './chartTableTwin';

/**
 * Declarative chart widget: dataset + SQL query + mapping (xField, yFields) + chart type, with ${param.x} and ${field}
 * placeholders from the selected row. It follows the shared viz foundation: palette colours in a fixed series order,
 * series beyond eight bundled as "other", one y axis by default.
 */

/** From nine series on, colouring stops - the rest is bundled. */

export const ChartComponent: React.FC<ComponentRenderProps> = ({ component, editMode, pageId }) => {
  const { t, i18n } = useTranslation();
  /** The rendering options added for Superset parity (chartOptions.ts) - all default to the old picture. */
  const opts = useMemo(() => parseChartOptions(component.properties), [component.properties]);
  /** the page cross-filters - the ones this chart set are shown as its choice (crossfilter/*) */
  const crossFilters = useCrossFilters();
  const presentation = usePagePresentation();
  const plotRef = useRef<HTMLDivElement>(null);
  /** drag zoom: the selected index range, and the drag in progress */
  const [zoomRange, setZoomRange] = useState<[number, number] | null>(null);
  const [drag, setDrag] = useState<{ a: any; b: any } | null>(null);
  const otherLabel: string = t('widget.otherCategory', { defaultValue: 'Other' });
  /** A series on the second axis says so next to its name, unless markRightAxis is 'false'. */
  const markRight = component.properties?.markRightAxis !== 'false' && component.properties?.markRightAxis !== false;
  const rightAxisLabel = (label: string): string => (markRight ? t('widget.chart.rightAxisLabel', { defaultValue: '{{label}} (right)', label }) : label);
  const theme = useVizTheme();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /**
   * The query is waiting for a row selection - then the tile is not empty, it
   * simply has not had its turn. "No data" would be a false statement here:
   * nothing was queried, because nothing has been selected yet.
   */
  const [waitingForSelection, setWaitingForSelection] = useState(false);
  const lastQueryRef = useRef<string | null>(null);

  const chartType = component.properties?.chartType || 'bar';
  // Existing charts retain their previous curve until the Builder explicitly changes it.
  // 'step' draws a step line (states, limits): the value holds until the next point.
  const lineInterpolation =
    component.properties?.lineInterpolation === 'linear' ? 'linear' : component.properties?.lineInterpolation === 'step' ? 'stepAfter' : 'monotone';
  const xField = component.properties?.xField || '';
  const yFields: string[] = (component.properties?.yFields || '')
    .split(',')
    .map((f: string) => f.trim())
    .filter(Boolean);
  // Second Y axis (right) as explicit opt-in, e.g. a RATE next to volume
  const y2Fields: string[] = (component.properties?.y2Fields || '')
    .split(',')
    .map((f: string) => f.trim())
    .filter(Boolean);
  const y2ChartType = component.properties?.y2ChartType || 'line';
  // A custom colour list stays possible (a tenant's brand guidelines),
  // otherwise the checked palette with its fixed series order applies.
  const colors: string[] = (component.properties?.colors || '')
    .split(',')
    .map((c: string) => c.trim())
    .filter(Boolean);
  // stacked='true' (old switch) = stackMode 'normal'; stackMode adds 100 % (expand) and stream.
  const stacked = opts.stackMode !== 'none';
  const showLegend = component.properties?.showLegend !== 'false';
  const showGrid = component.properties?.showGrid !== 'false';
  // Axis titles. Without them the viewer has to guess what the horizontal axis shows: a bare range like "0
  // ... 144" does not say what is being measured.
  const xDisplay = (value: unknown) =>
    component.properties?.xValueType === 'timestamp'
      ? recordDate(value, i18n.resolvedLanguage || i18n.language || 'en', component.properties?.xTimeZone, true)
      : String(value ?? '');
  const xAxisLabel = resolveI18n(component.properties?.xAxisLabel || '', t).trim();
  const yAxisLabel = resolveI18n(component.properties?.yAxisLabel || '', t).trim();
  const y2AxisLabel = (component.properties?.y2AxisLabel || '').trim();
  // Display names of the series ({"field": "t:key"}): the legend and the
  // tooltip otherwise show the bare column name, in no language at all.
  const seriesLabels = useMemo<Record<string, string>>(() => {
    try {
      const raw = JSON.parse(String(component.properties?.seriesLabels || '{}'));
      return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    } catch {
      return {};
    }
  }, [component.properties?.seriesLabels]);
  const seriesName = (key: string): string => {
    if (seriesLabels[key]) return resolveI18n(seriesLabels[key], t);
    const meta = columnMeta.get(key);
    if (!meta?.label) return key;
    const label = resolveI18n(String(meta.label), t);
    // A comparison column carries its metric's label; name the offset so it differs from the current value.
    const offset = meta.role === 'compare' ? /^(\d+)\s*(day|week|month|year)s?$/i.exec(String(meta.offset || '')) : null;
    if (!offset) return label;
    const unit = t(`widget.chart.offsetUnit.${offset[2].toLowerCase()}`, { count: Number(offset[1]), defaultValue: `{{count}} ${offset[2].toLowerCase()}(s)` });
    return t('widget.chart.compareSeries', { series: label, offset: unit, defaultValue: '{{series}} · {{offset}} earlier' });
  };

  // The preferred path: a named page query - run centrally, cached, and
  // re-run by itself when the selection or the filters change.
  const pageQuery = usePageQuery(component.properties?.queryName);
  /**
   * Column description of a chart page query (role,
   * label, format per answer column), when the data layer passes it on the
   * handle. Absent for SQL queries - then nothing changes.
   */
  const columnMeta = useMemo(() => {
    const handle = pageQuery as any;
    const cols = handle?.chart?.columns ?? handle?.columns;
    const map = new Map<string, { label?: string; format?: string; role?: string; offset?: string }>();
    if (Array.isArray(cols))
      cols.forEach((c: any) => {
        if (c && typeof c.name === 'string') map.set(c.name, c);
      });
    return map;
  }, [(pageQuery as any)?.chart, (pageQuery as any)?.columns]);

  /** Turn the y columns into numbers - a NUMERIC column arrives as a string. */
  const { parseNumericFields } = useChartRows({
    yFields,
    y2Fields,
    component,
    pageQuery,
    setError,
    editMode,
    setData,
    t,
    setWaitingForSelection,
    lastQueryRef,
    setLoading
  });

  // If the title names a tenant (${tenant.clientid}), the tile has to repaint
  // once the register has arrived - otherwise the bare id would stay.
  useTenants(needsTenants(component.content));

  // Titles may refer to the selection ("... - interval: ${measure_interval}").
  // Without a selection the addition and its label are dropped instead of
  // leaving "interval: " behind - see substituteVarsInTitle.
  const title = substituteVarsInTitle(resolveI18n(component.content, t), (window as any)[component.properties?.listenTo || 'capiscoSelectedRow']);
  // Data from the named page query takes precedence; numeric columns partly
  // arrive from Postgres as text and are parsed here as on our own path.
  const {
    seriesField,
    valueField,
    seriesDefs,
    y2Defs,
    isPie,
    plotData,
    hasY2,
    horizontal,
    effX,
    effY,
    effectiveData,
    labelFrom,
    colorFor,
    stackable,
    chosenX,
    DIMMED,
    stackOffset,
    seriesChosen,
    chosen,
    xChosen,
    effectiveError,
    rawData,
    seriesNote
  } = useChartSeries({
    pageQuery,
    parseNumericFields,
    data,
    error,
    component,
    xField,
    yFields,
    editMode,
    opts,
    crossFilters,
    y2Fields,
    colors,
    theme,
    seriesName,
    seriesLabels,
    t,
    pageId,
    chartType,
    otherLabel
  });

  // ---- formats per series and axis (viz/seriesFormat). No format = the old rendering.
  const {
    pieData,
    bandDefs,
    thresholdDefs,
    formatText,
    pieValueKey,
    eventInfo,
    formatValue,
    hasXFormatter,
    xText,
    allDefs,
    drawData,
    profiles,
    zoomed,
    refAreas,
    yScale,
    leftSpec,
    y2Scale,
    rightSpec,
    staticLines,
    logInfo,
    fullData,
    pieNote
  } = useChartAxes({
    presentation,
    seriesField,
    valueField,
    opts,
    y2Fields,
    columnMeta,
    seriesDefs,
    y2Defs,
    xDisplay,
    component,
    isPie,
    plotData,
    zoomRange,
    theme,
    t,
    hasY2,
    horizontal,
    effX,
    effY,
    effectiveData,
    labelFrom,
    colorFor,
    otherLabel,
    stacked,
    stackable
  });

  const legend: LegendEntry[] | undefined = showLegend
    ? isPie
      ? pieData.map(s => ({ label: s.name, color: s.color }))
      : [
          ...seriesDefs.map(s => ({ label: s.label, color: s.color })),
          ...y2Defs.map(s => ({ label: rightAxisLabel(s.label), color: s.color })),
          // only when configured: the band and the column thresholds name themselves
          // the band swatch is a wash like the band itself, so it does not read as a second series
          ...bandDefs.map(b => ({ label: b.name, color: /^#[0-9a-f]{6}$/i.test(b.color) ? `${b.color}55` : b.color })),
          ...thresholdDefs.map(d => ({ label: d.name, color: toneStyle(theme, d.tone).color }))
        ]
    : undefined;

  /** Table format of a series: a format the table twin knows, else the old 'decimal'. */
  const { tableColumns, tableRows } = chartTableTwin({
    t,
    isPie,
    pieData,
    effX,
    pieValueKey,
    seriesDefs,
    y2Defs,
    bandDefs,
    thresholdDefs,
    eventInfo,
    plotData,
    formatText,
    rightAxisLabel
  });

  // In dark rendering the gaps between series sit at the lower bound - from
  // four lines on, direct labels are needed, not just the legend.
  const { margin, richTooltip, tooltipElement, tooltipProps, axisProps, axisTitle, needDirectLabels } = useChartPlotPresentation({
    isPie,
    seriesDefs,
    chartType,
    component,
    opts,
    horizontal,
    formatText,
    formatValue,
    plotData,
    hasY2,
    y2AxisLabel,
    xAxisLabel,
    yAxisLabel,
    theme,
    y2Defs,
    rightAxisLabel,
    bandDefs,
    thresholdDefs,
    t,
    hasXFormatter,
    xText
  });

  const { directLabels } = getChartDirectLabels({
    seriesDefs,
    theme
  });

  // ---- point click: the hook for drill to detail / cross filter (pointClick.ts). Only with pointClick set.
  const { clickable, onPoint, needsComposed, widestX, dragHandlers, axisIds, valueAxisProps, angle, xBand, markOf, activeDotFor, valueLabelFor, defaultMark } =
    getChartPointInteractions({
      opts,
      allDefs,
      isPie,
      pieValueKey,
      labelFrom,
      y2Defs,
      component,
      pageId,
      chartType,
      effX,
      seriesField,
      valueField,
      effY,
      theme,
      drawData,
      formatText,
      formatValue,
      horizontal,
      hasY2,
      bandDefs,
      thresholdDefs,
      profiles,
      hasXFormatter,
      xText,
      drag,
      zoomed,
      zoomRange,
      setZoomRange,
      setDrag
    });

  const { renderChart } = getChartMarks({
    isPie,
    pieData,
    effectiveData,
    effX,
    pieValueKey,
    margin,
    opts,
    theme,
    clickable,
    onPoint,
    chosenX,
    DIMMED,
    formatText,
    formatValue,
    t,
    richTooltip,
    tooltipElement,
    tooltipProps,
    needsComposed,
    chartType,
    hasY2,
    stacked,
    horizontal,
    widestX,
    drawData,
    stackOffset,
    dragHandlers,
    showGrid,
    refAreas,
    axisIds,
    axisProps,
    valueAxisProps,
    yScale,
    leftSpec,
    xAxisLabel,
    axisTitle,
    hasXFormatter,
    xText,
    angle,
    xBand,
    yAxisLabel,
    y2AxisLabel,
    y2Scale,
    rightSpec,
    bandDefs,
    seriesDefs,
    markOf,
    lineInterpolation,
    seriesName,
    seriesChosen,
    activeDotFor,
    valueLabelFor,
    chosen,
    xChosen,
    y2Defs,
    y2ChartType,
    defaultMark,
    thresholdDefs,
    staticLines,
    profiles,
    eventInfo,
    drag,
    needDirectLabels,
    directLabels
  });

  if (!isPie && effectiveData.length === 1 && component.properties?.singlePointMode === 'summary' && !effectiveError && !loading && !pageQuery.loading) {
    return (
      <ChartSinglePointSummary
        point={effectiveData[0]}
        theme={theme}
        t={t}
        title={title}
        effX={effX}
        effY={effY}
        seriesDefs={seriesDefs}
        yAxisLabel={yAxisLabel}
        xDisplay={xDisplay}
        properties={component.properties}
      />
    );
  }

  // ---- export (frame menu) and zoom reset: header actions only when configured
  const exportTitle = title || resolveI18n(component.content || '', t) || 'chart';
  const exportColumns = tableColumns.map(c => ({ key: c.key, label: c.label }));
  const menuItems = opts.exportMenu ? chartExportMenuItems({ t, plotRef, exportTitle, legend, theme, exportColumns, tableRows }) : [];
  const frameActions =
    zoomed || menuItems.length > 0 ? <ChartFrameActions theme={theme} t={t} zoomed={zoomed} setZoomRange={setZoomRange} menuItems={menuItems} /> : undefined;
  const optionNotes = [
    logInfo && logInfo.dropped > 0
      ? t('widget.chart.logDropped', { defaultValue: 'Values at or below 0 are not drawn on the logarithmic axis ({{n}}).', n: logInfo.dropped })
      : '',
    eventInfo.outside > 0 ? t('widget.chart.eventsOutside', { defaultValue: 'Events outside the drawn range: {{n}}.', n: eventInfo.outside }) : '',
    opts.zoom === 'drag' && !zoomed && !horizontal && fullData.length > 2 ? t('widget.chart.dragHint', { defaultValue: 'Drag across the chart to zoom.' }) : ''
  ];

  return (
    <div
      ref={plotRef}
      style={{
        width: '100%',
        height: component.properties?.chartHeight ? `${Math.max(100, Math.min(600, Number(component.properties.chartHeight) || 190))}px` : '100%',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        background: theme.surface,
        border: `1px solid ${theme.grid}`,
        borderRadius: 'var(--apb-radius)',
        padding: 8
      }}
    >
      <ChartFrame
        theme={theme}
        title={title}
        subtitle={[
          resolveI18n(component.properties?.sourceNotice || '', t),
          rawData.length === 1 ? resolveI18n(component.properties?.singlePointNotice || '', t) : ''
        ]
          .filter(Boolean)
          .join(' · ')}
        titleIcon={component.properties?.titleIcon}
        titleIconColor={component.properties?.titleIconColor}
        legend={legend}
        loading={loading || pageQuery.loading}
        error={effectiveError}
        empty={effectiveData.length === 0 || (isPie ? pieData.length === 0 : seriesDefs.length === 0)}
        emptyText={waitingForSelection ? t('table.selectRow', { defaultValue: 'Please select a row' }) : t('chart.noData', { defaultValue: 'No data' })}
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={[isPie ? pieNote : seriesNote, pageQuery.exists && pageQuery.truncated ? t('chartSource.chartSourceTruncated') : '', ...optionNotes]
          .filter(Boolean)
          .join(' · ')}
        actions={frameActions}
      >
        <ResponsiveContainer width="100%" height="100%">
          {renderChart()}
        </ResponsiveContainer>
      </ChartFrame>
    </div>
  );
};
