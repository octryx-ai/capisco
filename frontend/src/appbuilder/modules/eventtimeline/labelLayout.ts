/**
 * Pin labels of the event timeline: stacked in rows below the axis so that two labels never overlap, and -
 * when even the allowed rows are not enough - neighbouring events bundled into one cluster pin ("12
 * events"). Every event keeps its own pin as long as its label finds a row: five events within ten minutes
 * show five amounts, one below the other.
 */

export interface LabelItem {
  id: string;
  /** Pin position on the axis (px). */
  x: number;
  /** Label box width (px). */
  width: number;
}

export type LabelSide = 'above' | 'below';

export interface PlacedLabel {
  id: string;
  row: number;
  /** Left edge of the label box (px). */
  left: number;
  /** Only when stacked on both sides of the axis (stackAlternating). */
  side?: LabelSide;
}

export interface StackResult {
  placed: PlacedLabel[];
  /** Ids without a free row. */
  overflow: string[];
  rows: number;
  /** Rows in use above / below the axis (stackAlternating only). */
  above?: number;
  below?: number;
}

/**
 * Greedy row assignment in x order: each label goes into the first row whose
 * last box ends at least `gap` before it starts. The box is centred on its pin
 * and kept inside [minX, maxX].
 */
export function stackLabels(items: LabelItem[], options: { gap?: number; maxRows: number; minX?: number; maxX?: number }): StackResult {
  const { gap = 6, maxRows, minX = -Infinity, maxX = Infinity } = options;
  const rowEnds: number[] = [];
  const placed: PlacedLabel[] = [];
  const overflow: string[] = [];
  [...items]
    .sort((a, b) => a.x - b.x || a.id.localeCompare(b.id))
    .forEach(item => {
      const width = Math.max(0, item.width);
      const left = Math.max(minX, Math.min(maxX - width, item.x - width / 2));
      let row = rowEnds.findIndex(end => end + gap <= left);
      if (row < 0) {
        if (rowEnds.length >= maxRows) {
          overflow.push(item.id);
          return;
        }
        row = rowEnds.length;
        rowEnds.push(-Infinity);
      }
      rowEnds[row] = left + width;
      placed.push({ id: item.id, row, left });
    });
  return { placed, overflow, rows: rowEnds.length };
}

/**
 * Label rows on both sides of the axis (track and card styles): labels alternate above and below, and a crowded stretch
 * fills the nearest free row on either side; `maxRows` is per side. Same box rule as stackLabels: centred on the pin,
 * kept inside [minX, maxX], `gap` apart.
 */
export function stackAlternating(items: LabelItem[], options: { gap?: number; maxRows: number; minX?: number; maxX?: number }): StackResult {
  const { gap = 6, maxRows, minX = -Infinity, maxX = Infinity } = options;
  const ends: Record<LabelSide, number[]> = { above: [], below: [] };
  const placed: PlacedLabel[] = [];
  const overflow: string[] = [];
  let prefer: LabelSide = 'above';
  [...items]
    .sort((a, b) => a.x - b.x || a.id.localeCompare(b.id))
    .forEach(item => {
      const width = Math.max(0, item.width);
      const left = Math.max(minX, Math.min(maxX - width, item.x - width / 2));
      const other: LabelSide = prefer === 'above' ? 'below' : 'above';
      let slot: { side: LabelSide; row: number } | null = null;
      for (let row = 0; row < maxRows && !slot; row += 1) {
        for (const side of [prefer, other]) {
          const rowEnds = ends[side];
          if (row < rowEnds.length ? rowEnds[row] + gap <= left : row === rowEnds.length) {
            slot = { side, row };
            break;
          }
        }
      }
      if (!slot) {
        overflow.push(item.id);
        return;
      }
      const rowEnds = ends[slot.side];
      if (slot.row === rowEnds.length) rowEnds.push(-Infinity);
      rowEnds[slot.row] = left + width;
      placed.push({ id: item.id, row: slot.row, left, side: slot.side });
      prefer = slot.side === 'above' ? 'below' : 'above';
    });
  return { placed, overflow, rows: Math.max(ends.above.length, ends.below.length), above: ends.above.length, below: ends.below.length };
}

export interface TimelineEvent {
  id: string;
  time: number;
  x: number;
  label: string;
  category: string;
}

export interface Pin {
  /** Event id, or "cluster:<first id>". */
  id: string;
  x: number;
  label: string;
  events: TimelineEvent[];
  cluster: boolean;
  row: number;
  left: number;
  width: number;
  /** above / below the axis (alternate layout only). */
  side?: LabelSide;
}

/** Pins with stacked labels. Every event starts as its own pin. */
export function layoutPins(
  events: TimelineEvent[],
  options: {
    maxRows: number;
    measure: (text: string) => number;
    clusterLabel: (count: number) => string;
    minX?: number;
    maxX?: number;
    gap?: number;
    padding?: number;
    /** Labels on both sides of the axis (maxRows per side). */
    alternate?: boolean;
    /** Events whose markers would touch (closer than this many px) start as one bundle. */
    minSpacing?: number;
  }
): { pins: Pin[]; rows: number; clustered: boolean; rowsAbove: number; rowsBelow: number } {
  const { maxRows, measure, clusterLabel, minX, maxX, gap = 6, padding = 10, alternate = false, minSpacing = 0 } = options;
  const sorted = [...events].sort((a, b) => a.x - b.x || a.time - b.time);
  const stack = alternate ? stackAlternating : stackLabels;
  const pinOf = (group: TimelineEvent[]): Pin => {
    const cluster = group.length > 1;
    const x = cluster ? (group[0].x + group[group.length - 1].x) / 2 : group[0].x;
    const label = cluster ? clusterLabel(group.length) : group[0].label;
    return {
      id: cluster ? `cluster:${group[0].id}` : group[0].id,
      x,
      label,
      events: group,
      cluster,
      row: 0,
      left: x,
      width: label ? measure(label) + padding : 0
    };
  };
  const attempt = (groups: TimelineEvent[][]) => {
    const pins = groups.map(pinOf);
    const stacked = stack(
      pins.filter(pin => pin.label).map(pin => ({ id: pin.id, x: pin.x, width: pin.width })),
      { maxRows, gap, minX, maxX }
    );
    const byId = new Map(stacked.placed.map(p => [p.id, p]));
    pins.forEach(pin => {
      const p = byId.get(pin.id);
      if (p) {
        pin.row = p.row;
        pin.left = p.left;
        if (p.side) pin.side = p.side;
      }
    });
    return { pins, overflow: new Set(stacked.overflow), rows: stacked.rows, above: stacked.above ?? stacked.rows, below: stacked.below ?? 0 };
  };
  let groups = proximityGroups(sorted, minSpacing);
  let result = attempt(groups);
  let clustered = groups.length < sorted.length;
  // Each round merges every pin without a row into its closer neighbour; the number of groups only shrinks.
  for (let round = 0; result.overflow.size > 0 && groups.length > 1 && round < 200; round += 1) {
    clustered = true;
    const centre = (group: TimelineEvent[]) => (group[0].x + group[group.length - 1].x) / 2;
    const merged: TimelineEvent[][] = [];
    for (let i = 0; i < groups.length; i += 1) {
      const pin = result.pins[i];
      const target = merged.length > 0 ? merged[merged.length - 1] : null;
      if (!result.overflow.has(pin.id)) {
        merged.push([...groups[i]]);
        continue;
      }
      const next = groups[i + 1];
      const leftGap = target ? centre(groups[i]) - centre(target) : Infinity;
      const rightGap = next ? centre(next) - centre(groups[i]) : Infinity;
      if (target && leftGap <= rightGap) target.push(...groups[i]);
      else if (next) {
        merged.push([...groups[i], ...next]);
        i += 1;
      } else if (target) target.push(...groups[i]);
      else merged.push([...groups[i]]);
    }
    groups = merged;
    result = attempt(groups);
  }
  // Still no row (only after the round limit): the pin keeps its dot, its label is left out - never drawn on top of another.
  result.pins.forEach(pin => {
    if (result.overflow.has(pin.id)) {
      pin.label = '';
      pin.width = 0;
    }
  });
  return { pins: result.pins, rows: result.rows, clustered, rowsAbove: result.above, rowsBelow: result.below };
}

/**
 * Events (sorted by x) whose markers would touch: one group while the next
 * event is closer than `spacing` px to the group's centre. 0 = every event
 * on its own.
 */
export function proximityGroups(sorted: TimelineEvent[], spacing: number): TimelineEvent[][] {
  if (!(spacing > 0)) return sorted.map(event => [event]);
  const groups: TimelineEvent[][] = [];
  sorted.forEach(event => {
    const last = groups[groups.length - 1];
    if (last && event.x - (last[0].x + last[last.length - 1].x) / 2 < spacing) last.push(event);
    else groups.push([event]);
  });
  return groups;
}

/**
 * Count chips and discs on one line must not overlap either: neighbours whose marks (`widthOf`, centred on
 * x) would touch are merged into one bundle, until none touch. A single event merged this way loses its
 * pill (the bundle shows no label row).
 */
export function mergeTouching(pins: Pin[], widthOf: (pin: Pin) => number, gap = 4): Pin[] {
  let list = [...pins].sort((a, b) => a.x - b.x);
  for (let round = 0; round < 50; round += 1) {
    const out: Pin[] = [];
    let changed = false;
    list.forEach(pin => {
      const prev = out[out.length - 1];
      if (prev && prev.x + widthOf(prev) / 2 + gap > pin.x - widthOf(pin) / 2) {
        const events = [...prev.events, ...pin.events].sort((a, b) => a.x - b.x || a.time - b.time);
        out[out.length - 1] = {
          id: `cluster:${events[0].id}`,
          x: (events[0].x + events[events.length - 1].x) / 2,
          label: '',
          events,
          cluster: true,
          row: 0,
          left: 0,
          width: 0
        };
        changed = true;
      } else out.push(pin);
    });
    list = out;
    if (!changed) break;
  }
  return list;
}
