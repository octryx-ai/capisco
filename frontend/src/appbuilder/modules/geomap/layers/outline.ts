import type { CountryShape } from '../../countrycontext/countryModel';
import { canonicalCode } from '../../countrycontext/countryModel';

/**
 * The bundled Natural Earth country outlines (assets/countries.json, public domain) as Leaflet rings - the
 * tile-free basemap - and a country's place for a flow end (centroid of its largest ring, so France sits in
 * mainland France). Paths are "M lon,-lat L ...
 */
export type LatLon = [number, number];

export const pathRings = (path: string): LatLon[][] => {
  const rings: LatLon[][] = [];
  for (const part of String(path || '').split('M')) {
    const body = part.replace(/Z\s*$/i, '').trim();
    if (!body) continue;
    const ring: LatLon[] = [];
    for (const pair of body.split('L')) {
      const [x, y] = pair.split(',');
      const lon = Number(x);
      const lat = -Number(y);
      if (Number.isFinite(lon) && Number.isFinite(lat)) ring.push([lat, lon]);
    }
    if (ring.length >= 3) rings.push(ring);
  }
  return rings;
};

/** Signed area and centroid of one ring (planar, lon/lat degrees - enough to place a label or a flow end). */
const ringCentroid = (ring: LatLon[]): { area: number; lat: number; lon: number } => {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < ring.length; i++) {
    const [y0, x0] = ring[i];
    const [y1, x1] = ring[(i + 1) % ring.length];
    const f = x0 * y1 - x1 * y0;
    a += f;
    cx += (x0 + x1) * f;
    cy += (y0 + y1) * f;
  }
  if (Math.abs(a) < 1e-12) {
    const lat = ring.reduce((s, p) => s + p[0], 0) / ring.length;
    const lon = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    return { area: 0, lat, lon };
  }
  return { area: Math.abs(a / 2), lat: cy / (3 * a), lon: cx / (3 * a) };
};

export const shapeCenter = (shape: Pick<CountryShape, 'path'>): { lat: number; lon: number } | null => {
  let best: { area: number; lat: number; lon: number } | null = null;
  for (const ring of pathRings(shape.path)) {
    const c = ringCentroid(ring);
    if (!best || c.area > best.area) best = c;
  }
  return best ? { lat: best.lat, lon: best.lon } : null;
};

export interface Place {
  key: string;
  lat: number;
  lon: number;
  /** ISO alpha-2 where known (the readable name comes from Intl in the widget) */
  iso2: string;
  shape: CountryShape;
}

/** Country code (ISO2 / ISO3 / numeric) -> its place; built once per outline set. */
export const placeIndex = (shapes: CountryShape[]): Map<string, Place> => {
  const index = new Map<string, Place>();
  for (const s of shapes) {
    const c = shapeCenter(s);
    if (!c) continue;
    const place: Place = { key: s.id, lat: c.lat, lon: c.lon, iso2: s.aliases.find(a => /^[A-Z]{2}$/.test(a)) || s.id, shape: s };
    for (const a of s.aliases) {
      const k = canonicalCode(a);
      if (!index.has(k)) index.set(k, place);
    }
  }
  return index;
};
