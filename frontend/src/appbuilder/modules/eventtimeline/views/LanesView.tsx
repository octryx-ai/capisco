import React, { useMemo } from 'react';
import { accentColor, neutralInk, StatusLevel, TL_FONT, worstLevel } from '../look/tokens';
import { StatusShape } from '../look/glyphs';
import { fitText, measureText } from '../look/measure';
import { densityBins, Lane, placeByPriority } from '../styleModel';
import { shortInstantLabel } from '../timeScale';
import { AxisLayer, MarkerLayer, SelectionRule } from './AxisLayer';
import { LANES, LanesGeometry, LaneMarker } from './layouts';
import type { HoverTarget, StyledEvent, ViewProps } from './types';
import type { Bucket } from '../styleModel';

/**
 * Lanes: one swim lane per category (approved / pending / blocked, or the values of a lane field). Each
 * event is a small shape - the status in shape and colour, the amount in its size.
 */
export const LanesView: React.FC<
  ViewProps & {
    geometry: LanesGeometry;
    lanes: Lane[];
    laneColor: (lane: Lane) => string;
    events: StyledEvent[];
    topIds: ReadonlySet<string>;
  }
> = props => {
  const {
    theme,
    width,
    plotLeft,
    plotW,
    lo,
    hi,
    axis,
    markers,
    timeZone,
    locale,
    selected,
    hoverId,
    onHover,
    onActivate,
    t,
    geometry,
    lanes,
    laneColor,
    events,
    topIds
  } = props;
  const { lanesTop, laneH, densityTop, axisY, height, buckets } = geometry;
  const accent = accentColor(theme);
  const right = plotLeft + plotW;
  const markerCy = (lane: number) => lanesTop + lane * laneH + Math.round(laneH * (LANES.markerOffset / LANES.laneH));

  const bins = useMemo(
    () =>
      densityBins(
        events.map(e => ({ time: e.time, critical: e.level === 'critical' })),
        lo,
        hi,
        Math.max(20, plotW / 4)
      ),
    [events, lo, hi, plotW]
  );
  const peak = Math.max(1, ...bins.map(b => b.count));
  const binW = plotW / Math.max(1, bins.length);

  const bucketOf = useMemo(() => {
    const map = new Map<string, Bucket<LaneMarker>>();
    buckets.forEach(b => b.items.forEach(i => map.set(i.id, b)));
    return map;
  }, [buckets]);
  const selectedBucket = selected ? bucketOf.get(selected) || buckets.find(b => b.id === selected) : undefined;

  // Value pills: selected, hovered, then the biggest amounts - wherever they do not touch another pill in their lane
  const pills = useMemo(() => {
    const wanted = new Map<string, { event: StyledEvent; bucket: Bucket<LaneMarker>; priority: number }>();
    const want = (event: StyledEvent | undefined, priority: number) => {
      if (!event || !event.label) return;
      const bucket = bucketOf.get(event.id);
      if (!bucket) return;
      const prev = wanted.get(event.id);
      if (!prev || prev.priority < priority) wanted.set(event.id, { event, bucket, priority });
    };
    const byId = new Map(events.map(e => [e.id, e]));
    // the biggest of each lane: one pill per marker (its largest event)
    buckets.forEach(b => {
      const top = b.items.filter(i => topIds.has(i.id));
      if (!top.length) return;
      const best = top.reduce((m, i) => ((i.event.value ?? 0) > (m.event.value ?? 0) ? i : m));
      want(best.event, best.event.value ?? 0);
    });
    const hoveredBucket = hoverId ? buckets.find(b => b.id === hoverId) : undefined;
    if (hoveredBucket && hoveredBucket.items.length === 1) want(hoveredBucket.items[0].event, 2e15);
    if (selected) want(byId.get(selected), 3e15);
    const items = [...wanted.values()].map(w => ({
      id: w.event.id,
      x: w.bucket.x,
      width: measureText(w.event.label, 10.5, 600) + 12,
      group: w.bucket.lane,
      priority: w.priority
    }));
    const placed = placeByPriority(items, { gap: 4, minX: plotLeft, maxX: right });
    return [...placed.entries()].map(([id, left]) => ({ id, left, width: items.find(i => i.id === id)!.width, ...wanted.get(id)! }));
  }, [events, topIds, hoverId, selected, buckets, bucketOf, plotLeft, right]);

  const target = (b: Bucket<LaneMarker>): HoverTarget => ({ id: b.id, cluster: b.items.length > 1, events: b.items.map(i => i.event) });
  const levelOf = (b: Bucket<LaneMarker>): { level: StatusLevel; color: string } => {
    if (b.items.length === 1) return { level: b.items[0].event.level, color: b.items[0].event.color };
    const level = worstLevel(b.items.map(i => i.event.level));
    return { level, color: b.items.find(i => i.event.level === level)!.event.color };
  };
  const gutterText = plotLeft - 30 - 34;
  const laneBuckets = useMemo(() => {
    const m = new Map<number, number>();
    buckets.forEach(b => m.set(b.lane, (m.get(b.lane) || 0) + 1));
    return m;
  }, [buckets]);

  return (
    <svg
      width={width}
      height={height}
      style={{ display: 'block', fontFamily: TL_FONT }}
      role="img"
      aria-label={t('widget.eventtimeline.ariaSummary', {
        defaultValue: '{{count}} events from {{from}} to {{to}}',
        count: events.length,
        from: shortInstantLabel(lo, timeZone, locale),
        to: shortInstantLabel(hi, timeZone, locale)
      })}
    >
      <AxisLayer view={props} axis={axis} top={lanesTop} bottom={densityTop + LANES.densityH} bandLabelY={16} tickLabelY={axisY + 15} axisY={axisY} />
      {/* lanes: name and count in the gutter, a hairline under each lane */}
      <g pointerEvents="none">
        {lanes.map((lane, i) => {
          const y0 = lanesTop + i * laneH;
          return (
            <g key={`lane-${lane.key}`}>
              <line x1={8} x2={right} y1={y0 + laneH} y2={y0 + laneH} stroke={theme.grid} strokeWidth={1} />
              <StatusShape
                level={lane.level}
                cx={16}
                cy={markerCy(i)}
                size={11}
                color={laneColor(lane)}
                surface={theme.surface}
                hollow={lane.level === 'good'}
                ring={1}
              />
              <text x={28} y={markerCy(i) + 4} fontSize={12} fontWeight={500} fill={theme.ink.primary}>
                {fitText(lane.label || '–', gutterText, 12, 500)}
              </text>
              <text x={plotLeft - 12} y={markerCy(i) + 4} fontSize={11} textAnchor="end" fill={theme.ink.muted}>
                {lane.count}
              </text>
            </g>
          );
        })}
        <line x1={plotLeft - 4} x2={plotLeft - 4} y1={lanesTop} y2={densityTop + LANES.densityH} stroke={theme.grid} strokeWidth={1} />
        <line x1={8} x2={right} y1={lanesTop} y2={lanesTop} stroke={theme.grid} strokeWidth={1} />
        <text x={10} y={densityTop + LANES.densityH - 4} fontSize={10.5} fill={theme.ink.muted}>
          {t('widget.eventtimeline.density', { defaultValue: 'Volume' })}
        </text>
      </g>
      {/* density strip: events per slice, the critical share in its colour at the foot of each bar */}
      <g pointerEvents="none">
        {bins.map((bin, i) => {
          if (!bin.count) return null;
          const h = Math.max(1.5, (bin.count / peak) * (LANES.densityH - 2));
          const hc = bin.critical ? Math.max(1.5, (bin.critical / peak) * (LANES.densityH - 2)) : 0;
          const x = plotLeft + i * binW;
          const base = densityTop + LANES.densityH;
          return (
            <g key={`bin-${i}`}>
              <rect x={x + 0.5} y={base - h} width={Math.max(1, binW - 1)} height={h} rx={0.75} fill={neutralInk(theme)} fillOpacity={0.75} />
              {hc > 0 && <rect x={x + 0.5} y={base - hc} width={Math.max(1, binW - 1)} height={hc} rx={0.75} fill={theme.status.critical} fillOpacity={0.9} />}
            </g>
          );
        })}
      </g>
      <MarkerLayer
        view={props}
        markers={markers}
        chipY={LANES.headerH + 2}
        top={LANES.headerH + 18}
        bottom={axisY}
        measure={text => measureText(text, 10.5, 600)}
      />
      {selectedBucket && (
        <SelectionRule
          view={props}
          x={selectedBucket.x}
          time={(selectedBucket.items.find(i => i.id === selected)?.event || selectedBucket.items[0].event).time}
          top={lanesTop}
          bottom={axisY}
          accent={accent}
          chip={{ y: axisY + 3, measure: text => measureText(text, 10.5, 600), label: time => shortInstantLabel(time, timeZone, locale) }}
        />
      )}
      {/* markers */}
      {buckets.map(b => {
        const { level, color } = levelOf(b);
        const cy = markerCy(b.lane);
        const isSelected = !!selectedBucket && selectedBucket.id === b.id;
        const dim = !!selectedBucket && !isSelected;
        const tg = target(b);
        const sparse = (laneBuckets.get(b.lane) || 0) <= 40;
        const badges = sparse || (level === 'critical' && b.items.length >= 3);
        // A crowded lane draws its markers smaller, so they read as a rug instead of a chain
        const spacing = plotW / Math.max(1, laneBuckets.get(b.lane) || 1);
        const fit = Math.max(0, Math.min(1, (spacing - 4) / 16));
        const size = LANES.sizeMin + (b.size - LANES.sizeMin) * fit;
        return (
          <g
            key={b.id}
            data-pin={b.id}
            role="button"
            tabIndex={0}
            style={{ cursor: 'pointer', outline: 'none' }}
            opacity={dim ? 0.28 : !sparse && level === 'good' ? 0.7 : 1}
            aria-label={
              tg.cluster
                ? t('widget.eventtimeline.cluster', { defaultValue: '{{count}} events', count: b.items.length })
                : `${shortInstantLabel(b.items[0].event.time, timeZone, locale)} ${b.items[0].event.label}`
            }
            onClick={() => onActivate(tg)}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onActivate(tg);
              }
            }}
            onPointerEnter={event => onHover(tg, event.clientX, event.clientY)}
            onPointerMove={event => onHover(tg, event.clientX, event.clientY)}
            onPointerLeave={() => onHover(null)}
          >
            {isSelected && <circle cx={b.x} cy={cy} r={size / 2 + 3.5} fill="none" stroke={accent} strokeWidth={2} />}
            <StatusShape level={level} cx={b.x} cy={cy} size={size} color={color} surface={theme.surface} hollow={level === 'good'} ring={1} />
            {badges &&
              b.items.length > 1 &&
              (() => {
                // count badge at the upper right: where the lane is sparse, or where it matters (critical, warning)
                const text = b.items.length > 99 ? '99+' : String(b.items.length);
                const w = Math.max(13, measureText(text, 9, 700) + 7);
                const bx = b.x + size / 2 + 1.5,
                  by = cy - 6;
                return (
                  <g pointerEvents="none">
                    <rect
                      x={bx}
                      y={by}
                      width={w}
                      height={12}
                      rx={6}
                      fill={theme.surface}
                      stroke={level === 'critical' || level === 'warning' ? color : neutralInk(theme)}
                      strokeWidth={1}
                    />
                    <text x={bx + w / 2} y={by + 9} textAnchor="middle" fontSize={9} fontWeight={700} fill={theme.ink.primary}>
                      {text}
                    </text>
                  </g>
                );
              })()}
            <circle cx={b.x} cy={cy} r={Math.max(7, size / 2 + 3)} fill="transparent" />
          </g>
        );
      })}
      {/* value pills */}
      <g pointerEvents="none">
        {pills.map(pill => {
          const cy = markerCy(pill.bucket.lane);
          const y = Math.max(lanesTop + pill.bucket.lane * laneH + 1, cy - pill.bucket.size / 2 - 4 - LANES.pillH);
          const strong = pill.event.level === 'critical' || pill.event.level === 'warning';
          const isSelected = pill.id === selected;
          return (
            <g key={`pill-${pill.id}`} opacity={selectedBucket && !isSelected ? 0.35 : 1}>
              <rect
                x={pill.left}
                y={y}
                width={pill.width}
                height={LANES.pillH}
                rx={LANES.pillH / 2}
                fill={theme.surface}
                stroke={isSelected ? accent : strong ? pill.event.color : theme.grid}
                strokeWidth={isSelected ? 1.5 : 1}
              />
              <text x={pill.left + pill.width / 2} y={y + 11} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={theme.ink.primary}>
                {pill.event.label}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
};
