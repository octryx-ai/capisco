import React from 'react';
import { Area, Line, ReferenceArea, ReferenceLine } from 'recharts';
import { MARKS, VizTheme } from '../../viz';
import type { BandDef, ReferenceAreaDef, ReferenceLineDef, Tone } from './chartOptions';
import type { EventMark } from './chartData';
import { bandValue } from './chartData';

/**
 * Marks drawn on the chart that are not data series: bands, thresholds, reference areas and event markers, as plain
 * functions returning recharts elements because recharts finds children by element type. Status is never colour alone:
 * every tone has its own dash pattern and every mark its text label.
 */

export interface ToneStyle { color: string; dash: string; fill: string; fillOpacity: number }

export const toneStyle = (theme: VizTheme, tone: Tone): ToneStyle => {
  switch (tone) {
    case 'critical': return { color: theme.status.critical, dash: '6 3', fill: theme.status.critical, fillOpacity: 0.08 };
    case 'warning': return { color: theme.status.warning, dash: '3 3', fill: theme.status.warning, fillOpacity: 0.08 };
    case 'good': return { color: theme.status.good, dash: '8 3 2 3', fill: theme.status.good, fillOpacity: 0.07 };
    default: return { color: theme.ink.muted, dash: '4 4', fill: theme.ink.muted, fillOpacity: 0.06 };
  }
};

/** Axis ids as the chart uses them: with a second axis 'left' / 'right', else recharts' default. */
export interface AxisIds { left?: string; right?: string }

const labelStyle = (theme: VizTheme): React.CSSProperties => ({
  fill: theme.ink.secondary,
  fontFamily: MARKS.fontFamily,
  fontSize: MARKS.labelFontSize
});

/**
 * A band as a range area: one wash between low and high, no outline - it is
 * context ("the usual range"), the series line on top stays the figure.
 */
export const bandElements = (bands: Array<BandDef & { key: string; color: string; name: string; axisId?: string }>) =>
  bands.map((b) => (
    <Area
      key={`band:${b.key}`}
      dataKey={(row: any) => bandValue(row, b)}
      name={b.name}
      {...(b.axisId ? { yAxisId: b.axisId } : {})}
      type="linear"
      stroke="none"
      fill={b.color}
      fillOpacity={0.16}
      isAnimationActive={false}
      dot={false}
      activeDot={false}
      legendType="none"
      connectNulls={false}
    />
  ));

/**
 * Thresholds that follow a column per x: a dashed STEP line (a limit holds
 * until it changes), in the tone colour, with its label in the legend.
 */
export const thresholdSeriesElements = (
  theme: VizTheme,
  defs: Array<ReferenceLineDef & { key: string; name: string; axisId?: string }>
) =>
  defs.map((d) => {
    const s = toneStyle(theme, d.tone);
    return (
      <Line
        key={`threshold:${d.key}`}
        dataKey={d.field!}
        name={d.name}
        {...(d.axisId ? { yAxisId: d.axisId } : {})}
        type="stepAfter"
        stroke={s.color}
        strokeWidth={1.5}
        strokeDasharray={s.dash}
        dot={false}
        activeDot={false}
        isAnimationActive={false}
        legendType="none"
      />
    );
  });

/**
 * Static reference lines. horizontal = the bar layout is lying (values on the
 * x axis): a value line is then vertical and a category line horizontal.
 */
export const referenceLineElements = (
  theme: VizTheme,
  defs: ReferenceLineDef[],
  o: { axisIds: AxisIds; horizontal: boolean; formatValue: (axis: 'y' | 'y2', v: number) => string }
) =>
  defs.filter((d) => !d.field && d.value !== undefined).map((d, i) => {
    const s = toneStyle(theme, d.tone);
    const isValue = d.axis !== 'x';
    const text = d.label ?? (isValue && typeof d.value === 'number' ? o.formatValue(d.axis as 'y' | 'y2', d.value) : String(d.value));
    const axisId = d.axis === 'y2' ? o.axisIds.right : o.axisIds.left;
    const along = isValue !== o.horizontal ? { y: d.value as any } : { x: d.value as any };
    return (
      <ReferenceLine
        key={`ref:${i}`}
        {...along}
        {...(axisId ? { yAxisId: axisId } : {})}
        stroke={s.color}
        strokeWidth={1.5}
        strokeDasharray={s.dash}
        ifOverflow="hidden"
        label={{ value: text, position: isValue !== o.horizontal ? 'insideTopRight' : 'insideTopLeft', style: labelStyle(theme) } as any}
      />
    );
  });

/**
 * Reference areas. Drawn twice: the wash BEHIND the series (labelsOnly false)
 * and the label pass ABOVE them (labelsOnly true, an invisible area that only
 * carries the label) - otherwise a bar covers the name of the window.
 */
export const referenceAreaElements = (
  theme: VizTheme,
  defs: ReferenceAreaDef[],
  o: { axisIds: AxisIds; horizontal: boolean; labelsOnly?: boolean }
) =>
  defs.filter((d) => !o.labelsOnly || d.label).map((d, i) => {
    const s = toneStyle(theme, d.tone);
    const isValue = d.axis !== 'x';
    const axisId = d.axis === 'y2' ? o.axisIds.right : o.axisIds.left;
    const onY = isValue !== o.horizontal;
    const range = onY ? { y1: d.from as any, y2: d.to as any } : { x1: d.from as any, x2: d.to as any };
    return (
      <ReferenceArea
        key={`area${o.labelsOnly ? '-label' : ''}:${i}`}
        {...range}
        {...(axisId ? { yAxisId: axisId } : {})}
        fill={o.labelsOnly ? 'none' : s.fill}
        fillOpacity={o.labelsOnly ? 0 : s.fillOpacity * 1.6}
        stroke={o.labelsOnly ? 'none' : s.color}
        strokeOpacity={0.5}
        strokeDasharray={s.dash}
        ifOverflow="hidden"
        label={o.labelsOnly && d.label ? ({ value: d.label, position: 'insideTopLeft', style: labelStyle(theme) } as any) : undefined}
      />
    );
  });

/** Marker label: a small diamond at the top of the line, the first label and "+n". */
const EventLabel: React.FC<any> = ({ viewBox, theme, labels, color }) => {
  if (!viewBox) return null;
  const x = viewBox.x as number;
  const y = (viewBox.y as number) + 2;
  const first = labels[0] || '';
  const more = labels.length > 1 ? ` +${labels.length - 1}` : '';
  const text = first.length > 24 ? `${first.slice(0, 23)}…` : first;
  return (
    <g>
      <title>{labels.join('\n')}</title>
      <path d={`M ${x} ${y} l 4 4 l -4 4 l -4 -4 z`} fill={color} stroke={theme.surface} strokeWidth={1} />
      {text && (
        <text x={x + 7} y={y + 4} dominantBaseline="central" style={{ fontFamily: MARKS.fontFamily, fontSize: 11, fill: theme.ink.secondary }}>
          {text + more}
        </text>
      )}
    </g>
  );
};

/**
 * Event markers on the x axis: a thin dashed line with a diamond and the label
 * at the top; a time window as a light area. The full text sits in the SVG
 * title (hover) and in the table twin.
 */
export const eventElements = (theme: VizTheme, marks: EventMark[], horizontal: boolean, axisIds: AxisIds = {}) =>
  horizontal ? [] : marks.map((m, i) => {
    const s = toneStyle(theme, m.tone);
    const color = m.tone === 'neutral' ? theme.ink.secondary : s.color;
    if (m.x2 !== undefined) {
      return (
        <ReferenceArea
          key={`event:${i}`}
          x1={m.x as any}
          x2={m.x2 as any}
          {...(axisIds.left ? { yAxisId: axisIds.left } : {})}
          fill={s.fill}
          fillOpacity={0.08}
          stroke="none"
          ifOverflow="hidden"
          label={<EventLabel theme={theme} labels={m.labels} color={color} />}
        />
      );
    }
    return (
      <ReferenceLine
        key={`event:${i}`}
        x={m.x as any}
        {...(axisIds.left ? { yAxisId: axisIds.left } : {})}
        stroke={color}
        strokeOpacity={0.7}
        strokeWidth={1}
        strokeDasharray="2 3"
        ifOverflow="hidden"
        label={<EventLabel theme={theme} labels={m.labels} color={color} />}
      />
    );
  });
