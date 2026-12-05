import { pinnedColor } from '../vizkit/colors';
import { textMap } from '../vizkit/options';
import { useChartBoxSize } from '../vizkit/useChartBoxSize';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n } from '../../utils/textResolve';
import { ChartFrame, useVizTheme, MARKS, seriesColor, axisTick, niceTicks, formatNumber, tabularNums } from '../../viz';
import type { LegendEntry, TableColumn } from '../../viz';
import { fieldLabel } from '../../utils/fieldLabels';
import { useDatasetWidgetRows } from '../vizkit/useDatasetWidgetRows';
import { SAMPLE_DATA } from './sampleData';
import { OTHER, Point, pointSizeScale, preparePoints, SERIES_CEILING, SIZE_MAX, SIZE_MIN } from './scatterPoints';
import { linearTrend } from './linearTrend';
import { ScatterTooltip } from './ScatterTooltip';
import { showSummary } from '../widgetSummary';

/**
 * Scatter plot for the relationship between two numeric fields, drawn as own SVG so hit testing can be a nearest-point search.
 * An 8px dot in recharts demands pixel hunting and violates the 24px minimum hit area.
 */

export const ScatterComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const otherLabel: string = t('widget.otherCategory', { defaultValue: 'Other' });
  const theme = useVizTheme();
  const props = component.properties || {};

  const seriesField = props.seriesField || '';
  const colorMap = useMemo(() => textMap(props.colorMap), [props.colorMap]);
  const sizeField = props.sizeField || '';
  const showTrend = props.showTrend === 'true';
  const dataLimit = Math.max(1, parseInt(props.dataLimit || '2000', 10) || 2000);

  const { rows, loading, error } = useDatasetWidgetRows(component, editMode, SAMPLE_DATA, 2000);
  const xField = props.xField || 'amount';
  const yField = props.yField || 'value';

  // ---------------------------------------------------------------- Preparation
  const prepared = useMemo(
    () => preparePoints(rows, { xField, yField, seriesField, sizeField, dataLimit }),
    [rows, xField, yField, seriesField, sizeField, dataLimit]
  );

  // Groups are nominal: a colorMap pins a value's colour, else fixed slots from the alphabetical group list; the
  // bundled "other" takes the context colour.
  const colorOf = useCallback(
    (name: string): string => {
      if (!seriesField) return seriesColor(theme, 0);
      if (name === OTHER) return theme.deemphasis;
      const idx = prepared.colorOrder.indexOf(name);
      return pinnedColor(theme, colorMap, name) ?? seriesColor(theme, idx < 0 ? 0 : idx);
    },
    [seriesField, prepared.colorOrder, theme, colorMap]
  );

  // Size mapping: radius linearly between 4 and 12px
  const sizeScale = useMemo(() => (sizeField ? pointSizeScale(prepared.shown) : null), [sizeField, prepared.shown]);

  // Simple linear regression for the optional trend line
  const trend = useMemo(() => (!showTrend || prepared.shown.length < 3 ? null : linearTrend(prepared.shown)), [showTrend, prepared.shown]);

  // ---------------------------------------------------------------- Axes
  const { ref: boxRef, size } = useChartBoxSize();
  const margin = { top: 10, right: 16, bottom: 32, left: 56 };
  const plotW = Math.max(0, size.w - margin.left - margin.right);
  const plotH = Math.max(0, size.h - margin.top - margin.bottom);

  const axes = useMemo(() => {
    if (prepared.shown.length === 0) return null;
    let xLo = Infinity,
      xHi = -Infinity,
      yLo = Infinity,
      yHi = -Infinity;
    prepared.shown.forEach(p => {
      if (p.x < xLo) xLo = p.x;
      if (p.x > xHi) xHi = p.x;
      if (p.y < yLo) yLo = p.y;
      if (p.y > yHi) yHi = p.y;
    });
    // Zero is NOT forced - a scatter plot shows a relationship, not magnitude.
    const xTicks = niceTicks(xLo, xHi, 5);
    const yTicks = niceTicks(yLo, yHi, 5);
    const span = (ticks: number[], lo: number, hi: number): [number, number] => (ticks.length < 2 ? [lo - 1, hi + 1] : [ticks[0], ticks[ticks.length - 1]]);
    return {
      xTicks,
      yTicks,
      xDomain: span(xTicks, xLo, xHi),
      yDomain: span(yTicks, yLo, yHi)
    };
  }, [prepared.shown]);

  const placed = useMemo(() => {
    if (!axes || plotW <= 0 || plotH <= 0) return [] as Array<Point & { px: number; py: number; r: number }>;
    const [x0, x1] = axes.xDomain;
    const [y0, y1] = axes.yDomain;
    const dx = x1 - x0 || 1;
    const dy = y1 - y0 || 1;
    return prepared.shown.map(p => ({
      ...p,
      px: margin.left + ((p.x - x0) / dx) * plotW,
      py: margin.top + plotH - ((p.y - y0) / dy) * plotH,
      r: sizeScale ? sizeScale.radius(p.size) : MARKS.dotRadius
    }));
  }, [axes, plotW, plotH, prepared.shown, sizeScale]);

  // ------------------------------------------------- Nearest-point hit
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const onMove = useCallback(
    (event: React.MouseEvent<SVGSVGElement>) => {
      const el = svgRef.current;
      if (!el || placed.length === 0) return;
      const rect = el.getBoundingClientRect();
      const mx = event.clientX - rect.left;
      const my = event.clientY - rect.top;
      let best = -1;
      let bestDist = Infinity;
      for (let i = 0; i < placed.length; i += 1) {
        const d = (placed[i].px - mx) ** 2 + (placed[i].py - my) ** 2;
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      }
      // Catch radius: half the minimum hit area, so no pixel has to be hunted
      setHover(Math.sqrt(bestDist) <= MARKS.hitTarget ? best : null);
    },
    [placed]
  );

  // ---------------------------------------------------------------- Frame details
  const legend: LegendEntry[] = useMemo(() => {
    if (!seriesField) return [];
    const names = [...prepared.colorOrder];
    if (prepared.shown.some(p => p.series === OTHER)) names.push(OTHER);
    return names.map(name => ({ label: name, color: colorOf(name) }));
  }, [seriesField, prepared.colorOrder, prepared.shown, colorOf]);

  const subtitleParts: string[] = [`${fieldLabel(xField, t)} / ${fieldLabel(yField, t)}`, `n = ${formatNumber(prepared.shown.length)}`];
  if (trend) subtitleParts.push(t('widget.scatter.trendR2', { defaultValue: 'Trend R² = {{value}}', value: formatNumber(trend.r2, 2) }));
  if (sizeScale) {
    subtitleParts.push(
      t('widget.scatter.sizeScale', {
        defaultValue: 'Point size {{min}}–{{max}}px ≙ {{field}} {{lo}}–{{hi}}',
        min: SIZE_MIN,
        max: SIZE_MAX,
        field: sizeField,
        lo: formatNumber(sizeScale.lo, Number.isInteger(sizeScale.lo) ? 0 : 2),
        hi: formatNumber(sizeScale.hi, Number.isInteger(sizeScale.hi) ? 0 : 2)
      })
    );
  }

  const notes: string[] = [];
  if (prepared.stride > 1) {
    notes.push(
      t('widget.pointsThinned', {
        defaultValue: 'Truncated: {{shown}} of {{all}} points drawn (thinned out evenly, every {{stride}}. point; limit {{limit}}).',
        shown: formatNumber(prepared.shown.length),
        all: formatNumber(prepared.points.length),
        stride: prepared.stride,
        limit: formatNumber(dataLimit)
      })
    );
  }
  if (prepared.dropped > 0) {
    notes.push(
      t('widget.groupsBundledSeries', {
        defaultValue: '{{n}} more groups are bundled into "{{other}}" (at most {{max}} series).',
        n: prepared.dropped,
        other: otherLabel,
        max: SERIES_CEILING
      })
    );
  }

  const tableColumns: TableColumn[] = [
    { key: 'x', label: fieldLabel(xField, t), align: 'right' },
    { key: 'y', label: fieldLabel(yField, t), align: 'right' },
    ...(seriesField ? [{ key: 'series', label: fieldLabel(seriesField, t), align: 'left' as const }] : []),
    ...(sizeField ? [{ key: 'size', label: fieldLabel(sizeField, t), align: 'right' as const }] : [])
  ];
  const tableRows = useMemo(() => prepared.shown.map(p => ({ x: p.x, y: p.y, series: p.series || '-', size: p.size })), [prepared.shown]);

  const active = hover !== null ? placed[hover] : null;
  const clipId = 'scatter-clip-' + component.id;
  const clipUrl = 'url(#' + clipId + ')';

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        padding: 8,
        boxSizing: 'border-box',
        background: theme.surface,
        border: `1px solid ${theme.grid}`,
        borderRadius: 'var(--apb-radius)'
      }}
    >
      <ChartFrame
        theme={theme}
        title={resolveI18n(component.content, t) || t('widget.scatter.title', { defaultValue: 'Scatter plot' })}
        showSummary={showSummary(component.properties)}
        summary={subtitleParts.join(' · ')}
        legend={legend}
        loading={loading}
        error={error}
        empty={prepared.shown.length === 0 && !loading}
        emptyText={t('widget.scatter.noPairs', { defaultValue: 'No value pairs that can be evaluated' })}
        tableColumns={tableColumns}
        tableRows={tableRows}
        truncatedNote={notes.length > 0 ? notes.join(' ') : undefined}
      >
        <div ref={boxRef} style={{ position: 'relative', width: '100%', height: '100%', minHeight: 0 }}>
          {size.w > 0 && size.h > 0 && axes && (
            <svg ref={svgRef} width={size.w} height={size.h} onMouseMove={onMove} onMouseLeave={() => setHover(null)} style={{ display: 'block' }}>
              {/* Grid: single-colour hairlines, no dashes */}
              {axes.yTicks.map(v => {
                const y = margin.top + plotH - ((v - axes.yDomain[0]) / (axes.yDomain[1] - axes.yDomain[0] || 1)) * plotH;
                return (
                  <g key={`gy-${v}`}>
                    <line x1={margin.left} x2={margin.left + plotW} y1={y} y2={y} stroke={theme.grid} strokeWidth={MARKS.gridWidth} />
                    <text x={margin.left - 8} y={y + 3} textAnchor="end" fontSize={MARKS.axisFontSize} fill={theme.ink.secondary} style={tabularNums as any}>
                      {axisTick(v)}
                    </text>
                  </g>
                );
              })}
              {axes.xTicks.map(v => {
                const x = margin.left + ((v - axes.xDomain[0]) / (axes.xDomain[1] - axes.xDomain[0] || 1)) * plotW;
                return (
                  <g key={`gx-${v}`}>
                    <line x1={x} x2={x} y1={margin.top} y2={margin.top + plotH} stroke={theme.grid} strokeWidth={MARKS.gridWidth} />
                    <text
                      x={x}
                      y={margin.top + plotH + 16}
                      textAnchor="middle"
                      fontSize={MARKS.axisFontSize}
                      fill={theme.ink.secondary}
                      style={tabularNums as any}
                    >
                      {axisTick(v)}
                    </text>
                  </g>
                );
              })}
              <line
                x1={margin.left}
                x2={margin.left + plotW}
                y1={margin.top + plotH}
                y2={margin.top + plotH}
                stroke={theme.axis}
                strokeWidth={MARKS.gridWidth}
              />

              {/* Trend line: context mark in ink grey, 1px, never in a series colour */}
              {trend &&
                (() => {
                  const [x0, x1] = axes.xDomain;
                  const dy = axes.yDomain[1] - axes.yDomain[0] || 1;
                  const toPx = (xv: number) => margin.left + ((xv - x0) / (x1 - x0 || 1)) * plotW;
                  const toPy = (yv: number) => margin.top + plotH - ((yv - axes.yDomain[0]) / dy) * plotH;
                  const ya = trend.intercept + trend.slope * x0;
                  const yb = trend.intercept + trend.slope * x1;
                  return <line x1={toPx(x0)} y1={toPy(ya)} x2={toPx(x1)} y2={toPy(yb)} stroke={theme.ink.muted} strokeWidth={1} clipPath={clipUrl} />;
                })()}
              <defs>
                <clipPath id={clipId}>
                  <rect x={margin.left} y={margin.top} width={plotW} height={plotH} />
                </clipPath>
              </defs>

              {/* Dots: a ring in the surface colour, so overlaps stay readable */}
              <g clipPath={clipUrl}>
                {placed.map((p, i) => (
                  <circle
                    key={i}
                    cx={p.px}
                    cy={p.py}
                    r={p.r}
                    fill={colorOf(p.series)}
                    fillOpacity={0.85}
                    stroke={theme.surface}
                    strokeWidth={MARKS.surfaceGap}
                  />
                ))}
                {active && (
                  <circle
                    cx={active.px}
                    cy={active.py}
                    r={Math.max(active.r, MARKS.activeDotRadius) + 2}
                    fill="none"
                    stroke={theme.ink.primary}
                    strokeWidth={1}
                  />
                )}
              </g>
            </svg>
          )}

          {active && (
            <ScatterTooltip
              active={active}
              theme={theme}
              size={size}
              xField={xField}
              yField={yField}
              seriesField={seriesField}
              sizeField={sizeField}
              colorOf={colorOf}
              t={t}
            />
          )}
        </div>
      </ChartFrame>
    </div>
  );
};

export default ScatterComponent;
