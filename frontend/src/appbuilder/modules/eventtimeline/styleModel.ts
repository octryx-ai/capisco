/**
 * The styles of the event timeline (property timelineStyle) and the geometry
 * rules behind them - free of React, each tested on its own.
 *
 *  classic  pins with a stem and boxed labels hanging below the axis; the
 *           default, so an existing page keeps its look
 *  lanes    one swim lane per category (or a lane field): small shape markers
 *           sized by amount, a value pill only for the biggest, hovered and
 *           selected events, a density strip above the axis
 *  track    one calm track with a line icon per event, compact value pills
 *           above and below, dense stretches as count chips, a minimap to
 *           pick the range
 *  card     event cards (icon, time, amount, subtitle, status) along the
 *           axis on hairlines; for the few events of a record
 */
import { LEVEL_RANK, StatusLevel, worstLevel } from './look/tokens';

export type TimelineStyleName = 'classic' | 'lanes' | 'track' | 'card';
export const TIMELINE_STYLES: readonly TimelineStyleName[] = ['lanes', 'track', 'card', 'classic'];
/** What a new tile starts with (createNew). */
export const RECOMMENDED_STYLE: TimelineStyleName = 'lanes';

/** The style a page asked for; anything unknown (and no value at all) is the classic drawing. */
export const timelineStyleName = (raw: unknown): TimelineStyleName => {
  const v = String(raw ?? '')
    .trim()
    .toLowerCase();
  return (TIMELINE_STYLES as readonly string[]).includes(v) ? (v as TimelineStyleName) : 'classic';
};

// ------------------------------------------------------------------ lanes

export interface Lane {
  key: string;
  label: string;
  level: StatusLevel;
  count: number;
}

export const MAX_LANES = 12;
/** Key of the lane that takes the categories beyond MAX_LANES. */
export const OTHER_LANE = '\u0000other';

/**
 * The lanes and the lane of each value. Order: the configured order first (case-insensitive), then by level
 * - calm ones on top, critical nearest the axis - then by first appearance; the empty value last.
 */
export function assignLanes(
  values: string[],
  options: { order?: string[]; levelOf: (value: string) => StatusLevel; labelOf?: (value: string) => string; otherLabel?: string }
): { lanes: Lane[]; laneOf: (value: string) => number } {
  const counts = new Map<string, number>();
  const first = new Map<string, number>();
  values.forEach((v, i) => {
    counts.set(v, (counts.get(v) || 0) + 1);
    if (!first.has(v)) first.set(v, i);
  });
  const order = (options.order || []).map(o => o.trim().toLowerCase()).filter(Boolean);
  const pinned = (v: string) => {
    const i = order.indexOf(v.toLowerCase());
    return i < 0 ? Infinity : i;
  };
  let keys = [...counts.keys()].sort(
    (a, b) =>
      (a === '' ? 1 : 0) - (b === '' ? 1 : 0) ||
      pinned(a) - pinned(b) ||
      LEVEL_RANK[options.levelOf(a)] - LEVEL_RANK[options.levelOf(b)] ||
      first.get(a)! - first.get(b)!
  );
  const index = new Map<string, number>();
  if (keys.length > MAX_LANES) {
    const byCount = [...keys].sort((a, b) => counts.get(b)! - counts.get(a)! || first.get(a)! - first.get(b)!);
    const keep = new Set(byCount.slice(0, MAX_LANES - 1));
    const rest = keys.filter(k => !keep.has(k));
    keys = keys.filter(k => keep.has(k));
    const lanes: Lane[] = keys.map(k => ({ key: k, label: options.labelOf?.(k) || k, level: options.levelOf(k), count: counts.get(k)! }));
    lanes.push({
      key: OTHER_LANE,
      label: options.otherLabel || 'Other',
      level: worstLevel(rest.map(options.levelOf)),
      count: rest.reduce((n, k) => n + counts.get(k)!, 0)
    });
    keys.forEach((k, i) => index.set(k, i));
    rest.forEach(k => index.set(k, lanes.length - 1));
    return { lanes, laneOf: v => index.get(v) ?? lanes.length - 1 };
  }
  keys.forEach((k, i) => index.set(k, i));
  return {
    lanes: keys.map(k => ({ key: k, label: options.labelOf?.(k) || k, level: options.levelOf(k), count: counts.get(k)! })),
    laneOf: v => index.get(v) ?? 0
  };
}

// ------------------------------------------------------------------ marker size

/**
 * Diameter of a marker by its amount: area grows with the value (square root),
 * between `min` and `max` px. The scale ends at the 98th percentile once
 * there are 50 values, so one outlier does not shrink everything else; no
 * value (or 0 and below) = the smallest marker.
 */
export function markerSizer(
  values: Array<number | null | undefined>,
  options: { min?: number; max?: number } = {}
): (value: number | null | undefined) => number {
  const { min = 7, max = 16 } = options;
  const finite = values
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0)
    .map(Math.abs)
    .sort((a, b) => a - b);
  if (finite.length === 0) return () => min;
  const top = finite.length >= 50 ? finite[Math.min(finite.length - 1, Math.floor(finite.length * 0.98))] : finite[finite.length - 1];
  return value => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || !(top > 0)) return min;
    return min + (max - min) * Math.sqrt(Math.min(1, value / top));
  };
}

// ------------------------------------------------------------------ bundling within a lane

export interface Placed {
  id: string;
  x: number;
  lane: number;
  size: number;
}
export interface Bucket<T extends Placed> {
  id: string;
  x: number;
  lane: number;
  size: number;
  items: T[];
}

/**
 * Markers of one lane that would sit on top of each other (closer than `px`)
 * drawn as one: at the x of the biggest, as big as the biggest, carrying all
 * of them (tooltip, click zooms in). Keeps 1000+ events to a few hundred
 * shapes.
 */
export function bucketMarkers<T extends Placed>(items: T[], px = 3): Bucket<T>[] {
  const out: Bucket<T>[] = [];
  const sorted = [...items].sort((a, b) => a.lane - b.lane || a.x - b.x);
  let current: Bucket<T> | null = null;
  let startX = 0;
  sorted.forEach(item => {
    if (current && current.lane === item.lane && item.x - startX < px) {
      current.items.push(item);
      if (item.size > current.size) {
        current.size = item.size;
        current.x = item.x;
      }
      return;
    }
    current = { id: item.id, x: item.x, lane: item.lane, size: item.size, items: [item] };
    startX = item.x;
    out.push(current);
  });
  out.forEach(b => {
    if (b.items.length > 1) b.id = `cluster:${b.items[0].id}`;
  });
  return out;
}

// ------------------------------------------------------------------ value pills by priority

export interface PillCandidate {
  id: string;
  x: number;
  width: number;
  group: number;
  priority: number;
}

/**
 * Value pills where they fit, most important first (selected, hovered, then
 * the biggest amounts): a pill is placed when it does not touch one already
 * placed in the same group (lane); kept inside [minX, maxX].
 */
export function placeByPriority(items: PillCandidate[], options: { gap?: number; minX?: number; maxX?: number } = {}): Map<string, number> {
  const { gap = 4, minX = -Infinity, maxX = Infinity } = options;
  const taken = new Map<number, Array<[number, number]>>();
  const out = new Map<string, number>();
  [...items]
    .sort((a, b) => b.priority - a.priority || a.x - b.x)
    .forEach(item => {
      const left = Math.max(minX, Math.min(maxX - item.width, item.x - item.width / 2));
      const right = left + item.width;
      const spans = taken.get(item.group) || [];
      if (spans.some(([l, r]) => left < r + gap && l < right + gap)) return;
      spans.push([left, right]);
      taken.set(item.group, spans);
      out.set(item.id, left);
    });
  return out;
}

/** Ids of the n largest values (ties: the earlier event). */
export function topValues(items: Array<{ id: string; value: number | null | undefined; time: number }>, n: number): Set<string> {
  if (!(n > 0)) return new Set();
  return new Set(
    items
      .filter(i => typeof i.value === 'number' && Number.isFinite(i.value))
      .sort((a, b) => (b.value as number) - (a.value as number) || a.time - b.time)
      .slice(0, n)
      .map(i => i.id)
  );
}

// ------------------------------------------------------------------ density strip

export interface DensityBin {
  start: number;
  end: number;
  count: number;
  critical: number;
}

/** Counts per equal time slice of [lo, hi]; `critical` counts the events the predicate marks. */
export function densityBins(events: Array<{ time: number; critical?: boolean }>, lo: number, hi: number, bins: number): DensityBin[] {
  const n = Math.max(1, Math.min(2000, Math.floor(bins)));
  const size = (hi - lo) / n;
  const out: DensityBin[] = Array.from({ length: n }, (_, i) => ({ start: lo + i * size, end: lo + (i + 1) * size, count: 0, critical: 0 }));
  if (!(size > 0)) return out;
  events.forEach(e => {
    if (e.time < lo || e.time > hi) return;
    const i = Math.min(n - 1, Math.floor((e.time - lo) / size));
    out[i].count += 1;
    if (e.critical) out[i].critical += 1;
  });
  return out;
}

// ------------------------------------------------------------------ bundles

/** What a bundle holds: its size, its worst level and the count per level. */
export function bundleSummary(levels: StatusLevel[]): { count: number; worst: StatusLevel; byLevel: Record<StatusLevel, number> } {
  const byLevel: Record<StatusLevel, number> = { good: 0, mark: 0, warning: 0, critical: 0 };
  levels.forEach(l => {
    byLevel[l] += 1;
  });
  return { count: levels.length, worst: worstLevel(levels), byLevel };
}

// ------------------------------------------------------------------ minimap

/** The window of the current view inside the minimap (px), at least `minW` wide, clamped to the strip. */
export function minimapWindow(full: [number, number], view: [number, number], width: number, minW = 8): { x: number; w: number } {
  const span = full[1] - full[0];
  if (!(span > 0) || !(width > 0)) return { x: 0, w: width };
  const x0 = ((view[0] - full[0]) / span) * width;
  const x1 = ((view[1] - full[0]) / span) * width;
  const left = Math.max(0, Math.min(width, x0));
  const right = Math.max(0, Math.min(width, x1));
  const w = Math.max(minW, right - left);
  return { x: Math.min(left, width - w), w };
}

/**
 * The view after dragging in the minimap: 'move' shifts the window by dx px,
 * 'start' / 'end' move one edge (never past the other, at least `minSpan`).
 */
export function dragMinimap(
  full: [number, number],
  view: [number, number],
  width: number,
  mode: 'move' | 'start' | 'end',
  dx: number,
  minSpan = 10 * 60_000
): [number, number] {
  const span = full[1] - full[0];
  if (!(span > 0) || !(width > 0)) return view;
  const dt = (dx / width) * span;
  if (mode === 'move') return [view[0] + dt, view[1] + dt];
  if (mode === 'start') return [Math.min(view[0] + dt, view[1] - minSpan), view[1]];
  return [view[0], Math.max(view[1] + dt, view[0] + minSpan)];
}

/** The full extent the minimap shows: all events plus a small margin (an hour at least). */
export function minimapExtent(times: number[], view: [number, number]): [number, number] {
  if (times.length === 0) return view;
  let lo = Infinity,
    hi = -Infinity;
  times.forEach(t => {
    if (t < lo) lo = t;
    if (t > hi) hi = t;
  });
  const pad = Math.max((hi - lo) * 0.03, 3_600_000);
  return [Math.min(lo - pad, view[0]), Math.max(hi + pad, view[1])];
}
