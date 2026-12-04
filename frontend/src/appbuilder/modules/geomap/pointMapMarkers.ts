import L from 'leaflet';

interface MapPoint {
  lat: number;
  lon: number;
  value: number | null;
  label: string;
  category: string;
  order: string;
  focus: boolean;
  speed: number | null;
  segmentLabel: string;
  detail: string;
  accuracyKm: number | null;
  /** raw values of the row (the click's point.x / groups) */
  rawLat: unknown;
  rawLon: unknown;
  rawLabel: unknown;
}

const truthy = (v: any): boolean => v === true || v === 1 || v === '1' || v === 'true';

/** Great-circle distance in km. */
const distanceKm = (a: MapPoint, b: MapPoint): number => {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
};

/** Arrow at the middle of a segment, rotated in screen direction (north is up). */
const arrowIcon = (from: MapPoint, to: MapPoint, color: string): L.DivIcon => {
  const mid = ((from.lat + to.lat) / 2) * (Math.PI / 180);
  const angle = (Math.atan2(-(to.lat - from.lat), (to.lon - from.lon) * Math.cos(mid)) * 180) / Math.PI;
  return L.divIcon({
    className: 'apb-geo-arrow',
    html: `<span style="display:block;transform:rotate(${angle}deg);color:${color};font-size:14px;line-height:14px">&#10148;</span>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7]
  });
};

export { truthy, distanceKm, arrowIcon };
export type { MapPoint };
