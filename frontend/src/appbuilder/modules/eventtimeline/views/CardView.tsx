import React from 'react';
import { CountryValue } from '../../../components/country/CountryValue';
import { accentColor, hairline, liftShadow, neutralInk, TL_FONT } from '../look/tokens';
import { InlineGlyph, StatusMark, StatusShape } from '../look/glyphs';
import { measureText } from '../look/measure';
import { bundleSummary } from '../styleModel';
import { shortInstantLabel } from '../timeScale';
import type { Pin } from '../labelLayout';
import { AxisLayer, MarkerLayer, SelectionRule } from './AxisLayer';
import { CARD, CardGeometry, chipWidth } from './layouts';
import type { HoverTarget, StyledEvent, ViewProps } from './types';

/**
 * Cards: each event a small card - icon tile, time, amount, subtitle (or
 * category) with its country, status mark - above and below the axis,
 * hung on a hairline from its moment. Meant for the few events of a record;
 * where cards run out of room, count chips on the axis stand for the rest.
 */
export const CardView: React.FC<
  ViewProps & {
    geometry: CardGeometry;
    subtitleOf: (event: StyledEvent) => string;
    countryOf: (event: StyledEvent) => string;
    categoryLabel: (category: string) => string;
    minimap?: React.ReactNode;
  }
> = props => {
  const { theme, width, axis, markers, timeZone, locale, selected, onHover, onActivate, t, geometry, subtitleOf, countryOf, categoryLabel, lo, hi, minimap } =
    props;
  const { pins, axisY, cardTop } = geometry;
  const accent = accentColor(theme);
  const contentBottom = geometry.minimap ? geometry.minimapTop - CARD.minimapGap : geometry.height - 4;
  const selectedPin = selected ? pins.find(p => p.id === selected) : undefined;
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
  const cards = pins.filter(pin => !pin.cluster && pin.label && pin.side);

  return (
    <div style={{ position: 'relative', width, height: geometry.height, fontFamily: TL_FONT }}>
      <svg
        width={width}
        height={geometry.height}
        style={{ display: 'block', position: 'absolute', inset: 0 }}
        role="img"
        aria-label={t('widget.eventtimeline.ariaSummary', {
          defaultValue: '{{count}} events from {{from}} to {{to}}',
          count: pins.reduce((n, p) => n + p.events.length, 0),
          from: shortInstantLabel(lo, timeZone, locale),
          to: shortInstantLabel(hi, timeZone, locale)
        })}
      >
        <AxisLayer view={props} axis={axis} top={CARD.headerH} bottom={contentBottom} bandLabelY={15} tickLabelY={33} axisY={axisY} />
        <MarkerLayer
          view={props}
          markers={markers}
          chipY={CARD.headerH + 3}
          top={CARD.headerH + 19}
          bottom={contentBottom}
          measure={text => measureText(text, 10.5, 600)}
        />
        {selectedPin && (
          <SelectionRule view={props} x={selectedPin.x} time={selectedPin.events[0].time} top={CARD.headerH} bottom={contentBottom} accent={accent} />
        )}
        {/* hairlines from the moment to the card */}
        <g pointerEvents="none">
          {cards.map(pin => {
            const top = cardTop(pin.side!, pin.row);
            const y2 = pin.side === 'above' ? top + CARD.h : top;
            return (
              <line
                key={`hair-${pin.id}`}
                x1={pin.x}
                x2={pin.x}
                y1={axisY}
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
                <rect x={left + 3} y={axisY - 13} width={w} height={20} rx={10} fill={theme.surface} stroke={theme.grid} strokeWidth={1} />
                <rect
                  x={left}
                  y={axisY - 10}
                  width={w}
                  height={20}
                  rx={10}
                  fill={theme.surface}
                  stroke={strong ? worst.color : neutralInk(theme)}
                  strokeWidth={1.25}
                />
                <StatusShape level={summary.worst} cx={left + 11} cy={axisY} size={10} color={worst.color} surface={theme.surface} />
                <text x={left + 20} y={axisY + 4} fontSize={11} fontWeight={700} fill={theme.ink.primary}>
                  {text}
                </text>
              </g>
            );
          }
          const event = pin.events[0] as StyledEvent;
          return (
            <g key={`dot-${pin.id}`} pointerEvents="none" opacity={dim ? 0.3 : 1}>
              <StatusShape level={event.level} cx={pin.x} cy={axisY} size={10} color={event.color} surface={theme.surface} hollow={event.level === 'good'} />
            </g>
          );
        })}
        {minimap}
      </svg>
      {cards.map(pin => {
        const event = pin.events[0] as StyledEvent;
        const isSelected = selected === pin.id;
        const dim = !!selectedPin && !isSelected;
        const sub = subtitleOf(event);
        const country = countryOf(event);
        const title = event.label.trim() || categoryLabel(event.category) || '–';
        return (
          <div
            key={pin.id}
            data-pin={pin.id}
            role="button"
            tabIndex={0}
            aria-label={`${shortInstantLabel(event.time, timeZone, locale)} ${title}`}
            {...handlers(pin)}
            style={{
              position: 'absolute',
              left: pin.left,
              top: cardTop(pin.side!, pin.row),
              width: CARD.w,
              height: CARD.h,
              boxSizing: 'border-box',
              display: 'grid',
              gridTemplateColumns: '28px minmax(0, 1fr) auto',
              columnGap: 9,
              alignItems: 'start',
              padding: '8px 9px 7px 8px',
              background: theme.surface,
              borderRadius: 'var(--apb-radius)',
              cursor: 'pointer',
              outline: 'none',
              opacity: dim ? 0.35 : 1,
              transition: 'opacity 120ms',
              border: isSelected ? `1.5px solid ${accent}` : `1px solid ${hairline(theme)}`,
              boxShadow: isSelected ? `0 0 0 3px color-mix(in srgb, ${accent} 16%, transparent)` : liftShadow(theme)
            }}
          >
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 'var(--apb-radius-sm)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: 2,
                background: `color-mix(in srgb, ${event.color} ${theme.mode === 'dark' ? 22 : 11}%, transparent)`
              }}
            >
              <InlineGlyph icon={event.icon} size={16} stroke={event.color} />
            </span>
            <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span style={{ fontSize: 11, color: theme.ink.muted, whiteSpace: 'nowrap' }}>{shortInstantLabel(event.time, timeZone, locale)}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <span
                  style={{
                    flex: 'none',
                    fontSize: 14,
                    fontWeight: 600,
                    color: theme.ink.primary,
                    whiteSpace: 'nowrap',
                    lineHeight: 1.25,
                    maxWidth: '100%',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  {title}
                </span>
                {/* the amount never shortens; the country name gives way */}
                {country && (
                  <span
                    className="apb-tl-country"
                    style={{
                      flex: '0 1 auto',
                      minWidth: 0,
                      overflow: 'hidden',
                      marginLeft: 'auto',
                      fontSize: 11,
                      whiteSpace: 'nowrap',
                      textOverflow: 'ellipsis'
                    }}
                  >
                    <CountryValue value={country} showCode={false} />
                  </span>
                )}
              </span>
              <span style={{ fontSize: 11, color: theme.ink.secondary, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
                {sub || categoryLabel(event.category)}
              </span>
            </span>
            <StatusMark level={event.level} color={event.color} surface={theme.surface} size={13} title={categoryLabel(event.category)} />
          </div>
        );
      })}
    </div>
  );
};
