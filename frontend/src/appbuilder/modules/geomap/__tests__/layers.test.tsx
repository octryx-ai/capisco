/**
 * Map layers: flows, density, GeoJSON shapes - data mapping, caps, refused GeoJSON, the point event.
 * Leaflet itself needs a layout engine, so its primitives are stubbed; what runs is our widget code.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import shapes from '../../../assets/countries.json';
import { CHART_POINT_EVENT } from '../../chart/pointClick';
import { pathRings, placeIndex, shapeCenter } from '../layers/outline';
import { FLOW_CAP, arcPoints, buildFlows, flowPoint, flowWidth, WIDTH_MAX, WIDTH_MIN } from '../layers/flowModel';
import type { FlowFields } from '../layers/flowModel';
import { DENSITY_CAP, densityPoints, hexOf, hexbin } from '../layers/densityModel';
import { GEO_MAX_CHARS, GEO_MAX_VERTICES, buildShapes, checkGeoJson } from '../layers/geojsonModel';

beforeAll(() => {
  (global as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: any) => (o?.defaultValue ?? k).replace(/\{\{(\w+)\}\}/g, (_: string, n: string) => String(o?.[n] ?? '')),
    i18n: { language: 'en', resolvedLanguage: 'en' }
  })
}));
const q = vi.hoisted(() => ({ rows: [] as any[], chart: undefined as any }));
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: (name: any) => ({
    exists: !!name,
    data: name ? q.rows : [],
    loading: false,
    error: null,
    row: null,
    run: () => {},
    truncated: false,
    chart: name ? q.chart : undefined
  }),
  usePageQueryNames: () => []
}));
vi.mock('react-leaflet', () => {
  const h =
    (tag: string) =>
    ({ children, eventHandlers, positions }: any) => (
      <div data-testid={tag} data-n={Array.isArray(positions) ? positions.length : ''} onClick={eventHandlers?.click}>
        {children}
      </div>
    );
  // a flat projection: 10 px per degree at every zoom
  const map = {
    getZoom: () => 4,
    getMaxZoom: () => 12,
    fitBounds: vi.fn(),
    setView: () => {},
    invalidateSize: () => {},
    getContainer: () => document.createElement('div'),
    project: (ll: any) => {
      const [lat, lon] = Array.isArray(ll) ? ll : [ll.lat, ll.lng];
      return { x: lon * 10, y: -lat * 10 };
    },
    unproject: (p: any) => {
      const [x, y] = Array.isArray(p) ? p : [p.x, p.y];
      return { lat: -y / 10, lng: x / 10 };
    },
    getPixelBounds: () => ({ min: { x: -1e6, y: -1e6 }, max: { x: 1e6, y: 1e6 } })
  };
  (globalThis as any).__map = map;
  return {
    MapContainer: ({ children }: any) => <div data-testid="map">{children}</div>,
    TileLayer: () => <div data-testid="tiles" />,
    Pane: ({ children }: any) => <div data-testid="pane">{children}</div>,
    Polyline: h('arc'),
    Polygon: h('poly'),
    GeoJSON: h('shape'),
    CircleMarker: h('dot'),
    Circle: h('circle'),
    Marker: h('marker'),
    Tooltip: ({ children }: any) => <span>{children}</span>,
    Popup: ({ children }: any) => <span>{children}</span>,
    useMap: () => map,
    useMapEvents: () => map
  };
});
import { GeomapComponent } from '../GeomapComponent';

const draw = (properties: Record<string, any>, rows: any[], chart?: any) => {
  q.rows = rows;
  q.chart = chart;
  return render(
    <GeomapComponent
      component={{ id: 'm1', type: 'geomap', content: 'Map', properties: { queryName: 'q', ...properties } } as any}
      editMode={false}
      pageId={3}
    />
  );
};
const listen = () => {
  const got: any[] = [];
  const on = (e: Event) => got.push((e as CustomEvent).detail);
  document.addEventListener(CHART_POINT_EVENT, on);
  return { got, stop: () => document.removeEventListener(CHART_POINT_EVENT, on) };
};

const places = placeIndex(shapes as any);
const codes: FlowFields = { fromField: 'src', toField: 'dst', valueField: 'n', agg: 'sum' };

describe('country outlines as basemap and flow ends', () => {
  it('parses the bundled path into lat/lon rings', () => {
    expect(pathRings('M1,-2L3,-4L5,-6ZM7,-8L9,-10L11,-12Z')).toEqual([
      [
        [2, 1],
        [4, 3],
        [6, 5]
      ],
      [
        [8, 7],
        [10, 9],
        [12, 11]
      ]
    ]);
  });

  it('places a country at its main body (France in mainland France) and resolves ISO2 / ISO3 / numeric', () => {
    const fr = places.get('FR')!;
    expect(fr.lat).toBeGreaterThan(42);
    expect(fr.lat).toBeLessThan(51);
    expect(fr.lon).toBeGreaterThan(-5);
    expect(fr.lon).toBeLessThan(8);
    expect(places.get('USA')).toBe(places.get('US'));
    expect(places.get('840')).toBe(places.get('US'));
    expect(shapeCenter({ path: '' })).toBeNull();
  });
});

describe('flows', () => {
  it('folds rows of a pair, keeps domestic flows apart and counts unknown codes', () => {
    const m = buildFlows(
      [
        { src: 'NG', dst: 'US', n: 3 },
        { src: 'NGA', dst: 'USA', n: 4 },
        { src: 'US', dst: 'US', n: 9 },
        { src: 'ZZ', dst: 'US', n: 1 },
        { src: '', dst: 'US', n: 1 }
      ],
      codes,
      places
    );
    expect(m.flows).toHaveLength(1);
    expect(m.flows[0].value).toBe(7);
    expect(m.flows[0].rows).toBe(2);
    expect(m.flows[0].from.raw).toBe('NG');
    expect(m.domestic.map(f => f.value)).toEqual([9]);
    expect([...m.unknown.entries()]).toEqual([['ZZ', 1]]);
    expect(m.skipped).toBe(1);
  });

  it('draws the strongest flows up to the cap and counts the rest', () => {
    const iso = ['CH', 'DE', 'FR', 'IT', 'AT', 'NL', 'BE', 'ES', 'PT', 'PL', 'SE', 'NO', 'DK', 'FI', 'GB', 'IE', 'CZ', 'HU', 'RO', 'GR', 'TR'];
    const rows = iso.flatMap((a, i) => iso.filter(b => b !== a).map((b, j) => ({ src: a, dst: b, n: i * 100 + j })));
    expect(rows.length).toBeGreaterThan(FLOW_CAP);
    const m = buildFlows(rows, codes, places);
    expect(m.flows).toHaveLength(FLOW_CAP);
    expect(m.dropped).toBe(rows.length - FLOW_CAP);
    expect(m.flows[0].value).toBe(m.max);
    const sorted = rows.map(r => r.n).sort((a, b) => b - a);
    expect(Math.min(...m.flows.map(f => f.value!))).toBe(sorted[FLOW_CAP - 1]);
  });

  it('takes coordinate pairs when all four fields are set, and refuses unreadable ones', () => {
    const f: FlowFields = { fromField: '', toField: '', fromLatField: 'a', fromLonField: 'b', toLatField: 'c', toLonField: 'd', valueField: '', agg: 'sum' };
    const m = buildFlows(
      [
        { a: 47.37, b: 8.54, c: '52,52', d: 13.4 },
        { a: 47.37, b: 8.54, c: 52.52, d: 13.4 },
        { a: 95, b: 0, c: 1, d: 1 }
      ],
      f,
      new Map()
    );
    expect(m.mode).toBe('coords');
    expect(m.flows).toHaveLength(1);
    expect(m.flows[0].value).toBe(2);
    expect(m.skipped).toBe(1);
    expect(flowPoint(m.flows[0], f)).toEqual({ x: 47.37, groups: { b: '8.54', c: '52,52', d: '13.4' } });
  });

  it('width is linear in the value from zero, arcs bend to the left of the direction', () => {
    expect(flowWidth(0, 10)).toBe(WIDTH_MIN);
    expect(flowWidth(10, 10)).toBe(WIDTH_MAX);
    expect(flowWidth(5, 10)).toBeCloseTo((WIDTH_MIN + WIDTH_MAX) / 2);
    expect(flowWidth(null, 10)).toBe(WIDTH_MIN);
    const there = arcPoints({ lat: 0, lon: 0 }, { lat: 0, lon: 10 });
    const back = arcPoints({ lat: 0, lon: 10 }, { lat: 0, lon: 0 });
    expect(there[0]).toEqual([0, 0]);
    expect(there[there.length - 1]).toEqual([0, 10]);
    expect(there[12][0]).toBeGreaterThan(0);
    expect(back[12][0]).toBeLessThan(0);
  });

  it('renders arcs from a chart query and a click sends from as x, to as group', async () => {
    const ev = listen();
    draw(
      { mapLayer: 'flows', pointClick: 'drill' },
      [
        { origin_country: 'NG', dest_country: 'US', shipments: 5 },
        { origin_country: 'US', dest_country: 'DE', shipments: 2 }
      ],
      {
        columns: [
          { name: 'origin_country', role: 'x' },
          { name: 'dest_country', role: 'group' },
          { name: 'shipments', role: 'metric', label: 'Shipments' }
        ]
      }
    );
    await waitFor(() => expect(screen.getAllByTestId('arc')).toHaveLength(2));
    expect(screen.getAllByTestId('pane')).toHaveLength(1);
    fireEvent.click(screen.getAllByTestId('arc')[0]);
    ev.stop();
    expect(ev.got).toHaveLength(1);
    expect(ev.got[0]).toMatchObject({
      version: 1,
      componentId: 'm1',
      pageId: 3,
      queryName: 'q',
      intent: 'drill',
      chartType: 'flowmap',
      point: { x: 'NG', groups: { dest_country: 'US' } },
      value: 5,
      series: { key: 'shipments', label: 'Shipments' }
    });
  });
});

describe('density', () => {
  it('skips rows without coordinates and thins evenly above the cap', () => {
    const d = densityPoints(
      [
        { lat: 1, lon: 2 },
        { lat: 'x', lon: 2 },
        { lat: 91, lon: 0 }
      ],
      'lat',
      'lon',
      ''
    );
    expect(d.points).toHaveLength(1);
    expect(d.skipped).toBe(2);
    const many = Array.from({ length: DENSITY_CAP + 10 }, (_, i) => ({ lat: i % 90, lon: i % 180 }));
    const t = densityPoints(many, 'lat', 'lon', '');
    expect(t.points.length).toBeLessThanOrEqual(DENSITY_CAP);
    expect(t.points.length + t.capped).toBe(many.length);
    expect(t.points[t.points.length - 1]).not.toBe(t.points[0]);
  });

  it('bins into hexagons: near points share a cell, the nearest centre wins', () => {
    const r = 10;
    expect(hexOf(0, 0, r)).toMatchObject({ i: 0, j: 0 });
    expect(hexOf(3, 2, r)).toMatchObject({ cx: 0, cy: 0 });
    const far = hexOf(40, 0, r);
    expect(far.cx).not.toBe(0);
    const pts = [
      { lat: 0, lon: 0, weight: 2, rawLat: 0, rawLon: 0 },
      { lat: 0, lon: 0.1, weight: 3, rawLat: 0, rawLon: 0.1 },
      { lat: 5, lon: 5, weight: 1, rawLat: 5, rawLon: 5 }
    ];
    const cells = hexbin(
      pts.map(p => ({ x: p.lon * 10, y: -p.lat * 10 })),
      pts,
      r,
      'sum',
      true
    );
    expect(cells).toHaveLength(2);
    const big = cells.find(c => c.rows === 2)!;
    expect(big.value).toBe(5);
    expect(big.places).toBe(2);
    expect(hexbin([{ x: 0, y: 0 }], pts.slice(0, 1), r, 'sum', false)[0].value).toBe(1);
  });

  it('a cell with one place sends lat as x and lon as group; a cell with several places zooms in', async () => {
    const ev = listen();
    const map = (globalThis as any).__map;
    map.fitBounds.mockClear();
    draw({ mapLayer: 'density', latField: 'lat', lonField: 'lon', binSize: '20', pointClick: 'select' }, [
      { lat: 47.37, lon: 8.54 },
      { lat: 47.38, lon: 8.55 },
      { lat: 40, lon: -3.7 }
    ]);
    await waitFor(() => expect(screen.getAllByTestId('pane')).toHaveLength(1));
    const hexes = screen.getAllByTestId('poly').filter(p => !p.closest('[data-testid="pane"]'));
    map.fitBounds.mockClear();
    expect(hexes).toHaveLength(2);
    hexes.forEach(h => fireEvent.click(h));
    ev.stop();
    expect(map.fitBounds).toHaveBeenCalledTimes(1);
    expect(ev.got).toHaveLength(1);
    expect(ev.got[0]).toMatchObject({ intent: 'select', chartType: 'densitymap', point: { x: 40, groups: { lon: '-3.7' } } });
  });
});

describe('GeoJSON shapes', () => {
  const square = {
    type: 'Polygon',
    coordinates: [
      [
        [8, 47],
        [9, 47],
        [9, 48],
        [8, 48],
        [8, 47]
      ]
    ]
  };

  it('accepts geometries, features and collections as text or object, keeping only the geometry', () => {
    const a = checkGeoJson(JSON.stringify(square));
    expect(a.ok).toBe(true);
    const b = checkGeoJson({ type: 'Feature', properties: { onclick: '<img src=x onerror=alert(1)>' }, geometry: square });
    expect(b).toMatchObject({ ok: true, geometries: [square], vertices: 5 });
    const c = checkGeoJson({
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', geometry: { type: 'Point', coordinates: [8.5, 47.4] } },
        { type: 'Feature', geometry: square }
      ]
    });
    expect(c.ok && c.geometries.map(g => g.type)).toEqual(['Point', 'Polygon']);
    expect(c.ok && c.bounds).toEqual([8, 47, 9, 48]);
  });

  it('refuses invalid GeoJSON with a reason', () => {
    expect(checkGeoJson('{not json')).toEqual({ ok: false, reason: 'parse' });
    expect(checkGeoJson({ type: 'Circle', coordinates: [1, 2] })).toEqual({ ok: false, reason: 'type' });
    expect(checkGeoJson({ type: 'Point', coordinates: [200, 47] })).toEqual({ ok: false, reason: 'coords' });
    expect(checkGeoJson({ type: 'Point', coordinates: ['8', 47] })).toEqual({ ok: false, reason: 'coords' });
    expect(
      checkGeoJson({
        type: 'Polygon',
        coordinates: [
          [
            [8, 47],
            [9, 47],
            [9, 48],
            [8, 48]
          ]
        ]
      })
    ).toEqual({ ok: false, reason: 'ring' });
    expect(checkGeoJson({ type: 'GeometryCollection', geometries: [{ type: 'GeometryCollection', geometries: [square] }] })).toEqual({
      ok: false,
      reason: 'type'
    });
    expect(checkGeoJson('')).toEqual({ ok: false, reason: 'empty' });
    expect(checkGeoJson(42)).toEqual({ ok: false, reason: 'type' });
  });

  it('caps size and points per value and in total', () => {
    expect(checkGeoJson(' '.repeat(GEO_MAX_CHARS + 1))).toEqual({ ok: false, reason: 'size' });
    const line = { type: 'LineString', coordinates: Array.from({ length: GEO_MAX_VERTICES + 1 }, (_, i) => [i % 180, 0]) };
    expect(checkGeoJson(line)).toEqual({ ok: false, reason: 'vertices' });
    const half = { type: 'LineString', coordinates: Array.from({ length: GEO_MAX_VERTICES }, (_, i) => [(i % 360) - 180, 0]) };
    const m = buildShapes(
      Array.from({ length: 6 }, (_, i) => ({ g: half, name: `s${i}` })),
      'g',
      'name',
      '',
      ''
    );
    expect(m.shapes).toHaveLength(5);
    expect(m.refused).toEqual({ total: 1 });
  });

  it('draws valid shapes, names refused ones and a click sends the caption as x', async () => {
    const ev = listen();
    draw({ mapLayer: 'shapes', geoField: 'area', labelField: 'zone', valueField: 'risk', pointClick: 'drill' }, [
      { zone: 'Zone A', risk: 5, area: JSON.stringify(square) },
      { zone: 'Zone B', risk: 7, area: '{"type":"Polygon","coordinates":[[[0,0],[1,0],[1,1]]]}' },
      { zone: 'Zone C', risk: 1, area: 'oops' }
    ]);
    await waitFor(() => expect(screen.getAllByTestId('shape')).toHaveLength(1));
    expect(document.body.textContent).toContain('2 values not drawn');
    fireEvent.click(screen.getByTestId('shape'));
    ev.stop();
    expect(ev.got[0]).toMatchObject({ intent: 'drill', chartType: 'shapemap', point: { x: 'Zone A', groups: {} }, value: 5 });
    expect(ev.got[0].row.area).toBeUndefined();
  });
});

describe('points keep their map and gain the point event', () => {
  it('a click on a point sends lat as x and lon (+ caption) as groups; tiles stay the default', async () => {
    const ev = listen();
    draw({ latField: 'lat', lonField: 'lon', labelField: 'city', pointClick: 'drill' }, [{ lat: 45.76, lon: 4.83, city: 'Lyon' }]);
    expect(screen.getByTestId('tiles')).toBeTruthy();
    fireEvent.click(screen.getAllByTestId('dot')[0]);
    ev.stop();
    expect(ev.got[0]).toMatchObject({ chartType: 'geomap', point: { x: 45.76, groups: { lon: '4.83', city: 'Lyon' } } });
  });

  it('without pointClick nothing is sent', () => {
    const ev = listen();
    draw({ latField: 'lat', lonField: 'lon' }, [{ lat: 47.37, lon: 8.54 }]);
    fireEvent.click(screen.getAllByTestId('dot')[0]);
    ev.stop();
    expect(ev.got).toHaveLength(0);
  });
});
