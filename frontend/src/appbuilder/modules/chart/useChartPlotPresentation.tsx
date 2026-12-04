import type { VizTheme } from '../../viz/theme';
import type { ChartOptions, Tone } from './chartOptions';
import type { TFunction } from 'i18next';
import type { ContainerComponent } from '../../types/component';
import { useMemo } from 'react';
import { Tooltip, Label } from 'recharts';
import { toneStyle } from './overlays';
import { RichTooltip } from './ChartTooltip';
import { parseFormatSpec } from '../../viz/seriesFormat';
import { MARKS, PLOT_MARGIN, axisTick, plotMargin, textWidth, tooltipStyle } from '../../viz';
import { Y_AXIS_BAND } from './chartPlotConstants';
import type { SeriesDef } from './chartSeries';

interface UseChartPlotPresentationOptions {
  isPie: boolean;
  seriesDefs: SeriesDef[] | { key: string; label: string; color: string }[];
  chartType: any;
  component: ContainerComponent;
  opts: ChartOptions;
  horizontal: boolean;
  formatText: (key: string) => string;
  formatValue: (key: string, value: unknown, row?: Record<string, unknown> | null) => string;
  plotData: Record<string, any>[] | { __other__: number }[];
  hasY2: boolean;
  y2AxisLabel: any;
  xAxisLabel: string;
  yAxisLabel: string;
  theme: VizTheme;
  y2Defs: SeriesDef[];
  rightAxisLabel: (label: string) => string;
  bandDefs: { key: string; color: string; name: string; axisId: string; low: string; high: string; label?: string; series?: string }[];
  thresholdDefs: { key: string; name: string; axisId: string; axis: 'y' | 'y2' | 'x'; value?: number | string; field?: string; label?: string; tone: Tone }[];
  t: TFunction<'translation', undefined>;
  hasXFormatter: boolean;
  xText: (value: unknown) => string;
}

export function useChartPlotPresentation({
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
}: UseChartPlotPresentationOptions) {
  const needDirectLabels = !isPie && seriesDefs.length >= 4 && (chartType === 'line' || chartType === 'area');

  // The tile's explicit margin settings. Empty = automatic (see plotMargin).
  const marginTopProp = component.properties?.marginTop;
  const marginRightProp = component.properties?.marginRight;
  const marginBottomProp = component.properties?.marginBottom;
  const randLinks = component.properties?.marginLeft;

  /**
   * The widest direct label - the measure the right margin depends on.
   * Measured in the font it is actually drawn in; an estimate based on
   * character count would be off by double-digit pixels for names containing
   * brackets and slashes.
   */
  const labelWidth = useMemo(
    () => (needDirectLabels ? seriesDefs.reduce((max, s) => Math.max(max, textWidth(s.label)), 0) : 0),
    [needDirectLabels, seriesDefs]
  );

  /**
   * Margin of the plot area. With no setting the automatic computes it from
   * the content; a setting in the properties dialog overrides it.
   */
  /**
   * Value labels need room outside the plot: at the end of the widest lying
   * bar (right), above the highest point (top). Only with valueLabels set.
   */
  const valueLabelRoom = useMemo(() => {
    if (isPie || opts.valueLabels === 'none') return { right: 0, top: 0 };
    if (horizontal) {
      const labelText = (key: string, r: any) => (parseFormatSpec(formatText(key)) ? formatValue(key, r?.[key], r) : axisTick(r?.[key]));
      const widest = (plotData as any[]).reduce(
        (m: number, r: any) => Math.max(m, ...seriesDefs.map(sd => textWidth(labelText(sd.key, r), MARKS.labelFontSize - 1))),
        0
      );
      return { right: Math.ceil(widest), top: 0 };
    }
    return { right: 0, top: 12 };
  }, [isPie, opts.valueLabels, horizontal, plotData, seriesDefs, opts.seriesFormats, opts.yFormat]);

  const margin = useMemo(() => {
    const m = plotMargin({
      base: isPie ? PLOT_MARGIN.circleBase : PLOT_MARGIN.base,
      labelWidth: Math.max(labelWidth, valueLabelRoom.right),
      // The direct labels lie over the right-hand axis band - that strip is
      // exactly why the fixed 64 was enough until now.
      rightBand: hasY2 ? Y_AXIS_BAND + (y2AxisLabel ? MARKS.axisTitleSpace : 0) : 0,
      // A pie has no axes - so there is no title strip there either.
      titleBelow: !isPie && !!xAxisLabel,
      titleLeft: !isPie && !!yAxisLabel,
      // The axis band itself now holds the title strip (XAxis.height /
      // YAxis.width). What the band carries, the margin does not book twice.
      titleBandBelow: xAxisLabel ? MARKS.axisTitleSpace : 0,
      titleBandLeft: yAxisLabel ? MARKS.axisTitleSpace : 0,
      override: { top: marginTopProp, right: marginRightProp, bottom: marginBottomProp, left: randLinks }
    });
    const topSet = marginTopProp !== undefined && marginTopProp !== null && String(marginTopProp).trim() !== '';
    return valueLabelRoom.top && !topSet ? { ...m, top: m.top + valueLabelRoom.top } : m;
  }, [isPie, labelWidth, hasY2, xAxisLabel, yAxisLabel, y2AxisLabel, marginTopProp, marginRightProp, marginBottomProp, randLinks, valueLabelRoom]);

  const axisProps = {
    stroke: theme.axis,
    strokeWidth: MARKS.gridWidth,
    tick: { fill: theme.ink.secondary, fontSize: MARKS.axisFontSize, fontFamily: MARKS.fontFamily },
    tickLine: { stroke: theme.axis }
  };

  /**
   * Axis title as a recharts <Label> in the band reserved by XAxis.height or YAxis.width, inked with a text token,
   * never a series colour. textAnchor must come via style, because recharts sets the attribute from the position and a
   * rotated title would otherwise hang at one end.
   */
  const axisTitle = (text: string, position: 'insideBottom' | 'insideLeft' | 'insideRight', angle?: number) => (
    <Label
      value={text}
      position={position}
      angle={angle}
      style={{
        fill: theme.ink.secondary,
        fontFamily: MARKS.fontFamily,
        fontSize: MARKS.axisTitleFontSize,
        fontWeight: MARKS.axisTitleWeight,
        textAnchor: 'middle'
      }}
    />
  );

  const tooltipProps = {
    contentStyle: tooltipStyle(theme),
    itemStyle: { color: theme.ink.primary, fontSize: '11px' },
    labelStyle: { color: theme.ink.secondary, fontSize: '11px', marginBottom: 2 },
    cursor: { fill: theme.grid, fillOpacity: 0.35, stroke: theme.axis },
    formatter: (value: any, name: any, item: any) => {
      // the dataKey says which series (and so which format); without a format this is the old 'decimal', 2
      const key = typeof item?.dataKey === 'string' ? item.dataKey : String(name);
      const text = formatValue(key, value, item?.payload);
      const def = seriesDefs.find(s => s.key === name);
      if (def) return [text, def.label];
      const def2 = y2Defs.find(s => s.key === name);
      return [text, def2 ? rightAxisLabel(def2.label) : String(name)];
    }
  } as any;

  /** Name, colour and kind of a tooltip entry by its dataKey (rich tooltip). */
  const describeEntry = (dataKey: string, entry: any) => {
    const left = seriesDefs.find(s => s.key === dataKey);
    if (left) return { name: left.label, color: left.color, dash: !!opts.seriesStyles[dataKey]?.dash };
    const right = y2Defs.find(s => s.key === dataKey);
    if (right) return { name: rightAxisLabel(right.label), color: right.color, dash: !!opts.seriesStyles[dataKey]?.dash, noTotal: true };
    const band = bandDefs.find(b => b.name === entry?.name);
    if (band) return { name: band.name, color: band.color, noTotal: true };
    const thr = thresholdDefs.find(d => d.field === dataKey);
    if (thr) return { name: thr.name, color: toneStyle(theme, thr.tone).color, dash: true, noTotal: true };
    return null;
  };
  const bandFormatKey = (name: string): string => bandDefs.find(b => b.name === name)?.series || '';
  const richTooltip = opts.tooltipSort !== 'none' || opts.tooltipTotal;
  const tooltipElement = richTooltip ? (
    <Tooltip
      cursor={tooltipProps.cursor}
      content={(p: any) => (
        <RichTooltip
          {...p}
          theme={theme}
          sort={opts.tooltipSort}
          showTotal={opts.tooltipTotal}
          totalLabel={t('widget.chart.total', { defaultValue: 'Total' })}
          labelText={(l: any) => (hasXFormatter ? xText(l) : String(l ?? ''))}
          describe={describeEntry}
          formatValue={(key: string, v: unknown) => formatValue(bandFormatKey(key) || key, v)}
          formatTotal={(v: number) => formatValue(seriesDefs[0]?.key || '', v)}
        />
      )}
    />
  ) : (
    <Tooltip {...tooltipProps} {...(hasXFormatter ? { labelFormatter: xText } : {})} />
  );

  return {
    margin,
    richTooltip,
    tooltipElement,
    tooltipProps,
    axisProps,
    axisTitle,
    needDirectLabels
  };
}
