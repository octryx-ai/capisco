import React from 'react';
import { dayTint, neutralInk, TL_FONT } from '../look/tokens';
import { DAY, majorLabel, tickLabel, toWall, clockLabel } from '../timeScale';
import { fitBandLabel } from '../look/measure';
import type { AxisModel, MarkerView, ViewProps } from './types';

/**
 * Time axis of the styled views: every second local day on a soft tint, day
 * names on top, quiet hairlines on the hour ticks, the tick labels where the
 * view wants them, and one axis line. Neutral greys only - colour is kept for
 * the events.
 */
export const AxisLayer: React.FC<{
  view: Pick<ViewProps, 'theme' | 'plotLeft' | 'plotW' | 'lo' | 'toX' | 'timeZone' | 'locale'>;
  axis: AxisModel;
  /** Top and bottom of the area the day tint and hairlines cover. */
  top: number;
  bottom: number;
  /** Baseline of the day labels and of the tick labels. */
  bandLabelY: number;
  tickLabelY: number;
  /** y of the axis line (none when null). */
  axisY: number | null;
}> = ({ view, axis, top, bottom, bandLabelY, tickLabelY, axisY }) => {
  const { theme, plotLeft, plotW, lo, toX, timeZone, locale } = view;
  const right = plotLeft + plotW;
  const daily = axis.major.unit === 'day';
  return (
    <g fontFamily={TL_FONT} pointerEvents="none">
      {axis.bands.map(band => {
        const x1 = Math.max(plotLeft, toX(band.start));
        const x2 = Math.min(right, toX(band.end));
        if (x2 <= x1) return null;
        const odd = daily && Math.round(toWall(band.start, timeZone) / DAY) % 2 === 1;
        return (
          <g key={`band-${band.start}`}>
            {odd && <rect x={x1} y={top} width={x2 - x1} height={bottom - top} fill={dayTint(theme)} />}
            {toX(band.start) >= plotLeft && <line x1={toX(band.start)} x2={toX(band.start)} y1={top - 18} y2={bottom} stroke={theme.grid} strokeWidth={1} />}
            {(() => {
              // The label stays inside its band, so a range that starts at a month's end never runs two labels together.
              const label = fitBandLabel(majorLabel(Math.max(band.start, lo), axis.major, timeZone, locale), x2 - x1 - 10, 11, 600);
              return label ? (
                <text x={x1 + 6} y={bandLabelY} fontSize={11} fontWeight={600} fill={theme.ink.secondary}>
                  {label}
                </text>
              ) : null;
            })()}
          </g>
        );
      })}
      {axis.ticks.map(tick => {
        const x = toX(tick);
        return (
          <g key={`tick-${tick}`}>
            <line x1={x} x2={x} y1={top} y2={bottom} stroke={theme.grid} strokeWidth={1} strokeOpacity={0.55} />
            {x + 30 < right && (
              <text x={x + 3} y={tickLabelY} fontSize={10.5} fill={theme.ink.muted}>
                {tickLabel(tick, axis.step, timeZone, locale)}
              </text>
            )}
          </g>
        );
      })}
      {axisY !== null && <line x1={plotLeft} x2={right} y1={axisY} y2={axisY} stroke={neutralInk(theme)} strokeWidth={1} />}
    </g>
  );
};

/**
 * Markers (alert time, now ...): a thin rule in the marker colour (dashed for
 * now) and a label chip at its top. The chip flips to the left of the rule
 * near the right edge.
 */
export const MarkerLayer: React.FC<{
  view: Pick<ViewProps, 'theme' | 'plotLeft' | 'plotW' | 'toX' | 'timeZone' | 'locale'>;
  markers: MarkerView[];
  chipY: number;
  top: number;
  bottom: number;
  measure: (text: string) => number;
}> = ({ view, markers, chipY, top, bottom, measure }) => {
  const { theme, plotLeft, plotW, toX, timeZone, locale } = view;
  return (
    <g fontFamily={TL_FONT} pointerEvents="none">
      {markers.map(m => {
        const x = toX(m.time);
        const text = [m.label, clockLabel(m.time, timeZone, locale)].filter(Boolean).join(' · ');
        const w = measure(text) + 14;
        const left = x + w + 2 > plotLeft + plotW ? x - w : x;
        return (
          <g key={`marker-${m.key}`}>
            <line x1={x} x2={x} y1={top} y2={bottom} stroke={m.color} strokeWidth={1} strokeDasharray={m.now ? '3 3' : undefined} strokeOpacity={0.9} />
            <rect x={left} y={chipY} width={w} height={16} rx={8} fill={theme.surface} stroke={m.color} strokeWidth={1} />
            <text x={left + w / 2} y={chipY + 11.5} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={m.color}>
              {text}
            </text>
          </g>
        );
      })}
    </g>
  );
};

/** The selected event's moment: an accent hairline through the plot and (with a label) a time chip on the axis. */
export const SelectionRule: React.FC<{
  view: Pick<ViewProps, 'theme' | 'plotLeft' | 'plotW'>;
  x: number;
  time: number;
  top: number;
  bottom: number;
  accent: string;
  chip?: { y: number; measure: (text: string) => number; label: (t: number) => string };
}> = ({ view, x, time, top, bottom, accent, chip }) => {
  const text = chip ? chip.label(time) : '';
  const w = chip ? chip.measure(text) + 14 : 0;
  const left = Math.max(view.plotLeft, Math.min(view.plotLeft + view.plotW - w, x - w / 2));
  return (
    <g pointerEvents="none" fontFamily={TL_FONT}>
      <line x1={x} x2={x} y1={top} y2={bottom} stroke={accent} strokeWidth={1} strokeDasharray="2 3" />
      {chip && (
        <>
          <rect x={left} y={chip.y} width={w} height={16} rx={8} fill={accent} />
          <text
            x={left + w / 2}
            y={chip.y + 11.5}
            textAnchor="middle"
            fontSize={10.5}
            fontWeight={600}
            fill={view.theme.mode === 'dark' ? '#16181d' : '#ffffff'}
          >
            {text}
          </text>
        </>
      )}
    </g>
  );
};
