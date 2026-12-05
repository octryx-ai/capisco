import React from 'react';
import { instantLabel, majorLabel, tickLabel } from '../timeScale';
import { fitBandLabel } from '../look/measure';
import type { Pin, TimelineEvent } from '../labelLayout';
import type { HoverTarget, ViewProps } from './types';

/**
 * The classic drawing (timelineStyle empty or 'classic'), unchanged: a dot on
 * the axis per event, a stem and a boxed label below it, labels stacked in
 * rows, bundles where the rows run out.
 */
export const CLASSIC = { PAD_X: 12, BAND_Y: 13, TICK_Y: 31, AXIS_Y: 42, FIRST_ROW_Y: 56, ROW_H: 24, BOX_H: 18, LABEL_FONT: 11 } as const;

export const classicHeight = (rows: number) => CLASSIC.FIRST_ROW_Y + Math.max(3, rows) * CLASSIC.ROW_H + 6;

/** The most frequent category of a cluster (its colour). */
export const dominant = (events: TimelineEvent[]): string => {
  const counts = new Map<string, number>();
  let best = events[0]?.category || '',
    bestCount = 0;
  events.forEach(e => {
    const n = (counts.get(e.category) || 0) + 1;
    counts.set(e.category, n);
    if (n > bestCount) {
      best = e.category;
      bestCount = n;
    }
  });
  return best;
};

export const ClassicView: React.FC<
  ViewProps & {
    pins: Pin[];
    height: number;
    visibleCount: number;
    colorOf: (category: string) => string;
    inkFor: (color: string) => string;
  }
> = ({
  theme,
  width,
  plotLeft,
  plotW,
  lo,
  hi,
  toX,
  axis,
  markers,
  timeZone,
  locale,
  selected,
  onHover,
  onActivate,
  t,
  pins,
  height,
  visibleCount,
  colorOf,
  inkFor
}) => {
  const { BAND_Y, TICK_Y, AXIS_Y, FIRST_ROW_Y, ROW_H, BOX_H, LABEL_FONT } = CLASSIC;
  const target = (pin: Pin): HoverTarget => pin;
  return (
    <svg
      width={width}
      height={height}
      style={{ display: 'block' }}
      role="img"
      aria-label={t('widget.eventtimeline.ariaSummary', {
        defaultValue: '{{count}} events from {{from}} to {{to}}',
        count: visibleCount,
        from: instantLabel(lo, timeZone, locale),
        to: instantLabel(hi, timeZone, locale)
      })}
    >
      {/* day / month bands with their labels */}
      {axis.bands.map((band, i) => {
        const x = Math.max(plotLeft, toX(band.start));
        const x2 = Math.min(plotLeft + plotW, toX(band.end));
        return (
          <g key={`band-${band.start}`}>
            {i > 0 || toX(band.start) >= plotLeft ? (
              <line x1={toX(band.start)} x2={toX(band.start)} y1={0} y2={height} stroke={theme.axis} strokeWidth={1} />
            ) : null}
            {(() => {
              const label = fitBandLabel(majorLabel(Math.max(band.start, lo), axis.major, timeZone, locale), x2 - x - 8, 11, 400);
              return label ? (
                <text x={x + 4} y={BAND_Y} fontSize={11} fill={theme.ink.secondary}>
                  {label}
                </text>
              ) : null;
            })()}
          </g>
        );
      })}
      {/* ticks: hairlines through the plot, labels above the axis */}
      {axis.ticks.map(tick => {
        const x = toX(tick);
        return (
          <g key={`tick-${tick}`}>
            <line x1={x} x2={x} y1={TICK_Y - 10} y2={height} stroke={theme.grid} strokeWidth={1} />
            {x + 34 < plotLeft + plotW && (
              <text x={x + 3} y={TICK_Y} fontSize={10.5} fill={theme.ink.muted}>
                {tickLabel(tick, axis.step, timeZone, locale)}
              </text>
            )}
          </g>
        );
      })}
      <line x1={plotLeft} x2={plotLeft + plotW} y1={AXIS_Y} y2={AXIS_Y} stroke={theme.axis} strokeWidth={1.5} />
      {/* markers: alert time, now ... (lines behind the pins, labels on top) */}
      {markers.map(m => (
        <line
          key={`marker-${m.key}`}
          x1={toX(m.time)}
          x2={toX(m.time)}
          y1={AXIS_Y - 14}
          y2={height}
          stroke={m.color}
          strokeWidth={1.5}
          strokeDasharray={m.now ? '4 3' : undefined}
          pointerEvents="none"
        />
      ))}
      {/* stems behind every label box, so a long stem never crosses a label */}
      {pins.map(pin =>
        pin.label ? (
          <line
            key={`stem-${pin.id}`}
            x1={pin.x}
            x2={pin.x}
            y1={AXIS_Y}
            y2={FIRST_ROW_Y + pin.row * ROW_H}
            stroke={pin.cluster ? colorOf(dominant(pin.events)) : colorOf(pin.events[0].category)}
            strokeWidth={1}
            pointerEvents="none"
          />
        ) : null
      )}
      {/* pins: label box and dot */}
      {pins.map(pin => {
        const color = pin.cluster ? colorOf(dominant(pin.events)) : colorOf(pin.events[0].category);
        const boxY = FIRST_ROW_Y + pin.row * ROW_H;
        const isSelected = selected === pin.id;
        return (
          <g
            key={pin.id}
            data-pin={pin.id}
            role="button"
            tabIndex={0}
            style={{ cursor: 'pointer', outline: 'none' }}
            aria-label={
              pin.cluster
                ? t('widget.eventtimeline.cluster', { defaultValue: '{{count}} events', count: pin.events.length })
                : `${instantLabel(pin.events[0].time, timeZone, locale)} ${pin.label}`
            }
            onClick={() => onActivate(target(pin))}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onActivate(target(pin));
              }
            }}
            onPointerEnter={event => onHover(target(pin), event.clientX, event.clientY)}
            onPointerMove={event => onHover(target(pin), event.clientX, event.clientY)}
            onPointerLeave={() => onHover(null)}
          >
            {pin.label && (
              <>
                <rect x={pin.left} y={boxY} width={pin.width} height={BOX_H} rx={3} fill={theme.surface} stroke={color} strokeWidth={isSelected ? 2 : 1} />
                <text
                  x={pin.left + pin.width / 2}
                  y={boxY + 13}
                  textAnchor="middle"
                  fontSize={LABEL_FONT}
                  fontWeight={pin.cluster || isSelected ? 600 : 500}
                  fill={inkFor(color)}
                >
                  {pin.label}
                </text>
              </>
            )}
            <circle cx={pin.x} cy={AXIS_Y} r={pin.cluster ? 6 : isSelected ? 5.5 : 4} fill={color} stroke={theme.surface} strokeWidth={pin.cluster ? 2 : 1.5} />
            {/* generous hit area on the dot */}
            <circle cx={pin.x} cy={AXIS_Y} r={10} fill="transparent" />
          </g>
        );
      })}
      {/* marker flags at the top of their line; the names stand in the legend row */}
      {markers.map(m => (
        <g key={`marker-flag-${m.key}`}>
          <path d={`M${toX(m.time)},${AXIS_Y - 14} l7,3.5 l-7,3.5 z`} fill={m.color} />
          <title>{[m.label, instantLabel(m.time, timeZone, locale)].filter(Boolean).join(' · ')}</title>
        </g>
      ))}
    </svg>
  );
};
