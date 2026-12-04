import { toNumber } from '../../../viz/format';
import { aggregate } from '../../vizkit/format';
import type { Agg } from '../../vizkit/format';
import { canonicalCode } from '../../countrycontext/countryModel';
import type { LatLon, Place } from './outline';

/**
 * Flows between two places (origin country -> destination country, warehouse -> customer country, a
 * delivery path between coordinates): one arc per pair, width by value. Pure: rows in, arcs out.
 */
export const FLOW_CAP = 400;

export interface FlowFields {
  fromField: string;
  toField: string;
  fromLatField?: string;
  fromLonField?: string;
  toLatField?: string;
  toLonField?: string;
  valueField?: string;
  colorField?: string;
  agg: Agg;
}

export interface FlowEnd {
  key: string;
  lat: number;
  lon: number;
  /** the raw value of the row (the click's point.x / groups) */
  raw: unknown;
  /** country end: the place; coordinate end: null */
  place: Place | null;
}

export interface Flow {
  id: string;
  from: FlowEnd;
  to: FlowEnd;
  value: number | null;
  rows: number;
  category: string;
  /** raw coordinate values of the first row (coordinate mode: groups of the click) */
  rawCoords?: { fromLon: unknown; toLat: unknown; toLon: unknown };
}

export interface FlowModel {
  mode: 'codes' | 'coords';
  flows: Flow[];
  /** flows beyond the cap (weakest first left out) */
  dropped: number;
  domestic: Flow[];
  /** code -> rows for codes without an outline */
  unknown: Map<string, number>;
  /** rows without a usable end (empty code, unreadable coordinate) */
  skipped: number;
  max: number;
}

const EMPTY = new Set(['', '0', 'N/A', 'UNKNOWN', 'NULL', '-', '–']);

export const coordMode = (f: FlowFields): boolean => !!(f.fromLatField && f.fromLonField && f.toLatField && f.toLonField);

const coordEnd = (lat: unknown, lon: unknown, raw: unknown): FlowEnd | null => {
  const la = toNumber(lat);
  const lo = toNumber(lon);
  if (la === null || lo === null || la < -90 || la > 90 || lo < -180 || lo > 180) return null;
  return { key: `${la.toFixed(4)},${lo.toFixed(4)}`, lat: la, lon: lo, raw, place: null };
};

export const buildFlows = (rows: any[], f: FlowFields, places: Map<string, Place>, cap = FLOW_CAP): FlowModel => {
  const coords = coordMode(f);
  const acc = new Map<string, { flow: Flow; values: number[] }>();
  const unknown = new Map<string, number>();
  let skipped = 0;
  const codeEnd = (raw: unknown): FlowEnd | null | 'unknown' => {
    const code = canonicalCode(raw);
    if (EMPTY.has(code)) return null;
    const place = places.get(code);
    if (!place) { unknown.set(code, (unknown.get(code) || 0) + 1); return 'unknown'; }
    return { key: place.key, lat: place.lat, lon: place.lon, raw, place };
  };
  for (const r of rows) {
    let from: FlowEnd | null | 'unknown';
    let to: FlowEnd | null | 'unknown';
    if (coords) {
      from = coordEnd(r?.[f.fromLatField!], r?.[f.fromLonField!], r?.[f.fromLatField!]);
      to = coordEnd(r?.[f.toLatField!], r?.[f.toLonField!], r?.[f.toLatField!]);
    } else {
      from = codeEnd(r?.[f.fromField]);
      to = codeEnd(r?.[f.toField]);
    }
    if (from === 'unknown' || to === 'unknown') continue;
    if (!from || !to) { skipped += 1; continue; }
    const category = f.colorField ? String(r?.[f.colorField] ?? '-') : '';
    const id = `${from.key}>${to.key}${category ? `|${category}` : ''}`;
    let slot = acc.get(id);
    if (!slot) {
      slot = { flow: { id, from, to, value: null, rows: 0, category }, values: [] };
      if (coords) slot.flow.rawCoords = { fromLon: r?.[f.fromLonField!], toLat: r?.[f.toLatField!], toLon: r?.[f.toLonField!] };
      acc.set(id, slot);
    }
    slot.flow.rows += 1;
    const v = f.valueField ? toNumber(r?.[f.valueField]) : null;
    if (v !== null) slot.values.push(v);
  }
  const all: Flow[] = [];
  const domestic: Flow[] = [];
  acc.forEach(({ flow, values }) => {
    flow.value = aggregate(values, flow.rows, f.valueField ? f.agg : 'count');
    (flow.from.key === flow.to.key ? domestic : all).push(flow);
  });
  const byValue = (a: Flow, b: Flow) => (b.value ?? -Infinity) - (a.value ?? -Infinity) || a.id.localeCompare(b.id);
  all.sort(byValue);
  domestic.sort(byValue);
  const flows = all.slice(0, Math.max(1, cap));
  const max = flows.reduce((m, x) => Math.max(m, Math.abs(x.value ?? 0)), 0);
  return { mode: coords ? 'coords' : 'codes', flows, dropped: all.length - flows.length, domestic, unknown, skipped, max };
};

export const WIDTH_MIN = 1.5;
export const WIDTH_MAX = 10;

/** Stroke width in px: linear in the value from a zero baseline, so twice the value reads as twice as wide. */
export const flowWidth = (value: number | null, max: number): number => {
  if (value === null || !(max > 0)) return WIDTH_MIN;
  return WIDTH_MIN + (Math.min(Math.abs(value), max) / max) * (WIDTH_MAX - WIDTH_MIN);
};

/**
 * The arc as a polyline: a quadratic curve bent to the left of the travel
 * direction, so A -> B and B -> A lie side by side instead of on top of each
 * other. Degrees (lat, lon); `bend` = offset of the control point as a share of
 * the distance.
 */
export const arcPoints = (from: { lat: number; lon: number }, to: { lat: number; lon: number }, segments = 24, bend = 0.2): LatLon[] => {
  const dx = to.lon - from.lon;
  const dy = to.lat - from.lat;
  const cx = (from.lon + to.lon) / 2 - dy * bend;
  const cy = (from.lat + to.lat) / 2 + dx * bend;
  const out: LatLon[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const u = 1 - t;
    const lon = u * u * from.lon + 2 * u * t * cx + t * t * to.lon;
    const lat = u * u * from.lat + 2 * u * t * cy + t * t * to.lat;
    out.push([Math.max(-89.9, Math.min(89.9, lat)), lon]);
  }
  return out;
};

/** The click's point (drill: x = the answer's x column, groups = the split columns). */
export const flowPoint = (flow: Flow, f: FlowFields): { x: unknown; groups: Record<string, string> } => {
  if (flow.rawCoords) {
    return {
      x: flow.from.raw,
      groups: {
        [f.fromLonField!]: String(flow.rawCoords.fromLon ?? ''),
        [f.toLatField!]: String(flow.rawCoords.toLat ?? ''),
        [f.toLonField!]: String(flow.rawCoords.toLon ?? '')
      }
    };
  }
  const groups: Record<string, string> = { [f.toField]: String(flow.to.raw ?? '') };
  if (f.colorField && flow.category) groups[f.colorField] = flow.category;
  return { x: flow.from.raw, groups };
};
