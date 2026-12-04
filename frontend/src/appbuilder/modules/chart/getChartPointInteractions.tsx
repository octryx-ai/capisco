import type { FormatProfiles } from '../../utils/formatProfiles';
import type { VizTheme } from '../../viz/theme';
import type { ChartOptions, Tone } from './chartOptions';
import type { ContainerComponent } from '../../types/component';
import React from 'react';
import { LabelList } from 'recharts';
import { axisScale } from './chartData';
import { buildPointDetail, dispatchPoint } from './pointClick';
import { axisTickBySpec, parseFormatSpec } from '../../viz/seriesFormat';
import { inkOnFill } from '../../viz/theme';
import { announceSelection } from '../../utils/selection';
import { setPageParam } from '../../utils/pageParams';
import { MARKS, axisTick, formatPercent, textWidth, toNumber } from '../../viz';
import { OTHER_KEY, MAX_SERIES, X_AXIS_BAND } from './chartPlotConstants';
import type { SeriesDef } from './chartSeries';

interface GetChartPointInteractionsOptions {
  opts: ChartOptions;
  allDefs: SeriesDef[];
  isPie: boolean;
  pieValueKey: string;
  labelFrom: (entryKey: string) => string;
  y2Defs: SeriesDef[];
  component: ContainerComponent;
  pageId: number;
  chartType: any;
  effX: any;
  seriesField: any;
  valueField: any;
  effY: string[];
  theme: VizTheme;
  drawData: Record<string, any>[] | { __other__: number }[];
  formatText: (key: string) => string;
  formatValue: (key: string, value: unknown, row?: Record<string, unknown> | null) => string;
  horizontal: boolean;
  hasY2: boolean;
  bandDefs: { key: string; color: string; name: string; axisId: string; low: string; high: string; label?: string; series?: string }[];
  thresholdDefs: { key: string; name: string; axisId: string; axis: 'y' | 'y2' | 'x'; value?: number | string; field?: string; label?: string; tone: Tone }[];
  profiles: FormatProfiles;
  hasXFormatter: boolean;
  xText: (value: unknown) => string;
  drag: { a: any; b: any };
  zoomed: boolean;
  zoomRange: [number, number];
  setZoomRange: React.Dispatch<React.SetStateAction<[number, number]>>;
  setDrag: React.Dispatch<React.SetStateAction<{ a: any; b: any }>>;
}

export function getChartPointInteractions({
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
}: GetChartPointInteractionsOptions) {
  const clickable = !!opts.pointClick;
  const onPoint = (row: any, seriesKey: string | null, x?: unknown) => {
    if (!opts.pointClick || !row) return;
    const def = seriesKey ? allDefs.find(s => s.key === seriesKey) : undefined;
    const series = isPie
      ? { key: pieValueKey, label: labelFrom(pieValueKey), axis: 'left' as const }
      : def
        ? { key: def.key, label: def.label, axis: (y2Defs.some(d => d.key === def.key) ? 'right' : 'left') as 'left' | 'right' }
        : null;
    const detail = buildPointDetail({
      componentId: component.id,
      pageId: pageId ?? null,
      queryName: component.properties?.queryName || null,
      intent: opts.pointClick,
      chartType,
      xKey: effX,
      seriesField: seriesField && valueField ? seriesField : undefined,
      row,
      x,
      series,
      otherKey: OTHER_KEY,
      bundled: effY.slice(MAX_SERIES)
    });
    if (opts.pointClick === 'select') announceSelection({ ...detail.row, ...detail.point.groups }, component.id);
    if (opts.pointClick === 'param' && opts.pointParam) setPageParam(opts.pointParam, detail.point.x);
    dispatchPoint(detail);
  };

  /** Hover dot of a line/area; with pointClick it is the click target. */
  const activeDotFor = (s: SeriesDef): any =>
    clickable
      ? (p: any) => (
          <circle
            cx={p.cx}
            cy={p.cy}
            r={MARKS.activeDotRadius}
            fill={s.color}
            stroke={theme.surface}
            strokeWidth={2}
            style={{ cursor: 'pointer' }}
            onClick={() => onPoint(p.payload, s.key)}
          />
        )
      : { r: MARKS.activeDotRadius, fill: s.color, stroke: theme.surface, strokeWidth: 2 };

  /**
   * Values at the marks (valueLabels): above a bar, at the end of a lying bar,
   * inside a stacked segment (ink chosen for the fill, left out when it does
   * not fit), above a point. Text in ink, never in the series colour.
   */
  const valueLabelFor = (s: SeriesDef, mark: 'bar' | 'line' | 'area', inStack: boolean) => {
    if (opts.valueLabels === 'none') return null;
    let lastIndex = -1;
    for (let i = drawData.length - 1; i >= 0; i--)
      if (toNumber(drawData[i]?.[s.key]) !== null) {
        lastIndex = i;
        break;
      }
    const style = { fontFamily: MARKS.fontFamily, fontSize: MARKS.labelFontSize - 1, fill: theme.ink.secondary };
    return (
      <LabelList
        dataKey={s.key}
        content={(p: any) => {
          const { x, y, width, height, index } = p;
          // stacked marks carry [start, end] as value - the label shows the series value itself
          const value = drawData[index]?.[s.key];
          if (value === null || value === undefined || typeof x !== 'number' || typeof y !== 'number') return null;
          if (opts.valueLabels === 'last' && index !== lastIndex) return null;
          // without a series format a label stays short (1,284 / 12K), like the axis
          const text = parseFormatSpec(formatText(s.key)) ? formatValue(s.key, value, drawData[index]) : axisTick(value);
          if (mark === 'bar') {
            const w = Math.abs(Number(width) || 0),
              h = Math.abs(Number(height) || 0);
            if (inStack) {
              const tw = textWidth(text, MARKS.labelFontSize - 1);
              // a label that does not fit into its segment is left out (the table twin has every value)
              if ((horizontal ? w < tw + 6 : h < 14) || (!horizontal && w < tw)) return null;
              return (
                <text
                  x={x + Number(width) / 2}
                  y={y + Number(height) / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={{ ...style, fill: inkOnFill(s.color) }}
                >
                  {text}
                </text>
              );
            }
            return horizontal ? (
              <text x={x + Number(width) + 4} y={y + Number(height) / 2} dominantBaseline="central" style={style}>
                {text}
              </text>
            ) : (
              <text x={x + Number(width) / 2} y={y - 4} textAnchor="middle" style={style}>
                {text}
              </text>
            );
          }
          return (
            <text x={x} y={y - 9} textAnchor="middle" style={style}>
              {text}
            </text>
          );
        }}
      />
    );
  };

  const defaultMark: 'bar' | 'line' | 'area' = chartType === 'line' ? 'line' : chartType === 'area' ? 'area' : 'bar';
  const markOf = (key: string) => opts.seriesStyles[key]?.mark ?? defaultMark;
  const mixedMarks = allDefs.some(d => opts.seriesStyles[d.key]?.mark !== undefined);
  // the specialised wrappers draw only their own mark type; anything mixed needs ComposedChart
  const needsComposed = hasY2 || mixedMarks || bandDefs.length > 0 || thresholdDefs.length > 0;
  const axisIds = hasY2 ? { left: 'left', right: 'right' } : {};

  /** Props of a value axis from its scale and format; without options exactly the old ticks. */
  const valueAxisProps = (scale: ReturnType<typeof axisScale>, spec: ReturnType<typeof parseFormatSpec>) => ({
    tickFormatter: scale?.share ? (v: any) => formatPercent(v, 0) : spec ? (v: any) => axisTickBySpec(v, spec, { profiles }) : axisTick,
    ...(scale?.ticks ? { ticks: scale.ticks } : {}),
    ...(scale?.domain ? { domain: scale.domain } : {}),
    ...(scale?.scale ? { scale: scale.scale } : {}),
    ...(scale?.allowDataOverflow ? { allowDataOverflow: true } : {}),
    // stream: the baseline wanders, absolute ticks would lie
    ...(scale?.hide ? { tick: false, tickLine: false } : {})
  });

  // x label rotation: the band grows by what the rotated labels need
  const angle = opts.xLabelAngle;
  const xTickTexts = angle || horizontal ? drawData.map(r => (hasXFormatter ? xText(r?.[effX]) : String(r?.[effX] ?? ''))) : [];
  const widestX = xTickTexts.reduce((m, s) => Math.max(m, textWidth(s, MARKS.axisFontSize)), 0);
  const xBand = angle ? Math.round(12 + Math.abs(Math.sin((angle * Math.PI) / 180)) * Math.min(140, widestX)) : X_AXIS_BAND;

  const onMouseUp = () => {
    if (!drag) return;
    const i = drawData.findIndex(r => r?.[effX] === drag.a);
    const j = drawData.findIndex(r => r?.[effX] === drag.b);
    if (i >= 0 && j >= 0 && i !== j) {
      const base = zoomed ? zoomRange![0] : 0;
      setZoomRange([base + Math.min(i, j), base + Math.max(i, j)]);
    }
    setDrag(null);
  };
  const dragHandlers =
    opts.zoom === 'drag' && !horizontal
      ? {
          onMouseDown: (e: any) => {
            if (e && e.activeLabel !== undefined) setDrag({ a: e.activeLabel, b: e.activeLabel });
          },
          onMouseMove: (e: any) => {
            if (drag && e && e.activeLabel !== undefined) setDrag(d => (d ? { ...d, b: e.activeLabel } : d));
          },
          onMouseUp,
          onMouseLeave: () => setDrag(null)
        }
      : {};

  return {
    clickable,
    onPoint,
    needsComposed,
    widestX,
    dragHandlers,
    axisIds,
    valueAxisProps,
    angle,
    xBand,
    markOf,
    activeDotFor,
    valueLabelFor,
    defaultMark
  };
}
