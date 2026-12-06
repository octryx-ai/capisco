import { toDate, toNumber } from '../../viz';

export interface EventPoint {
  entity: string;
  state: string;
  time: number;
  marker: string;
  detail: string;
  /** number of colorField, null without one */
  value: number | null;
  row: any;
}

export interface Segment {
  entity: string;
  state: string;
  start: number;
  end: number;
  value: number | null;
  /** The row that opened the segment (a page link reads its columns). */
  row: any;
}

export interface StateFields {
  entityField: string;
  stateField: string;
  timeField: string;
  markerField: string;
  detailField: string;
  colorField: string;
  maxTracks: number;
}

export const parseJson = (raw: unknown): any => {
  if (!raw) return null;
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
};

/** Sample data in the editor: three records with state changes over a working day. */
export const SAMPLE_DATA = (
  [
    ['T-1001', 'Received', '08:00'],
    ['T-1001', 'In review', '09:30'],
    ['T-1001', 'Query raised', '11:00'],
    ['T-1001', 'In review', '13:15'],
    ['T-1001', 'Approved', '15:30'],
    ['T-1002', 'Received', '08:20'],
    ['T-1002', 'In review', '10:00'],
    ['T-1002', 'Approved', '12:45'],
    ['T-1003', 'Received', '09:05'],
    ['T-1003', 'In review', '09:40'],
    ['T-1003', 'Query raised', '14:10']
  ] as const
).map(([ticketId, status, time]) => ({ ticket_id: ticketId, status, timestamp: `2026-07-30T${time}:00` }));

/**
 * Tracks, segments and events from the state-change rows; rows without a parseable time drop out and at most maxTracks
 * tracks are kept in order of appearance. Consecutive rows of one track merge into a segment while the state (and,
 * with colorField, the value) stays the same; the last segment of every track runs to the maximum of all times.
 */
export const buildStateModel = (rows: any[], f: StateFields) => {
  const events: EventPoint[] = [];
  const entityOrder: string[] = [];
  const entitySeen = new Set<string>();
  const stateOrder: string[] = [];
  const stateSeen = new Set<string>();
  let skipped = 0;

  rows.forEach(r => {
    if (!r) return;
    const d = toDate(r[f.timeField]);
    if (!d) {
      skipped += 1;
      return;
    }
    const entity = String(r[f.entityField] ?? '-');
    const state = String(r[f.stateField] ?? '-');
    if (!entitySeen.has(entity)) {
      entitySeen.add(entity);
      entityOrder.push(entity);
    }
    if (!stateSeen.has(state)) {
      stateSeen.add(state);
      stateOrder.push(state);
    }
    events.push({
      entity,
      state,
      time: d.getTime(),
      marker: f.markerField && r[f.markerField] != null ? String(r[f.markerField]) : '',
      detail: f.detailField && r[f.detailField] != null ? String(r[f.detailField]) : '',
      value: f.colorField ? toNumber(r[f.colorField]) : null,
      row: r
    });
  });

  const keptEntities = entityOrder.slice(0, f.maxTracks);
  const keptSet = new Set(keptEntities);
  const truncated = entityOrder.length > f.maxTracks ? { kept: keptEntities.length, all: entityOrder.length } : null;

  let tMin = Infinity;
  let tMax = -Infinity;
  events.forEach(e => {
    if (e.time < tMin) tMin = e.time;
    if (e.time > tMax) tMax = e.time;
  });

  const byEntity = new Map<string, EventPoint[]>(keptEntities.map(e => [e, []]));
  events.forEach(e => byEntity.get(e.entity)?.push(e));
  const same = (a: { state: string; value: number | null }, b: { state: string; value: number | null }) => a.state === b.state && a.value === b.value;
  const segments: Segment[] = [];
  keptEntities.forEach(entity => {
    const list = byEntity.get(entity)!.sort((a, b) => a.time - b.time);
    list.forEach((ev, i) => {
      const prev = segments[segments.length - 1];
      if (i > 0 && prev && prev.entity === entity && same(prev, ev)) return;
      const next = list.slice(i + 1).find(n => !same(n, ev));
      segments.push({ entity, state: ev.state, start: ev.time, end: next ? next.time : tMax, value: ev.value, row: ev.row });
    });
  });

  const points = events.filter(e => keptSet.has(e.entity)).sort((a, b) => a.time - b.time);
  const values = points.map(p => p.value).filter((v): v is number => v !== null);
  const range = values.length ? { lo: Math.min(...values), hi: Math.max(...values) } : null;
  return { segments, points, entities: keptEntities, states: stateOrder, tMin, tMax, truncated, skipped, range };
};
