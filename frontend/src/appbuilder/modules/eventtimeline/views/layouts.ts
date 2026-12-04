/**
 * Geometry of the styled views (lanes, track, card): where lanes, rows, the
 * axis and the minimap sit, and which events are bundled. Pure functions,
 * computed by the widget once per view change and handed to the drawing.
 */
import { layoutPins, mergeTouching, Pin } from '../labelLayout';
import { bucketMarkers, Bucket, Lane, Placed } from '../styleModel';
import type { StyledEvent } from './types';

// ------------------------------------------------------------------ lanes

export const LANES = {
  /** Lane names to the left of the plot. */
  gutter: 136,
  padRight: 14,
  headerH: 24,
  markerStripH: 22,
  laneH: 38,
  /** Marker centre below the lane's top (room for a value pill above it). */
  markerOffset: 24,
  pillH: 15,
  densityGap: 6,
  densityH: 18,
  axisLabelH: 22,
  sizeMin: 6,
  sizeMax: 15
} as const;

export interface LaneMarker extends Placed {
  event: StyledEvent;
}

export interface LanesGeometry {
  lanesTop: number;
  laneH: number;
  densityTop: number;
  axisY: number;
  height: number;
  buckets: Bucket<LaneMarker>[];
  clustered: boolean;
}

export function lanesLayout(
  events: StyledEvent[],
  options: { lanes: Lane[]; laneOf: (value: string) => number; sizeOf: (event: StyledEvent) => number; hasMarkers: boolean; availableHeight?: number }
): LanesGeometry {
  const lanesTop = LANES.headerH + (options.hasMarkers ? LANES.markerStripH : 0) + 2;
  const fixed = lanesTop + LANES.densityGap + LANES.densityH + 2 + LANES.axisLabelH;
  const count = Math.max(1, options.lanes.length);
  const laneH = options.availableHeight ? Math.max(LANES.laneH, Math.min(72, Math.floor((options.availableHeight - fixed) / count))) : LANES.laneH;
  const densityTop = lanesTop + count * laneH + LANES.densityGap;
  const axisY = densityTop + LANES.densityH + 2;
  const markers: LaneMarker[] = events.map(event => ({ id: event.id, x: event.x, lane: options.laneOf(event.lane), size: options.sizeOf(event), event }));
  const buckets = bucketMarkers(markers, 6);
  return { lanesTop, laneH, densityTop, axisY, height: axisY + LANES.axisLabelH, buckets, clustered: buckets.some(b => b.items.length > 1) };
}

// ------------------------------------------------------------------ track

/** Width of a count chip on the track or axis (status shape + count). */
export const chipWidth = (count: number): number => 28 + String(count).length * 7.2;

export const TRACK = {
  padX: 18,
  /** Day labels and hour labels above everything. */
  headerH: 40,
  markerStripH: 22,
  rowH: 24,
  pillH: 18,
  discR: 11,
  /** Discs closer than this start as one count chip. */
  minSpacing: 26,
  /** Space between the disc and the first pill row. */
  stem: 12,
  minimapGap: 10,
  minimapH: 34
} as const;

export interface TrackGeometry {
  pins: Pin[];
  rowsAbove: number;
  rowsBelow: number;
  /** y of the track line. */
  trackY: number;
  /** Top edge of a pill in a row on one side. */
  pillTop: (side: 'above' | 'below', row: number) => number;
  minimapTop: number;
  /** A minimap sits below the content. */
  minimap: boolean;
  height: number;
  clustered: boolean;
}

export function trackLayout(
  events: StyledEvent[],
  options: {
    maxRowsPerSide: number;
    measure: (text: string) => number;
    minX: number;
    maxX: number;
    hasMarkers: boolean;
    minimap: boolean;
    chipWidth?: (count: number) => number;
  }
): TrackGeometry {
  const layout = layoutPins(events, {
    maxRows: options.maxRowsPerSide,
    measure: options.measure,
    clusterLabel: () => '',
    minX: options.minX,
    maxX: options.maxX,
    alternate: true,
    minSpacing: TRACK.minSpacing,
    gap: 6,
    padding: 16
  });
  const chip = options.chipWidth || chipWidth;
  const pins = mergeTouching(layout.pins, pin => (pin.cluster ? chip(pin.events.length) : TRACK.discR * 2 + 2));
  // At least one row on each side, so the drawing does not jump on every zoom step
  const rowsAbove = Math.max(1, layout.rowsAbove);
  const rowsBelow = Math.max(1, layout.rowsBelow);
  const top = TRACK.headerH + (options.hasMarkers ? TRACK.markerStripH : 0);
  const trackY = top + rowsAbove * TRACK.rowH + TRACK.stem + TRACK.discR;
  const belowTop = trackY + TRACK.discR + TRACK.stem;
  const pillTop = (side: 'above' | 'below', row: number) =>
    side === 'above' ? trackY - TRACK.discR - TRACK.stem - (row + 1) * TRACK.rowH + (TRACK.rowH - TRACK.pillH) : belowTop + row * TRACK.rowH;
  const contentBottom = belowTop + rowsBelow * TRACK.rowH;
  const minimapTop = contentBottom + TRACK.minimapGap;
  return {
    pins,
    rowsAbove,
    rowsBelow,
    trackY,
    pillTop,
    minimapTop,
    minimap: options.minimap,
    height: options.minimap ? minimapTop + TRACK.minimapH + 2 : contentBottom + 4,
    clustered: layout.clustered || pins.length < layout.pins.length
  };
}

// ------------------------------------------------------------------ card

export const CARD = {
  padX: 18,
  headerH: 40,
  markerStripH: 22,
  w: 236,
  h: 62,
  gapY: 10,
  /** Hairline between the axis and the first card row. */
  stem: 16,
  minSpacing: 30,
  minimapGap: 10,
  minimapH: 34
} as const;

export interface CardGeometry {
  pins: Pin[];
  rowsAbove: number;
  rowsBelow: number;
  axisY: number;
  cardTop: (side: 'above' | 'below', row: number) => number;
  minimapTop: number;
  minimap: boolean;
  height: number;
  clustered: boolean;
}

export function cardLayout(
  events: StyledEvent[],
  options: { maxRowsPerSide: number; minX: number; maxX: number; hasMarkers: boolean; minimap: boolean; chipWidth?: (count: number) => number }
): CardGeometry {
  // Every single event gets a card of the same width; bundles are count chips on the axis
  // (a blank label still takes a card: the card shows the category then)
  const layout = layoutPins(
    events.map(e => (e.label ? e : { ...e, label: '\u00a0' })),
    {
      maxRows: options.maxRowsPerSide,
      measure: () => CARD.w,
      clusterLabel: () => '',
      minX: options.minX,
      maxX: options.maxX,
      alternate: true,
      minSpacing: CARD.minSpacing,
      gap: 10,
      padding: 0
    }
  );
  const chip = options.chipWidth || chipWidth;
  const pins = mergeTouching(layout.pins, pin => (pin.cluster ? chip(pin.events.length) : 12));
  const rowsAbove = Math.max(1, layout.rowsAbove);
  const rowsBelow = Math.max(layout.rowsBelow > 0 ? 1 : 0, layout.rowsBelow);
  const step = CARD.h + CARD.gapY;
  const top = CARD.headerH + (options.hasMarkers ? CARD.markerStripH : 0);
  const axisY = top + rowsAbove * step - CARD.gapY + CARD.stem;
  const cardTop = (side: 'above' | 'below', row: number) => (side === 'above' ? axisY - CARD.stem - CARD.h - row * step : axisY + CARD.stem + row * step);
  const contentBottom = rowsBelow > 0 ? axisY + CARD.stem + rowsBelow * step - CARD.gapY : axisY + 14;
  const minimapTop = contentBottom + CARD.minimapGap;
  return {
    pins,
    rowsAbove,
    rowsBelow,
    axisY,
    cardTop,
    minimapTop,
    minimap: options.minimap,
    height: options.minimap ? minimapTop + CARD.minimapH + 2 : contentBottom + 6,
    clustered: layout.clustered || pins.length < layout.pins.length
  };
}
