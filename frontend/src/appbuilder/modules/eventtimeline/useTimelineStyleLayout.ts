import { useCallback, useMemo } from 'react';
import type { TFunc } from '../../../utils/translateFunction';
import { layoutPins } from './labelLayout';
import { asBool } from './eventModel';
import { assignLanes, markerSizer, topValues } from './styleModel';
import { statusLevel } from './look/tokens';
import { measureText } from './look/measure';
import { CLASSIC, classicHeight } from './views/ClassicView';
import { CARD, cardLayout, LANES, lanesLayout, TRACK, trackLayout } from './views/layouts';
import type { MarkerView, StyledEvent } from './views/types';
import type { TimelineEvent } from './labelLayout';
import type { StatusLevel } from '../graph/graphPresets';

interface TimelineStyleLayoutInput {
  t: TFunc;
  style: string;
  styled: boolean;
  fullscreen: boolean;
  maxRows: number;
  boxHeight: number;
  plotW: number;
  plotLeft: number;
  visible: TimelineEvent[];
  styledAll: StyledEvent[];
  measure: (text: string) => number;
  laneField: string;
  colorField: string;
  lookOf: (category: string) => { level: StatusLevel; label: string };
  markers: MarkerView[];
  p: Record<string, any>;
}

/** Lays out the visible events in the active style (classic pins, lanes, track or cards) and reports height and clustering. */
export function useTimelineStyleLayout({
  t,
  style,
  styled,
  fullscreen,
  maxRows,
  boxHeight,
  plotW,
  plotLeft,
  visible,
  styledAll,
  measure,
  laneField,
  colorField,
  lookOf,
  markers,
  p
}: TimelineStyleLayoutInput) {
  const clusterText = useCallback((count: number) => t('widget.eventtimeline.cluster', { defaultValue: '{{count}} events', count }), [t]);
  const rowsAllowed = fullscreen ? Math.max(maxRows, Math.floor((boxHeight - CLASSIC.FIRST_ROW_Y - 6) / CLASSIC.ROW_H)) : maxRows;
  const classic = useMemo(
    () =>
      style === 'classic' && plotW > 0
        ? layoutPins(visible, {
            maxRows: rowsAllowed,
            measure,
            minX: plotLeft,
            maxX: plotLeft + plotW,
            clusterLabel: clusterText
          })
        : null,
    [style, visible, rowsAllowed, measure, plotW, plotLeft, clusterText]
  );

  const laneModel = useMemo(() => {
    if (style !== 'lanes') return null;
    const sameField = laneField === colorField;
    return assignLanes(
      styledAll.map(e => e.lane),
      {
        order: String(p.laneOrder || '').split(','),
        levelOf: value => (sameField ? lookOf(value).level : statusLevel(value)),
        labelOf: value => (sameField ? lookOf(value).label : value) || '–',
        otherLabel: t('widget.eventtimeline.otherLane', { defaultValue: 'Other' })
      }
    );
  }, [style, styledAll, laneField, colorField, p.laneOrder, lookOf, t]);
  const sizer = useMemo(
    () =>
      markerSizer(
        styledAll.map(e => e.value),
        { min: LANES.sizeMin, max: LANES.sizeMax }
      ),
    [styledAll]
  );
  const lanes = useMemo(
    () =>
      laneModel && plotW > 0
        ? lanesLayout(visible as StyledEvent[], {
            lanes: laneModel.lanes,
            laneOf: laneModel.laneOf,
            sizeOf: e => sizer(e.value),
            hasMarkers: markers.length > 0,
            availableHeight: fullscreen ? boxHeight : undefined
          })
        : null,
    [laneModel, visible, sizer, markers.length, fullscreen, boxHeight, plotW]
  );
  // The biggest amounts of EACH lane get a value pill
  const topIds = useMemo(() => {
    const n = Math.max(0, Math.min(50, parseInt(String(p.topLabels ?? '3'), 10) || 0));
    const byLane = new Map<string, StyledEvent[]>();
    (visible as StyledEvent[]).forEach(e => {
      const list = byLane.get(e.lane) || [];
      list.push(e);
      byLane.set(e.lane, list);
    });
    const out = new Set<string>();
    byLane.forEach(list =>
      topValues(
        list.map(e => ({ id: e.id, value: e.value, time: e.time })),
        n
      ).forEach(id => out.add(id))
    );
    return out;
  }, [visible, p.topLabels]);

  const minimapOn = styled && style !== 'lanes' ? asBool(p.minimap, style === 'track') : false;
  const perSide = style === 'card' ? Math.max(1, Math.min(4, Math.round(maxRows / 3))) : Math.max(1, Math.ceil(maxRows / 2));
  const perSideAllowed =
    fullscreen && style === 'track'
      ? Math.max(perSide, Math.floor((boxHeight - 140) / 2 / TRACK.rowH))
      : fullscreen && style === 'card'
        ? Math.max(perSide, Math.floor((boxHeight - 140) / 2 / (CARD.h + CARD.gapY)))
        : perSide;
  const track = useMemo(
    () =>
      style === 'track' && plotW > 0
        ? trackLayout(visible as StyledEvent[], {
            maxRowsPerSide: perSideAllowed,
            measure: text => measureText(text, 11, 600),
            minX: plotLeft,
            maxX: plotLeft + plotW,
            hasMarkers: markers.length > 0,
            minimap: minimapOn
          })
        : null,
    [style, visible, perSideAllowed, plotLeft, plotW, markers.length, minimapOn]
  );
  const cards = useMemo(
    () =>
      style === 'card' && plotW > 0
        ? cardLayout(visible as StyledEvent[], {
            maxRowsPerSide: perSideAllowed,
            minX: plotLeft,
            maxX: plotLeft + plotW,
            hasMarkers: markers.length > 0,
            minimap: minimapOn
          })
        : null,
    [style, visible, perSideAllowed, plotLeft, plotW, markers.length, minimapOn]
  );

  const height =
    style === 'classic'
      ? classicHeight(classic?.rows ?? 0)
      : style === 'lanes'
        ? (lanes?.height ?? 160)
        : style === 'track'
          ? (track?.height ?? 160)
          : (cards?.height ?? 200);
  const clustered =
    style === 'classic' ? !!classic?.clustered : style === 'lanes' ? !!lanes?.clustered : style === 'track' ? !!track?.clustered : !!cards?.clustered;

  return { classic, laneModel, lanes, topIds, minimapOn, track, cards, height, clustered };
}
