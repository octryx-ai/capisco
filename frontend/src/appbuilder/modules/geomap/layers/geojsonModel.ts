import { toNumber } from '../../../viz/format';

/**
 * GeoJSON shapes from a query column (a store's service area, a zone, a route). Every value is checked
 * before Leaflet sees it: parsed, geometry types and coordinates validated, size capped.
 */
export const GEO_MAX_CHARS = 200_000;
export const GEO_MAX_VERTICES = 20_000;
export const GEO_MAX_VERTICES_TOTAL = 100_000;
export const GEO_MAX_PARTS = 200;
export const GEO_MAX_SHAPES = 1000;

export type GeoRefusal = 'parse' | 'type' | 'coords' | 'ring' | 'size' | 'vertices' | 'empty' | 'total';

type Position = [number, number] | [number, number, number];
export type Geometry =
  | { type: 'Point'; coordinates: Position }
  | { type: 'MultiPoint'; coordinates: Position[] }
  | { type: 'LineString'; coordinates: Position[] }
  | { type: 'MultiLineString'; coordinates: Position[][] }
  | { type: 'Polygon'; coordinates: Position[][] }
  | { type: 'MultiPolygon'; coordinates: Position[][][] };

export type GeoCheck = { ok: true; geometries: Geometry[]; vertices: number; bounds: [number, number, number, number] } | { ok: false; reason: GeoRefusal };

class Refused extends Error {
  constructor(public reason: GeoRefusal) { super(reason); }
}

const position = (p: unknown, count: { n: number }, box: number[]): Position => {
  if (!Array.isArray(p) || p.length < 2 || p.length > 3) throw new Refused('coords');
  const lon = p[0];
  const lat = p[1];
  if (typeof lon !== 'number' || typeof lat !== 'number' || !Number.isFinite(lon) || !Number.isFinite(lat)
    || lon < -180 || lon > 180 || lat < -90 || lat > 90) throw new Refused('coords');
  if (++count.n > GEO_MAX_VERTICES) throw new Refused('vertices');
  box[0] = Math.min(box[0], lon); box[1] = Math.min(box[1], lat); box[2] = Math.max(box[2], lon); box[3] = Math.max(box[3], lat);
  return [lon, lat];
};

const list = (v: unknown, min: number): unknown[] => {
  if (!Array.isArray(v) || v.length < min) throw new Refused('coords');
  if (v.length > GEO_MAX_VERTICES) throw new Refused('vertices');
  return v;
};

const line = (v: unknown, count: { n: number }, box: number[]): Position[] => list(v, 2).map(p => position(p, count, box));

const ring = (v: unknown, count: { n: number }, box: number[]): Position[] => {
  const pts = list(v, 4).map(p => position(p, count, box));
  const a = pts[0];
  const z = pts[pts.length - 1];
  if (a[0] !== z[0] || a[1] !== z[1]) throw new Refused('ring');
  return pts;
};

const parts = (v: unknown): unknown[] => {
  if (!Array.isArray(v) || v.length === 0) throw new Refused('coords');
  if (v.length > GEO_MAX_PARTS) throw new Refused('vertices');
  return v;
};

const geometry = (g: any, count: { n: number }, box: number[], out: Geometry[], depth: number) => {
  if (!g || typeof g !== 'object') throw new Refused('type');
  const c = g.coordinates;
  switch (g.type) {
    case 'Point': out.push({ type: 'Point', coordinates: position(c, count, box) }); return;
    case 'MultiPoint': out.push({ type: 'MultiPoint', coordinates: parts(c).map(p => position(p, count, box)) }); return;
    case 'LineString': out.push({ type: 'LineString', coordinates: line(c, count, box) }); return;
    case 'MultiLineString': out.push({ type: 'MultiLineString', coordinates: parts(c).map(l => line(l, count, box)) }); return;
    case 'Polygon': out.push({ type: 'Polygon', coordinates: parts(c).map(r => ring(r, count, box)) }); return;
    case 'MultiPolygon': out.push({ type: 'MultiPolygon', coordinates: parts(c).map(p => parts(p).map(r => ring(r, count, box))) }); return;
    case 'GeometryCollection':
      if (depth > 0) throw new Refused('type');
      parts(g.geometries).forEach(x => geometry(x, count, box, out, depth + 1));
      return;
    case 'Feature':
      if (depth > 1) throw new Refused('type');
      geometry(g.geometry, count, box, out, depth + 1);
      return;
    case 'FeatureCollection':
      if (depth > 0) throw new Refused('type');
      parts(g.features).forEach(x => geometry(x, count, box, out, depth + 1));
      return;
    default:
      throw new Refused('type');
  }
};

export const checkGeoJson = (value: unknown): GeoCheck => {
  if (value === null || value === undefined || value === '') return { ok: false, reason: 'empty' };
  let parsed: unknown = value;
  if (typeof value === 'string') {
    if (value.length > GEO_MAX_CHARS) return { ok: false, reason: 'size' };
    try { parsed = JSON.parse(value); } catch { return { ok: false, reason: 'parse' }; }
  } else if (typeof value !== 'object') {
    return { ok: false, reason: 'type' };
  }
  const count = { n: 0 };
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  const geometries: Geometry[] = [];
  try {
    geometry(parsed, count, box, geometries, 0);
  } catch (e) {
    if (e instanceof Refused) return { ok: false, reason: e.reason };
    return { ok: false, reason: 'parse' };
  }
  if (!geometries.length) return { ok: false, reason: 'empty' };
  return { ok: true, geometries, vertices: count.n, bounds: box as [number, number, number, number] };
};

export interface Shape {
  index: number;
  geometries: Geometry[];
  bounds: [number, number, number, number];
  label: string;
  rawLabel: unknown;
  value: number | null;
  category: string;
  row: Record<string, unknown>;
}

export interface ShapeModel {
  shapes: Shape[];
  refused: Partial<Record<GeoRefusal, number>>;
  vertices: number;
}

/** One shape per row; refused values and everything beyond the caps are counted, never drawn half. */
export const buildShapes = (rows: any[], geoField: string, labelField: string, valueField: string, colorField: string): ShapeModel => {
  const refused: Partial<Record<GeoRefusal, number>> = {};
  const shapes: Shape[] = [];
  let vertices = 0;
  const refuse = (reason: GeoRefusal) => { refused[reason] = (refused[reason] || 0) + 1; };
  rows.forEach((r, index) => {
    if (shapes.length >= GEO_MAX_SHAPES) { refuse('total'); return; }
    const check = checkGeoJson(r?.[geoField]);
    if (check.ok === false) { refuse(check.reason); return; }
    if (vertices + check.vertices > GEO_MAX_VERTICES_TOTAL) { refuse('total'); return; }
    vertices += check.vertices;
    shapes.push({
      index,
      geometries: check.geometries,
      bounds: check.bounds,
      label: labelField ? String(r?.[labelField] ?? '-') : '',
      rawLabel: labelField ? r?.[labelField] : null,
      value: valueField ? toNumber(r?.[valueField]) : null,
      category: colorField ? String(r?.[colorField] ?? '-') : '',
      row: Object.fromEntries(Object.entries(r || {}).filter(([k]) => k !== geoField))
    });
  });
  return { shapes, refused, vertices };
};
