import { MapController } from './MapController';
import { useDatasetWidgetRows } from '../vizkit/useDatasetWidgetRows';
import { MapPoint, truthy, distanceKm, arrowIcon } from './pointMapMarkers';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapContainer, TileLayer, CircleMarker, Circle, Polyline, Marker, Popup, Tooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { ComponentRenderProps } from '../registry';
import { resolveI18n } from '../../utils/textResolve';
import {
  useVizTheme,
  seriesColor,
  formatNumber,
  toNumber
} from '../../viz';
import type { LegendEntry, TableColumn } from '../../viz';
import { fieldLabel } from '../../utils/fieldLabels';
import { VizCard, emitPoint, pinnedColor, textMap, useCrossHighlight, vizOptions } from '../vizkit';
import type { CountryShape } from '../countrycontext/countryModel';
import { FlowMap } from './layers/FlowMap';
import { DensityMap } from './layers/DensityMap';
import { ShapeMap } from './layers/ShapeMap';
import { OutlineBasemap } from './layers/LayerFrame';
import { mapBackground, outlineBasemapCss } from './layers/basemapStyle';
import { loadCountryShapes, mapExportSvg } from './layers/mapKit';
import { uiLocale } from '../../../utils/intlLocale';
import { showSummary } from '../widgetSummary';

/**
 * Leaflet map with point markers from row data. Deliberately CircleMarker rather than icon markers: the
 * circle's area carries the value (radius) and the fill the category - and the well-known problem with
 * Leaflet's default icon assets (missing marker-icon.png under bundlers) does not arise in the first place.
 */

const SERIES_CEILING = 8;
/**
 * Internal sentinel for the bundled rest, never shown as it stands: the label
 * the user reads comes from the translation, so the token must not carry a
 * language of its own.
 */
const OTHER = '__other__';
const RADIUS_MIN = 4;
const RADIUS_MAX = 14;

/** Default: public OSM tiles; an internal tile server via property. */
const DEFAULT_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '&copy; OpenStreetMap contributors';

/** Sample data in the editor: five points in North America. */
const SAMPLE_DATA = [
  { city: 'New York', lat: 40.7128, lon: -74.006, amount: 420, region: 'East' },
  { city: 'Boston', lat: 42.3601, lon: -71.0589, amount: 860, region: 'East' },
  { city: 'Chicago', lat: 41.8781, lon: -87.6298, amount: 640, region: 'Central' },
  { city: 'Houston', lat: 29.7604, lon: -95.3698, amount: 300, region: 'South' },
  { city: 'Seattle', lat: 47.6062, lon: -122.3321, amount: 510, region: 'West' }
];

/** The map's layer (mapLayer): points (default, the original map), flows, density or shapes (GeoJSON) - layers/*. */
export const mapLayerOf = (props: Record<string, unknown> | undefined): 'points' | 'flows' | 'density' | 'shapes' => {
  const v = String(props?.mapLayer ?? '').trim();
  return v === 'flows' || v === 'density' || v === 'shapes' ? v : 'points';
};

export const GeomapComponent: React.FC<ComponentRenderProps> = (p) => {
  switch (mapLayerOf(p.component.properties)) {
    case 'flows': return <FlowMap {...p} />;
    case 'density': return <DensityMap {...p} />;
    case 'shapes': return <ShapeMap {...p} />;
    default: return <PointMap {...p} />;
  }
};

const PointMap: React.FC<ComponentRenderProps> = ({ component, editMode, pageId }) => {
  const { t } = useTranslation();
  const otherLabel = t('widget.otherCategory', { defaultValue: 'Other' });
  const theme = useVizTheme(component.properties?.palette);
  const props = component.properties || {};

  const latField = props.latField || 'lat';
  const lonField = props.lonField || 'lon';
  const valueField = props.valueField || '';
  const labelField = props.labelField || '';
  const colorField = props.colorField || '';
  const tileUrl = props.tileUrl || DEFAULT_TILE_URL;
  // basemap: '' / 'tiles' = tiles as before; 'outline' = the bundled country outlines, no request leaves the app
  const outline = props.basemap === 'outline';
  // export menu like the other map layers (PNG of the drawn marks without tiles, CSV, Excel); exportMenu 'false' = off
  const opts = vizOptions(props);
  const mapRef = useRef<HTMLDivElement | null>(null);
  // cross-filter set by this map: the chosen points full, the rest muted
  const highlight = useCrossHighlight(component.id, props);
  const [shapes, setShapes] = useState<CountryShape[] | null>(null);
  useEffect(() => {
    if (!outline) return;
    let live = true;
    loadCountryShapes().then(s => { if (live) setShapes(s); }).catch(() => { if (live) setShapes([]); });
    return () => { live = false; };
  }, [outline]);
  const height = parseInt(props.height || '', 10);
  const dataLimit = Math.max(1, parseInt(props.dataLimit || '2000', 10) || 2000);
  const orderField = props.orderField || '';
  const focusField = props.focusField || '';
  const speedField = props.speedField || '';
  // Optional: without a limit no segment is highlighted.
  const speedLimit = toNumber(props.speedLimit);
  const segmentLabelField = props.segmentLabelField || '';
  const detailField = props.detailField || '';
  const accuracyField = props.accuracyField || '';
  const radiusSteps = useMemo(
    () => String(props.radiusOptions || '').split(',').map((x) => toNumber(x.trim())).filter((x): x is number => x !== null && x > 0),
    [props.radiusOptions]
  );
  const [radiusKm, setRadiusKm] = useState<number | null>(null);
  useEffect(() => {
    const preset = toNumber(props.radiusDefault);
    setRadiusKm(preset !== null && preset > 0 ? preset : radiusSteps[0] ?? null);
  }, [props.radiusDefault, radiusSteps]);

  const { rows, loading, error } = useDatasetWidgetRows(component, editMode, SAMPLE_DATA, 2000);

  // ---------------------------------------------------------------- Preparation
  const prepared = useMemo(() => {
    const valid: MapPoint[] = [];
    // Silently skip rows without parseable coordinates, but count them - the
    // "n without coordinates" notice replaces swallowing them quietly.
    let skipped = 0;
    rows.forEach((r) => {
      const lat = toNumber(r?.[latField]);
      const lon = toNumber(r?.[lonField]);
      if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        skipped += 1;
        return;
      }
      valid.push({
        lat,
        lon,
        value: valueField ? toNumber(r?.[valueField]) : null,
        label: labelField ? String(r?.[labelField] ?? '-') : '',
        category: colorField ? String(r?.[colorField] ?? '-') : '',
        order: orderField ? String(r?.[orderField] ?? '') : '',
        focus: focusField ? truthy(r?.[focusField]) : false,
        speed: speedField ? toNumber(r?.[speedField]) : null,
        segmentLabel: segmentLabelField ? String(r?.[segmentLabelField] ?? '') : '',
        detail: detailField ? String(r?.[detailField] ?? '') : '',
        accuracyKm: accuracyField ? toNumber(r?.[accuracyField]) : null,
        rawLat: r?.[latField],
        rawLon: r?.[lonField],
        rawLabel: labelField ? r?.[labelField] : undefined
      });
    });
    // A trajectory is drawn in its own order, whatever order the rows came in.
    if (orderField) valid.sort((a, b) => a.order.localeCompare(b.order));

    // Categories: the eight most frequent stay separate, the rest is bundled.
    // The selection follows frequency, but the COLOUR follows alphabetical
    // order - rank must not shift a colour.
    const counts = new Map<string, number>();
    if (colorField) valid.forEach((p) => counts.set(p.category, (counts.get(p.category) || 0) + 1));
    const ranked = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    const kept = new Set(ranked.slice(0, SERIES_CEILING).map(([name]) => name));
    const dropped = ranked.length - kept.size;
    const points = valid.map((p) =>
      colorField && !kept.has(p.category) ? { ...p, category: OTHER } : p
    );
    const colorOrder = Array.from(kept).sort((a, b) => a.localeCompare(b, uiLocale()));

    // Truncation by thinning evenly - never cut off the end, otherwise the map
    // shows only the beginning of the sort order.
    let shown = points;
    let stride = 1;
    // A trajectory is never thinned (a gap would invent a jump); the limit cuts the oldest end instead.
    if (orderField && points.length > dataLimit) {
      shown = points.slice(points.length - dataLimit);
    } else if (points.length > dataLimit) {
      stride = Math.ceil(points.length / dataLimit);
      shown = points.filter((_p, i) => i % stride === 0);
    }

    return { points, shown, colorOrder, dropped, stride, skipped };
  }, [rows, latField, lonField, valueField, labelField, colorField, dataLimit, orderField, focusField, speedField,
      segmentLabelField, detailField, accuracyField]);

  // Centre of the distance rings: the focus point, otherwise the last point of the route.
  const center = useMemo(() => {
    const focus = prepared.shown.find((p) => p.focus);
    if (focus) return focus;
    return orderField && prepared.shown.length > 0 ? prepared.shown[prepared.shown.length - 1] : null;
  }, [prepared.shown, orderField]);
  const inside = useMemo(() => {
    if (!center || radiusKm === null) return null;
    const others = prepared.shown.filter((p) => p !== center);
    return { n: others.filter((p) => distanceKm(center, p) <= radiusKm).length, all: others.length };
  }, [center, radiusKm, prepared.shown]);
  const aboveLimit = useCallback(
    (p: { speed: number | null }): boolean => speedLimit !== null && p.speed !== null && p.speed > speedLimit,
    [speedLimit]
  );
  const segmentsAboveLimit = useMemo(
    () => (orderField && speedField ? prepared.shown.filter((p, i) => i > 0 && aboveLimit(p)).length : 0),
    [orderField, speedField, prepared.shown, aboveLimit]
  );

  const colorMap = useMemo(() => textMap(props.colorMap), [props.colorMap]);
  const colorOf = useCallback(
    (name: string): string => {
      if (!colorField) return seriesColor(theme, 0);
      if (name === OTHER) return theme.deemphasis;
      const idx = prepared.colorOrder.indexOf(name);
      return pinnedColor(theme, colorMap, name) ?? seriesColor(theme, idx < 0 ? 0 : idx);
    },
    [colorField, prepared.colorOrder, theme, colorMap]
  );

  // Size mapping: radius between 4 and 14px, the area follows the square root
  // of the value so that double the value does not mean four times the area.
  const radiusScale = useMemo(() => {
    if (!valueField) return null;
    let lo = Infinity;
    let hi = -Infinity;
    prepared.shown.forEach((p) => {
      if (p.value === null) return;
      if (p.value < lo) lo = p.value;
      if (p.value > hi) hi = p.value;
    });
    if (!Number.isFinite(lo)) return null;
    const sLo = Math.sqrt(Math.max(0, lo));
    const sHi = Math.sqrt(Math.max(0, hi));
    return {
      lo,
      hi,
      radius: (v: number | null): number => {
        if (v === null) return RADIUS_MIN;
        if (sHi === sLo) return (RADIUS_MIN + RADIUS_MAX) / 2;
        const s = Math.sqrt(Math.max(0, v));
        return RADIUS_MIN + ((s - sLo) / (sHi - sLo)) * (RADIUS_MAX - RADIUS_MIN);
      }
    };
  }, [valueField, prepared.shown]);

  // ---------------------------------------------------------------- Frame details
  const legend: LegendEntry[] = useMemo(() => {
    if (!colorField) return [];
    const names = [...prepared.colorOrder];
    if (prepared.shown.some((p) => p.category === OTHER)) names.push(OTHER);
    return names.map((name) => ({ label: name === OTHER ? otherLabel : name, color: colorOf(name) }));
  }, [colorField, prepared.colorOrder, prepared.shown, colorOf, otherLabel]);

  // Field names only where they explain something (a plain point map); a
  // trajectory names its places itself.
  const subtitleParts: string[] = orderField
    ? [`n = ${formatNumber(prepared.shown.length)}`]
    : [`${fieldLabel(latField, t)} / ${fieldLabel(lonField, t)}`, `n = ${formatNumber(prepared.shown.length)}`];
  if (radiusScale) {
    subtitleParts.push(
      t('widget.geomap.radiusScale', {
        defaultValue: 'Circle radius {{min}}–{{max}}px ≙ {{field}} {{lo}}–{{hi}}',
        min: RADIUS_MIN,
        max: RADIUS_MAX,
        field: valueField,
        lo: formatNumber(radiusScale.lo, Number.isInteger(radiusScale.lo) ? 0 : 2),
        hi: formatNumber(radiusScale.hi, Number.isInteger(radiusScale.hi) ? 0 : 2)
      })
    );
  }

  if (inside && radiusKm !== null) {
    subtitleParts.push(t('widget.geomap.insideRadius', {
      defaultValue: 'within {{km}} km: {{n}} of {{all}}',
      km: formatNumber(radiusKm),
      n: formatNumber(inside.n),
      all: formatNumber(inside.all)
    }));
  }
  if (segmentsAboveLimit > 0 && speedLimit !== null) {
    subtitleParts.push(t('widget.geomap.aboveSpeedLimit', {
      defaultValue: '{{n}} segments above speed {{limit}}',
      n: formatNumber(segmentsAboveLimit),
      limit: formatNumber(speedLimit)
    }));
  }

  const notes: string[] = [];
  if (prepared.skipped > 0) {
    notes.push(t('widget.geomap.skipped', {
      defaultValue: '{{n}} without coordinates (skipped).',
      n: formatNumber(prepared.skipped)
    }));
  }
  if (prepared.stride > 1) {
    notes.push(
      t('widget.pointsThinned', {
        defaultValue: 'Truncated: {{shown}} of {{all}} points drawn (thinned out evenly, every {{stride}}. point; limit {{limit}}).',
        shown: formatNumber(prepared.shown.length),
        all: formatNumber(prepared.points.length),
        stride: prepared.stride,
        limit: formatNumber(dataLimit)
      })
    );
  }
  if (prepared.dropped > 0) {
    notes.push(t('widget.categoriesBundled', {
      defaultValue: '{{n}} more categories are bundled into "{{other}}" (at most {{max}} series).',
      n: prepared.dropped,
      other: otherLabel,
      max: SERIES_CEILING
    }));
  }

  const tableColumns: TableColumn[] = [
    ...(orderField ? [{ key: 'order', label: fieldLabel(orderField, t), align: 'left' as const }] : []),
    ...(labelField ? [{ key: 'label', label: fieldLabel(labelField, t), align: 'left' as const }] : []),
    { key: 'lat', label: fieldLabel(latField, t), align: 'right' },
    { key: 'lon', label: fieldLabel(lonField, t), align: 'right' },
    ...(valueField ? [{ key: 'value', label: fieldLabel(valueField, t), align: 'right' as const }] : []),
    ...(colorField ? [{ key: 'category', label: fieldLabel(colorField, t), align: 'left' as const }] : [])
  ];
  const tableRows = useMemo(
    () => prepared.shown.map((p) => ({ order: p.order || '-', label: p.label || '-', lat: p.lat, lon: p.lon, value: p.value, category: p.category || '-' })),
    [prepared.shown]
  );

  // The tile URL rarely changes; a key then forces a rebuild, because
  // MapContainer does not pick up its props after mount.
  const mapKey = `${component.id}-${outline ? 'outline' : tileUrl}`;

  // click on a point: the chart point event (drill: x = latitude column, groups = longitude [+ caption])
  const onPoint = (p: MapPoint) => {
    const groups: Record<string, string> = { [lonField]: String(p.rawLon ?? '') };
    if (labelField) groups[labelField] = String(p.rawLabel ?? '');
    emitPoint(opts, { componentId: component.id, pageId, queryName: props.queryName, chartType: 'geomap', x: p.rawLat, groups, value: p.value,
      series: valueField ? { key: valueField, label: fieldLabel(valueField, t) } : null,
      row: { [latField]: p.rawLat, ...groups, ...(valueField ? { [valueField]: p.value } : {}) } });
  };

  const pointOpacity = (p: MapPoint): number => {
    if (!highlight.active) return 1;
    const groups: Record<string, string> = { [lonField]: String(p.rawLon ?? '') };
    if (labelField) groups[labelField] = String(p.rawLabel ?? '');
    return highlight.opacity(p.rawLat, groups);
  };

  return (
    <div style={{ width: '100%', height: Number.isFinite(height) && height > 0 ? height : '100%' }}>
      <VizCard
        theme={theme}
        title={resolveI18n(component.content, t) || t('widget.geomap.title', { defaultValue: 'Map' })}
        showSummary={showSummary(component.properties)}
        summary={subtitleParts.join(' · ')}
        legend={legend}
        loading={loading}
        error={error}
        empty={prepared.shown.length === 0 && !loading}
        emptyText={t('widget.geomap.noPoints', { defaultValue: 'No points with coordinates' })}
        tableColumns={tableColumns}
        tableRows={tableRows}
        notes={notes}
        exportMenu={opts.exportMenu}
        exportSvg={() => mapExportSvg(mapRef.current, theme)}
      >
        <div ref={mapRef} className="apb-geo-points" style={{ position: 'relative', width: '100%', height: '100%', minHeight: 120 }}>
          <MapContainer
            key={mapKey}
            center={[20, 0]}
            zoom={2}
            scrollWheelZoom={!editMode}
            style={{ width: '100%', height: '100%', borderRadius: 'var(--apb-radius-sm)', zIndex: 0, ...(outline ? { background: mapBackground(theme) } : {}) }}
          >
            {outline ? shapes && <OutlineBasemap shapes={shapes} theme={theme} /> : <TileLayer url={tileUrl} attribution={OSM_ATTRIBUTION} />}
            <MapController points={prepared.shown} />
            {accuracyField && prepared.shown.map((p, i) => (p.accuracyKm !== null && p.accuracyKm > 0 ? (
              <Circle key={`acc-${i}`} center={[p.lat, p.lon]} radius={p.accuracyKm * 1000} interactive={false}
                pathOptions={{ color: theme.ink.muted, weight: 1, opacity: 0.5, dashArray: '2 4', fillColor: theme.ink.muted, fillOpacity: 0.12 }} />
            ) : null))}
            {center && radiusKm !== null && (
              <Circle center={[center.lat, center.lon]} radius={radiusKm * 1000} interactive={false}
                pathOptions={{ color: theme.categorical[0], weight: 1.5, dashArray: '6 6', fillOpacity: 0.04 }} />
            )}
            {orderField && prepared.shown.slice(1).map((p, i) => {
              const from = prepared.shown[i];
              const fast = aboveLimit(p);
              const color = fast ? theme.status.warning : theme.ink.secondary;
              return (
                <React.Fragment key={`seg-${i}`}>
                  <Polyline positions={[[from.lat, from.lon], [p.lat, p.lon]]}
                    pathOptions={{ color, weight: fast ? 3 : 2, opacity: 0.85, dashArray: fast ? '8 6' : undefined }}>
                    {p.segmentLabel && <Tooltip sticky>{p.segmentLabel}</Tooltip>}
                  </Polyline>
                  {(from.lat !== p.lat || from.lon !== p.lon) && (
                    <Marker position={[(from.lat + p.lat) / 2, (from.lon + p.lon) / 2]} icon={arrowIcon(from, p, color)} interactive={false} />
                  )}
                </React.Fragment>
              );
            })}
            {prepared.shown.map((p, i) => (
              <CircleMarker
                key={i}
                center={[p.lat, p.lon]}
                eventHandlers={opts.pointClick ? { click: () => onPoint(p) } : undefined}
                radius={p.focus ? RADIUS_MAX : radiusScale ? radiusScale.radius(p.value) : orderField ? RADIUS_MIN + 5 : RADIUS_MIN + 2}
                pathOptions={{
                  color: p.focus ? theme.ink.primary : theme.surface,
                  weight: p.focus ? 3 : 1,
                  fillColor: p.focus ? theme.status.critical : colorOf(p.category),
                  fillOpacity: 0.85 * pointOpacity(p),
                  opacity: pointOpacity(p)
                }}
              >
                {orderField && prepared.shown.length <= 60 && (
                  <Tooltip permanent direction="center" className="apb-geo-seq" opacity={1}>{i + 1}</Tooltip>
                )}
                {(labelField || valueField || colorField || detailField) && (
                  <Popup>
                    <div style={{ fontSize: '12px' }}>
                      {orderField && <div style={{ color: theme.ink.muted }}>#{i + 1}</div>}
                      {labelField && <div style={{ fontWeight: 600 }}>{p.label}</div>}
                      {detailField && p.detail && <div>{p.detail}</div>}
                      {segmentLabelField && i > 0 && p.segmentLabel && <div>{p.segmentLabel}</div>}
                      {colorField && <div>{fieldLabel(colorField, t)}: {p.category}</div>}
                      {valueField && (
                        <div>
                          {fieldLabel(valueField, t)}: {p.value === null ? '-' : formatNumber(p.value, Number.isInteger(p.value) ? 0 : 2)}
                        </div>
                      )}
                      <div>{formatNumber(p.lat, 4)} / {formatNumber(p.lon, 4)}</div>
                    </div>
                  </Popup>
                )}
              </CircleMarker>
            ))}
          </MapContainer>
          {radiusSteps.length > 0 && center && (
            <div style={{ position: 'absolute', top: 8, right: 8, zIndex: 1000, display: 'flex', gap: 4, background: theme.surface,
              border: `1px solid ${theme.grid}`, borderRadius: 'var(--apb-radius-sm)', padding: 3 }}>
              {[...radiusSteps, 0].map((km) => {
                const active = km === 0 ? radiusKm === null : radiusKm === km;
                return (
                  <button key={km} type="button" onClick={() => setRadiusKm(km === 0 ? null : km)}
                    style={{ border: 'none', cursor: 'pointer', fontSize: 11, padding: '3px 7px', borderRadius: 'var(--apb-radius-sm)',
                      background: active ? theme.categorical[0] : 'transparent', color: active ? '#fff' : theme.ink.secondary }}>
                    {km === 0 ? t('widget.geomap.radiusOff', { defaultValue: 'no radius' }) : `${formatNumber(km)} km`}
                  </button>
                );
              })}
            </div>
          )}
          <style>{`.apb-geo-arrow{background:none;border:none}.leaflet-tooltip.apb-geo-seq{background:transparent;border:none;box-shadow:none;
            color:#fff;font:600 10px/1 var(--apb-font, sans-serif);padding:0}.leaflet-tooltip.apb-geo-seq:before{display:none}
${outlineBasemapCss('.apb-geo-points', theme)}
.apb-geo-points .leaflet-control-attribution{background:${theme.surface}cc;color:${theme.ink.muted}}
.apb-geo-points .leaflet-control-attribution a{color:${theme.ink.secondary}}
.apb-geo-points .leaflet-bar a{background:${theme.surface};color:${theme.ink.primary};border-color:${theme.grid}}`}</style>
        </div>
      </VizCard>
    </div>
  );
};

export default GeomapComponent;
