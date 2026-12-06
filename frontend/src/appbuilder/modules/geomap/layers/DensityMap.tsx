import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import L from 'leaflet';
import { Polygon, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import type { ComponentRenderProps } from '../../registry';
import { useVizTheme, formatNumber } from '../../../viz';
import type { TableColumn } from '../../../viz';
import type { VizTheme } from '../../../viz/theme';
import { resolveI18n } from '../../../utils/textResolve';
import { fieldLabel } from '../../../utils/fieldLabels';
import {
  aggOf,
  emitPoint,
  fieldOr,
  formatOf,
  intProp,
  labelOf,
  sequentialScale,
  useCrossHighlight,
  useWidgetRows,
  valueText,
  vizOptions,
  MUTED_OPACITY
} from '../../vizkit';
import type { Agg, SequentialScale } from '../../vizkit';
import type { CountryShape } from '../../countrycontext/countryModel';
import { DEFAULT_TILE_URL, LayerFrame } from './LayerFrame';
import type { LayerView } from './LayerFrame';
import { FOCUSABLE, keyboardPath, loadCountryShapes } from './mapKit';
import { densityPoints, hexCorners, hexbin } from './densityModel';
import type { DensityPoint, HexCell } from './densityModel';

/**
 * Density map: many points as hexagons, binned anew on every zoom so a cell keeps its screen size and
 * zooming in splits it. Colour = rows (or the folded value) per cell on the single-hue scale.
 */
const SAMPLE = (() => {
  const centres: Array<[number, number, number]> = [
    [40.71, -74.0, 220],
    [42.36, -71.06, 90],
    [39.95, -75.17, 160],
    [38.9, -77.04, 140],
    [43.65, -79.38, 120],
    [41.88, -87.63, 60],
    [39.29, -76.61, 50]
  ];
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return centres.flatMap(([lat, lon, n]) =>
    Array.from({ length: n }, () => {
      const r = Math.sqrt(rnd()) * 0.9;
      const a = rnd() * Math.PI * 2;
      return { lat: +(lat + r * Math.sin(a) * 0.7).toFixed(4), lon: +(lon + r * Math.cos(a)).toFixed(4) };
    })
  );
})();

const pointBounds = (points: DensityPoint[]): [number, number, number, number] | null => {
  if (!points.length) return null;
  const b: [number, number, number, number] = [90, 180, -90, -180];
  for (const p of points) {
    b[0] = Math.min(b[0], p.lat);
    b[1] = Math.min(b[1], p.lon);
    b[2] = Math.max(b[2], p.lat);
    b[3] = Math.max(b[3], p.lon);
  }
  return b;
};

export interface CellSummary {
  cell: HexCell;
  lat: number;
  lon: number;
}

export const DensityMap: React.FC<ComponentRenderProps> = ({ component, editMode, pageId }) => {
  const { t } = useTranslation();
  const theme = useVizTheme(component.properties?.palette);
  const props = component.properties || {};
  const opts = vizOptions(props);
  const data = useWidgetRows(component, editMode, SAMPLE);
  const latField = fieldOr(props.latField, data.columns, 'x', 0, 'lat');
  const lonField = fieldOr(props.lonField, data.columns, 'group', 0, 'lon');
  const valueField = fieldOr(props.valueField, data.columns, 'metric', 0, '');
  const agg = aggOf(props.agg, 'sum');
  // without a value column the cells count rows: whole numbers
  const format = valueField ? formatOf(data.columns, valueField, props.valueFormat) : props.valueFormat || 'integer';
  const radius = intProp(props.binSize, 22, 8, 80) / 2;
  const steps = intProp(props.colorSteps, 5, 3, 9);
  const basemap = props.basemap === 'tiles' ? 'tiles' : 'outline';

  const [shapes, setShapes] = useState<CountryShape[] | null>(null);
  useEffect(() => {
    if (basemap !== 'outline') return;
    let live = true;
    loadCountryShapes()
      .then(s => {
        if (live) setShapes(s);
      })
      .catch(() => {
        if (live) setShapes([]);
      });
    return () => {
      live = false;
    };
  }, [basemap]);

  const input = useMemo(() => densityPoints(data.rows, latField, lonField, valueField), [data.rows, latField, lonField, valueField]);
  const [summary, setSummary] = useState<{ cells: CellSummary[]; scale: SequentialScale } | null>(null);
  const valueLabel = valueField ? labelOf(data.columns, valueField) || fieldLabel(valueField, t) : t('widget.hierarchy.rows', { defaultValue: 'Rows' });

  // cross-filter set by this map: cells holding a chosen place full, the rest muted
  const highlight = useCrossHighlight(component.id, props);
  const cellOpacity = useCallback(
    (cell: HexCell, points: DensityPoint[]): number => {
      if (!highlight.active) return 1;
      return cell.members.some(i => highlight.isChosen(points[i]?.rawLat, { [lonField]: String(points[i]?.rawLon ?? '') })) ? 1 : MUTED_OPACITY;
    },
    [highlight, lonField]
  );

  const onCell = useCallback(
    (c: CellSummary, points: DensityPoint[]) => {
      const p = points[c.cell.members[0]];
      emitPoint(opts, {
        componentId: component.id,
        pageId,
        queryName: props.queryName,
        chartType: 'densitymap',
        x: p.rawLat,
        groups: { [lonField]: String(p.rawLon ?? '') },
        value: c.cell.value,
        series: { key: valueField || 'rows', label: valueLabel },
        row: { [latField]: p.rawLat, [lonField]: p.rawLon, [valueField || 'rows']: c.cell.value }
      });
    },
    [opts.pointClick, opts.pointParam, component.id, pageId, props.queryName, latField, lonField, valueField, valueLabel]
  );

  const notes: string[] = [];
  if (input.skipped > 0) notes.push(t('widget.geomap.skipped', { defaultValue: '{{n}} without coordinates (skipped).', n: formatNumber(input.skipped) }));
  if (input.capped > 0)
    notes.push(
      t('widget.geolayer.densityCapped', {
        defaultValue: '{{n}} points left out (at most {{max}} are binned, thinned evenly).',
        n: formatNumber(input.capped),
        max: formatNumber(input.points.length)
      })
    );
  if (data.truncated) notes.push(t('widget.geolayer.truncated', { defaultValue: 'The query was cut at its row limit - the map may miss data.' }));

  const tableColumns: TableColumn[] = [
    { key: 'lat', label: fieldLabel(latField, t), align: 'right' },
    { key: 'lon', label: fieldLabel(lonField, t), align: 'right' },
    { key: 'rows', label: t('widget.hierarchy.rows', { defaultValue: 'Rows' }) },
    { key: 'places', label: t('widget.geolayer.places', { defaultValue: 'Places' }) },
    ...(valueField ? [{ key: 'value', label: valueLabel }] : [])
  ];
  const exportRows = useMemo(
    () =>
      (summary?.cells || [])
        .slice()
        .sort((a, b) => (b.cell.value ?? 0) - (a.cell.value ?? 0))
        .map(c => ({ lat: +c.lat.toFixed(4), lon: +c.lon.toFixed(4), rows: c.cell.rows, places: c.cell.places, value: c.cell.value })),
    [summary]
  );
  const scale = summary?.scale;
  const view: LayerView = {
    summary: [
      valueLabel,
      `n = ${formatNumber(input.points.length)}`,
      t('widget.geolayer.cellsAtZoom', { defaultValue: '{{n}} cells at this zoom', n: formatNumber(summary?.cells.length || 0) })
    ],
    legend: scale ? scale.swatches.map((c, i) => ({ label: `${valueText(scale.edges[i], format)}–${valueText(scale.edges[i + 1], format)}`, color: c })) : [],
    notes,
    tableColumns,
    tableRows: exportRows.map(r => ({ ...r, value: valueText(r.value, format) })),
    exportRows,
    empty: input.points.length === 0,
    emptyText: t('widget.geomap.noPoints', { defaultValue: 'No points with coordinates' }),
    bounds: pointBounds(input.points),
    ariaLabel: t('widget.geolayer.densityAria', { defaultValue: 'Density map of {{n}} points; the table view lists the cells', n: input.points.length })
  };

  return (
    <LayerFrame
      theme={theme}
      title={resolveI18n(component.content, t) || t('widget.geolayer.densityTitle', { defaultValue: 'Density' })}
      view={view}
      loading={data.loading}
      error={data.error}
      exportMenu={opts.exportMenu}
      showSummary={opts.showSummary}
      editMode={editMode}
      basemap={basemap}
      tileUrl={props.tileUrl || DEFAULT_TILE_URL}
      shapes={shapes}
      height={parseInt(props.height || '', 10)}
    >
      <DensityLayer
        points={input.points}
        radius={radius}
        agg={agg}
        weighted={!!valueField}
        steps={steps}
        theme={theme}
        clickable={!!opts.pointClick}
        cellOpacity={cellOpacity}
        onSummary={setSummary}
        onCell={onCell}
        label={c =>
          [
            t('widget.geolayer.cellRows', { defaultValue: '{{n}} rows', n: formatNumber(c.cell.rows) }),
            valueField ? `${valueLabel}: ${valueText(c.cell.value, format)}` : '',
            c.cell.places > 1 ? t('widget.geolayer.cellZoom', { defaultValue: '{{n}} places - click to zoom in', n: formatNumber(c.cell.places) }) : ''
          ]
            .filter(Boolean)
            .join(' · ')
        }
      />
    </LayerFrame>
  );
};

interface LayerProps {
  points: DensityPoint[];
  radius: number;
  agg: Agg;
  weighted: boolean;
  steps: number;
  theme: VizTheme;
  clickable: boolean;
  cellOpacity: (cell: HexCell, points: DensityPoint[]) => number;
  onSummary: (s: { cells: CellSummary[]; scale: SequentialScale }) => void;
  onCell: (c: CellSummary, points: DensityPoint[]) => void;
  label: (c: CellSummary) => string;
}

const DensityLayer: React.FC<LayerProps> = ({ points, radius, agg, weighted, steps, theme, clickable, cellOpacity, onSummary, onCell, label }) => {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  const [frame, setFrame] = useState(0);
  useMapEvents({ zoomend: () => setZoom(map.getZoom()), moveend: () => setFrame(f => f + 1) });
  const activators = useRef(new Map<string, () => void>());
  // binning per zoom: pixels of the whole world at this zoom, so cells do not wander when the map pans
  const binned = useMemo(() => {
    const pixels = points.map(p => map.project([p.lat, p.lon], zoom));
    const cells = hexbin(pixels, points, radius, agg, weighted);
    const summaries: CellSummary[] = cells.map(cell => {
      const ll = map.unproject([cell.cx, cell.cy], zoom);
      return { cell, lat: ll.lat, lon: ll.lng };
    });
    const scale = sequentialScale(
      theme,
      cells.map(c => c.value ?? 0),
      steps,
      0
    );
    return { summaries, scale };
  }, [points, map, zoom, radius, agg, weighted, theme, steps]);
  useEffect(() => {
    onSummary({ cells: binned.summaries, scale: binned.scale });
  }, [binned, onSummary]);
  // only the cells in view (plus a margin) are drawn
  const visible = useMemo(() => {
    void frame;
    const pb = map.getPixelBounds();
    const m = radius * 2;
    return binned.summaries.filter(s => s.cell.cx >= pb.min!.x - m && s.cell.cx <= pb.max!.x + m && s.cell.cy >= pb.min!.y - m && s.cell.cy <= pb.max!.y + m);
  }, [binned, frame, map, radius]);
  const activate = (s: CellSummary) => {
    if (s.cell.places > 1) {
      const b = pointBounds(s.cell.members.map(i => points[i]))!;
      map.fitBounds(L.latLngBounds([b[0], b[1]], [b[2], b[3]]), { padding: [40, 40], maxZoom: Math.min(map.getMaxZoom(), zoom + 4) });
    } else if (clickable) {
      onCell(s, points);
    }
  };
  activators.current.clear();
  return (
    <>
      {visible.map(s => {
        const corners = hexCorners(s.cell.cx, s.cell.cy, radius - 0.5).map(([x, y]) => {
          const ll = map.unproject([x, y], zoom);
          return [ll.lat, ll.lng] as [number, number];
        });
        const active = s.cell.places > 1 || clickable;
        if (active) activators.current.set(s.cell.key, () => activate(s));
        return (
          <Polygon
            key={`${zoom}:${s.cell.key}`}
            positions={corners}
            pathOptions={{
              color: theme.surface,
              weight: 0.5,
              fillColor: binned.scale.color(s.cell.value ?? 0),
              fillOpacity: 0.85 * cellOpacity(s.cell, points),
              className: active ? FOCUSABLE : undefined
            }}
            eventHandlers={{
              click: () => activate(s),
              add: e => keyboardPath(e.target, label(s), active ? () => activators.current.get(s.cell.key)?.() : null)
            }}
          >
            <Tooltip sticky>{label(s)}</Tooltip>
          </Polygon>
        );
      })}
    </>
  );
};

export default DensityMap;
