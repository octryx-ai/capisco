import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Pane, Polygon, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import type { LegendEntry, TableColumn } from '../../../viz';
import type { VizTheme } from '../../../viz/theme';
import { VizCard } from '../../vizkit';
import type { CountryShape } from '../../countrycontext/countryModel';
import { FOCUSABLE, mapExportSvg } from './mapKit';
import { pathRings } from './outline';
import { mapBackground, outlineBasemapCss } from './basemapStyle';
import type { LatLon } from './outline';

/**
 * The frame every map layer shares: the card (title, legend, table twin,
 * notes, export menu), the Leaflet map with the basemap - the bundled country
 * outlines (default, no request leaves the app) or the configured tiles - and
 * the fit to the layer's data. The layer draws its marks as children.
 */
export interface LayerView {
  summary: string[];
  legend: LegendEntry[];
  notes: string[];
  tableColumns: TableColumn[];
  tableRows: any[];
  exportRows?: any[];
  empty: boolean;
  emptyText?: string;
  /** [south, west, north, east] of what should be in view, null = Europe */
  bounds: [number, number, number, number] | null;
  ariaLabel: string;
}

export const DEFAULT_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '&copy; OpenStreetMap contributors';

interface Props {
  theme: VizTheme;
  title: string;
  view: LayerView;
  loading: boolean;
  error: string | null;
  exportMenu: boolean;
  showSummary: boolean;
  editMode: boolean;
  /** outline (default for the layers) or tiles (tileUrl, else public OSM as the point map) */
  basemap: 'outline' | 'tiles';
  tileUrl: string;
  /** country outlines once loaded (the outline basemap needs them) */
  shapes: CountryShape[] | null;
  height?: number;
  children: React.ReactNode;
}

export const LayerFrame: React.FC<Props> = ({ theme, title, view, loading, error, exportMenu, showSummary, editMode, basemap, tileUrl, shapes, height, children }) => {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const outline = basemap === 'outline';
  return (
    <div style={{ width: '100%', height: height && height > 0 ? height : '100%' }}>
      <VizCard
        theme={theme}
        title={title}
        showSummary={showSummary}
        summary={view.summary.filter(Boolean).join(' · ')}
        legend={view.legend}
        loading={loading || (outline && !shapes)}
        error={error}
        empty={view.empty && !loading}
        emptyText={view.emptyText}
        tableColumns={view.tableColumns}
        tableRows={view.tableRows}
        exportRows={view.exportRows}
        notes={view.notes}
        exportMenu={exportMenu}
        exportSvg={() => mapExportSvg(mapRef.current, theme)}
      >
        <div
          ref={mapRef}
          role="region"
          aria-label={view.ariaLabel}
          className="apb-geo-layer"
          style={{ position: 'relative', width: '100%', height: '100%', minHeight: 120 }}
        >
          <MapContainer
            key={`${basemap}-${tileUrl}`}
            center={[50, 10]}
            zoom={4}
            minZoom={1}
            maxZoom={outline ? 12 : 18}
            worldCopyJump={false}
            scrollWheelZoom={!editMode}
            zoomSnap={0.25}
            style={{ width: '100%', height: '100%', borderRadius: 'var(--apb-radius-sm)', zIndex: 0, background: mapBackground(theme) }}
          >
            {outline ? (
              shapes && <OutlineBasemap shapes={shapes} theme={theme} />
            ) : (
              <TileLayer url={tileUrl || DEFAULT_TILE_URL} attribution={OSM_ATTRIBUTION} />
            )}
            <FitTo bounds={view.bounds} />
            {children}
          </MapContainer>
          <style>{`.apb-geo-layer .leaflet-container{font-family:inherit}
${outlineBasemapCss('.apb-geo-layer', theme)}
.apb-geo-layer path.${FOCUSABLE}:focus{outline:none}
.apb-geo-layer path.${FOCUSABLE}:focus-visible{stroke:${theme.ink.primary};stroke-width:3px;stroke-opacity:1}
.apb-geo-layer .leaflet-control-attribution{background:${theme.surface}cc;color:${theme.ink.muted}}
.apb-geo-layer .leaflet-control-attribution a{color:${theme.ink.secondary}}
.apb-geo-layer .leaflet-bar a{background:${theme.surface};color:${theme.ink.primary};border-color:${theme.grid}}
.apb-geo-layer .leaflet-tooltip{background:${theme.surface};color:${theme.ink.primary};border-color:${theme.grid};font-size:11px}`}</style>
        </div>
      </VizCard>
    </div>
  );
};

/** The country outlines as one non-interactive layer under everything else. */
export const OutlineBasemap: React.FC<{ shapes: CountryShape[]; theme: VizTheme }> = ({ shapes, theme }) => {
  const polys = useMemo(() => shapes.map(s => ({ id: s.id, rings: pathRings(s.path).map(r => [r]) as LatLon[][][] })), [shapes]);
  const style = { color: theme.surface, weight: 0.6, fillColor: theme.grid, fillOpacity: 1, opacity: 1 };
  return (
    <Pane name="apb-basemap" style={{ zIndex: 250 }}>
      {polys.map((p, i) => (
        <Polygon
          key={p.id}
          positions={p.rings}
          interactive={false}
          pathOptions={style}
          smoothFactor={1.2}
          {...(i === 0 ? { attribution: 'Natural Earth' } : {})}
        />
      ))}
    </Pane>
  );
};

/** Fit to the data once per new extent; re-measure when the tile changes size (the grid layout resizes constantly). */
const FitTo: React.FC<{ bounds: [number, number, number, number] | null }> = ({ bounds }) => {
  const map = useMap();
  const key = bounds ? bounds.map(v => v.toFixed(3)).join(',') : 'none';
  const [fitted, setFitted] = useState('');
  useEffect(() => {
    if (key === fitted) return;
    setFitted(key);
    if (!bounds) {
      map.setView([50, 10], 4);
      return;
    }
    const [s, w, n, e] = bounds;
    if (s === n && w === e) {
      map.setView([s, w], 7);
      return;
    }
    map.fitBounds(L.latLngBounds([s, w], [n, e]), { padding: [24, 24], maxZoom: 9 });
  }, [key, fitted, bounds, map]);
  useEffect(() => {
    const el = map.getContainer();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);
  return null;
};

/** Union of [south, west, north, east] boxes. */
export const unionBounds = (boxes: Array<[number, number, number, number]>): [number, number, number, number] | null => {
  if (!boxes.length) return null;
  return [Math.min(...boxes.map(b => b[0])), Math.min(...boxes.map(b => b[1])), Math.max(...boxes.map(b => b[2])), Math.max(...boxes.map(b => b[3]))];
};
