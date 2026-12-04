import React from 'react';
import { accentColor, neutralInk, TL_FONT } from '../look/tokens';
import { LineGlyph, StatusShape } from '../look/glyphs';
import { measureText } from '../look/measure';
import { bundleSummary } from '../styleModel';
import { shortInstantLabel } from '../timeScale';
import type { Pin } from '../labelLayout';
import { AxisLayer, MarkerLayer, SelectionRule } from './AxisLayer';
import { chipWidth, TRACK, TrackGeometry } from './layouts';
import type { HoverTarget, StyledEvent, ViewProps } from './types';

/**
 * Track: one calm line, every event a light disc with its line icon (category or type), the status as the
 * disc's ring plus a small shape. The value pills take turns above and below and never overlap; where discs
 * would touch, a count chip stands for the bundle (its ring in the worst status, so a critical event never
 * hides in a bundle).
 */
export const TrackView: React.FC<ViewProps & { geometry: TrackGeometry; minimap?: React.ReactNode }> = props => {
  const { theme, width, plotLeft, plotW, axis, markers, timeZone, locale, selected, onHover, onActivate, t, geometry, lo, hi, minimap } = props;
  const { pins, trackY, pillTop } = geometry;
  const accent = accentColor(theme);
  const contentBottom = geometry.minimap ? geometry.minimapTop - TRACK.minimapGap : geometry.height - 4;
  const selectedPin = selected ? pins.find(p => p.id === selected || (!p.cluster && p.events[0]?.id === selected)) : undefined;
  const glyphInk = theme.ink.secondary;
  const target = (pin: Pin): HoverTarget => ({ id: pin.id, cluster: pin.cluster, events: pin.events });
  const handlers = (pin: Pin) => ({
    onClick: () => onActivate(target(pin)),
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onActivate(target(pin));
      }
    },
    onPointerEnter: (event: React.PointerEvent) => onHover(target(pin), event.clientX, event.clientY),
    onPointerMove: (event: React.PointerEvent) => onHover(target(pin), event.clientX, event.clientY),
    onPointerLeave: () => onHover(null)
  });

  return (
    <svg
      width={width}
      height={geometry.height}
      style={{ display: 'block', fontFamily: TL_FONT }}
      role="img"
      aria-label={t('widget.eventtimeline.ariaSummary', {
        defaultValue: '{{count}} events from {{from}} to {{to}}',
        count: pins.reduce((n, p) => n + p.events.length, 0),
        from: shortInstantLabel(lo, timeZone, locale),
        to: shortInstantLabel(hi, timeZone, locale)
      })}
    >
      <AxisLayer view={props} axis={axis} top={TRACK.headerH} bottom={contentBottom} bandLabelY={15} tickLabelY={33} axisY={null} />
      <line x1={plotLeft} x2={plotLeft + plotW} y1={trackY} y2={trackY} stroke={neutralInk(theme)} strokeWidth={1.5} pointerEvents="none" />
      <MarkerLayer
        view={props}
        markers={markers}
        chipY={TRACK.headerH + 3}
        top={TRACK.headerH + 19}
        bottom={contentBottom}
        measure={text => measureText(text, 10.5, 600)}
      />
      {selectedPin && (
        <SelectionRule view={props} x={selectedPin.x} time={selectedPin.events[0].time} top={TRACK.headerH} bottom={contentBottom} accent={accent} />
      )}
      {/* leaders behind pills and discs */}
      <g pointerEvents="none">
        {pins.map(pin => {
          if (pin.cluster || !pin.label || !pin.side) return null;
          const top = pillTop(pin.side, pin.row);
          const y1 = pin.side === 'above' ? trackY - TRACK.discR : trackY + TRACK.discR;
          const y2 = pin.side === 'above' ? top + TRACK.pillH : top;
          return (
            <line
              key={`leader-${pin.id}`}
              x1={pin.x}
              x2={pin.x}
              y1={y1}
              y2={y2}
              stroke={neutralInk(theme)}
              strokeWidth={1}
              opacity={selectedPin && selectedPin.id !== pin.id ? 0.3 : 1}
            />
          );
        })}
      </g>
      {pins.map(pin => {
        const dim = !!selectedPin && selectedPin.id !== pin.id;
        const isSelected = !!selectedPin && selectedPin.id === pin.id;
        if (pin.cluster) {
          const events = pin.events as StyledEvent[];
          const summary = bundleSummary(events.map(e => e.level));
          const worst = events.find(e => e.level === summary.worst)!;
          const text = String(summary.count);
          const w = chipWidth(summary.count);
          const left = pin.x - w / 2;
          const strong = summary.worst === 'critical';
          return (
            <g
              key={pin.id}
              data-pin={pin.id}
              role="button"
              tabIndex={0}
              style={{ cursor: 'zoom-in', outline: 'none' }}
              opacity={dim ? 0.3 : 1}
              aria-label={t('widget.eventtimeline.cluster', { defaultValue: '{{count}} events', count: summary.count })}
              {...handlers(pin)}
            >
              <rect x={left + 3} y={trackY - 13} width={w} height={20} rx={10} fill={theme.surface} stroke={theme.grid} strokeWidth={1} />
              <rect
                x={left}
                y={trackY - 10}
                width={w}
                height={20}
                rx={10}
                fill={theme.surface}
                stroke={strong ? worst.color : neutralInk(theme)}
                strokeWidth={1.25}
              />
              <StatusShape level={summary.worst} cx={left + 11} cy={trackY} size={10} color={worst.color} surface={theme.surface} />
              <text x={left + 20} y={trackY + 4} fontSize={11} fontWeight={700} fill={theme.ink.primary}>
                {text}
              </text>
            </g>
          );
        }
        const event = pin.events[0] as StyledEvent;
        const top = pin.side ? pillTop(pin.side, pin.row) : 0;
        const strong = event.level === 'critical' || event.level === 'warning';
        return (
          <g
            key={pin.id}
            data-pin={pin.id}
            role="button"
            tabIndex={0}
            style={{ cursor: 'pointer', outline: 'none' }}
            opacity={dim ? 0.3 : 1}
            aria-label={`${shortInstantLabel(event.time, timeZone, locale)} ${pin.label}`}
            {...handlers(pin)}
          >
            {pin.label && pin.side && (
              <>
                <rect
                  x={pin.left}
                  y={top}
                  width={pin.width}
                  height={TRACK.pillH}
                  rx={TRACK.pillH / 2}
                  fill={theme.surface}
                  stroke={isSelected ? accent : strong ? event.color : theme.grid}
                  strokeWidth={isSelected ? 1.5 : 1}
                />
                <text x={pin.left + pin.width / 2} y={top + 12.5} textAnchor="middle" fontSize={11} fontWeight={600} fill={theme.ink.primary}>
                  {pin.label}
                </text>
              </>
            )}
            {isSelected && <circle cx={pin.x} cy={trackY} r={TRACK.discR + 3.5} fill="none" stroke={accent} strokeWidth={2} />}
            <circle cx={pin.x} cy={trackY} r={TRACK.discR} fill={theme.surface} stroke={event.color} strokeWidth={1.5} />
            <LineGlyph icon={event.icon} x={pin.x - 6.5} y={trackY - 6.5} size={13} stroke={glyphInk} />
            <StatusShape level={event.level} cx={pin.x + 8.5} cy={trackY - 8.5} size={10} color={event.color} surface={theme.surface} />
            <circle cx={pin.x} cy={trackY} r={TRACK.discR + 3} fill="transparent" />
          </g>
        );
      })}
      {minimap}
    </svg>
  );
};
