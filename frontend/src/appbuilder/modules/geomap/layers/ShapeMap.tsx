import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import L from 'leaflet';
import { GeoJSON as GeoJsonLayer, Tooltip } from 'react-leaflet';
import type { FeatureCollection } from 'geojson';
import type { ComponentRenderProps } from '../../registry';
import { useVizTheme, formatNumber } from '../../../viz';
import type { LegendEntry, TableColumn } from '../../../viz';
import { resolveI18n } from '../../../utils/textResolve';
import { fieldLabel } from '../../../utils/fieldLabels';
import { categoryColor, emitPoint, formatOf, intProp, labelOf, sequentialScale, useCrossHighlight, useWidgetRows, valueText, vizOptions } from '../../vizkit';
import type { CountryShape } from '../../countrycontext/countryModel';
import { DEFAULT_TILE_URL, LayerFrame, unionBounds } from './LayerFrame';
import type { LayerView } from './LayerFrame';
import { FOCUSABLE, keyboardPath, loadCountryShapes } from './mapKit';
import { buildShapes, GEO_MAX_CHARS, GEO_MAX_SHAPES, GEO_MAX_VERTICES, GEO_MAX_VERTICES_TOTAL } from './geojsonModel';
import type { GeoRefusal, Shape } from './geojsonModel';

/**
 * Shape map: polygons, lines or points from a query column holding GeoJSON (a
 * service area, a zone, a route). Every value is validated and size-capped
 * before it is drawn (geojsonModel); fill by value or by category; a click on
 * a shape sends the point event with the label column as x.
 */
const ring = (lon: number, lat: number, dx: number, dy: number) => [
  [lon - dx, lat - dy],
  [lon + dx, lat - dy],
  [lon + dx, lat + dy],
  [lon - dx, lat + dy],
  [lon - dx, lat - dy]
];
const SAMPLE = [
  { zone: 'Zone A', demand: 82, area: JSON.stringify({ type: 'Polygon', coordinates: [ring(2.35, 48.86, 0.35, 0.2)] }) },
  { zone: 'Zone B', demand: 41, area: JSON.stringify({ type: 'Polygon', coordinates: [ring(4.83, 45.76, 0.3, 0.18)] }) },
  { zone: 'Zone C', demand: 63, area: JSON.stringify({ type: 'Polygon', coordinates: [ring(5.37, 43.3, 0.25, 0.15)] }) },
  {
    zone: 'Route 1',
    demand: 25,
    area: JSON.stringify({
      type: 'LineString',
      coordinates: [
        [2.35, 48.86],
        [3.08, 47.0],
        [4.83, 45.76],
        [4.81, 43.95],
        [5.37, 43.3]
      ]
    })
  }
];

export const ShapeMap: React.FC<ComponentRenderProps> = ({ component, editMode, pageId }) => {
  const { t } = useTranslation();
  const theme = useVizTheme(component.properties?.palette);
  const props = component.properties || {};
  const opts = vizOptions(props);
  const data = useWidgetRows(component, editMode, SAMPLE);
  const geoField = String(props.geoField || '').trim() || (data.sample ? 'area' : '');
  const labelField = String(props.labelField || '').trim() || (data.sample ? 'zone' : '');
  const valueField = String(props.valueField || '').trim() || (data.sample ? 'demand' : '');
  const colorField = String(props.colorField || '').trim();
  const format = formatOf(data.columns, valueField, props.valueFormat);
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

  const model = useMemo(
    () => (geoField ? buildShapes(data.rows, geoField, labelField, valueField, colorField) : { shapes: [], refused: {}, vertices: 0 }),
    [data.rows, geoField, labelField, valueField, colorField]
  );
  const values = model.shapes.map(s => s.value).filter((v): v is number => v !== null);
  const scale = useMemo(() => sequentialScale(theme, values, steps), [theme, values.join(','), steps]);
  const categories = useMemo(() => [...new Set(model.shapes.map(s => s.category))].sort((a, b) => a.localeCompare(b)), [model.shapes]);
  const colorOf = (s: Shape): string => {
    if (valueField && s.value !== null) return scale.color(s.value);
    if (colorField) return categoryColor(theme, s.category, categories.indexOf(s.category), opts.stableColors, pageId);
    return theme.categorical[0];
  };
  const valueLabel = valueField ? labelOf(data.columns, valueField) || fieldLabel(valueField, t) : '';
  const nameOf = (s: Shape) => s.label || t('widget.geolayer.shapeN', { defaultValue: 'Shape {{n}}', n: s.index + 1 });

  // cross-filter set by this map: the chosen shapes full, the rest muted
  const highlight = useCrossHighlight(component.id, props);
  const opacityOf = (s: Shape): number => (highlight.active ? highlight.opacity(labelField ? s.rawLabel : s.index, null, s.row) : 1);

  const onShape = (s: Shape) =>
    emitPoint(opts, {
      componentId: component.id,
      pageId,
      queryName: props.queryName,
      chartType: 'shapemap',
      x: labelField ? s.rawLabel : s.index,
      value: s.value,
      series: valueField ? { key: valueField, label: valueLabel } : null,
      row: s.row
    });

  const reasons: Record<GeoRefusal, string> = {
    parse: t('widget.geolayer.refusedParse', { defaultValue: 'not JSON' }),
    type: t('widget.geolayer.refusedType', { defaultValue: 'not a GeoJSON geometry' }),
    coords: t('widget.geolayer.refusedCoords', { defaultValue: 'coordinates missing or out of range' }),
    ring: t('widget.geolayer.refusedRing', { defaultValue: 'polygon ring not closed' }),
    size: t('widget.geolayer.refusedSize', { defaultValue: 'longer than {{n}} characters', n: formatNumber(GEO_MAX_CHARS) }),
    vertices: t('widget.geolayer.refusedVertices', { defaultValue: 'more than {{n}} points', n: formatNumber(GEO_MAX_VERTICES) }),
    empty: t('widget.geolayer.refusedEmpty', { defaultValue: 'empty' }),
    total: t('widget.geolayer.refusedTotal', {
      defaultValue: 'beyond {{shapes}} shapes or {{points}} points in total',
      shapes: formatNumber(GEO_MAX_SHAPES),
      points: formatNumber(GEO_MAX_VERTICES_TOTAL)
    })
  };
  const refused = Object.entries(model.refused) as Array<[GeoRefusal, number]>;
  const notes: string[] = [];
  if (refused.length) {
    notes.push(
      t('widget.geolayer.refused', {
        defaultValue: '{{n}} values not drawn: {{reasons}}.',
        n: formatNumber(refused.reduce((s, [, n]) => s + n, 0)),
        reasons: refused.map(([r, n]) => `${formatNumber(n)} ${reasons[r]}`).join(', ')
      })
    );
  }
  if (data.truncated) notes.push(t('widget.geolayer.truncated', { defaultValue: 'The query was cut at its row limit - the map may miss data.' }));

  const tableColumns: TableColumn[] = [
    { key: 'label', label: labelField ? fieldLabel(labelField, t) : t('widget.geolayer.shape', { defaultValue: 'Shape' }), align: 'left' },
    { key: 'type', label: t('widget.geolayer.geometry', { defaultValue: 'Geometry' }), align: 'left' },
    ...(valueField ? [{ key: 'value', label: valueLabel }] : []),
    ...(colorField ? [{ key: 'category', label: fieldLabel(colorField, t), align: 'left' as const }] : [])
  ];
  const exportRows = useMemo(
    () => model.shapes.map(s => ({ label: nameOf(s), type: [...new Set(s.geometries.map(g => g.type))].join(', '), value: s.value, category: s.category })),
    [model.shapes]
  );
  const legend: LegendEntry[] =
    valueField && values.length
      ? scale.swatches.map((c, i) => ({ label: `${valueText(scale.edges[i], format)}–${valueText(scale.edges[i + 1], format)}`, color: c }))
      : colorField
        ? categories.map((c, i) => ({ label: c, color: categoryColor(theme, c, i, opts.stableColors, pageId) }))
        : [];

  const view: LayerView = {
    summary: [valueLabel, t('widget.geolayer.shapesCount', { defaultValue: '{{n}} shapes', n: formatNumber(model.shapes.length) })],
    legend,
    notes,
    tableColumns,
    tableRows: exportRows.map(r => ({ ...r, value: valueText(r.value, format) })),
    exportRows,
    empty: model.shapes.length === 0,
    emptyText: !geoField
      ? t('widget.geolayer.noGeoField', { defaultValue: 'No GeoJSON column (geoField) configured' })
      : resolveI18n(props.emptyText, t) || undefined,
    bounds: unionBounds(model.shapes.map(s => [s.bounds[1], s.bounds[0], s.bounds[3], s.bounds[2]] as [number, number, number, number])),
    ariaLabel: t('widget.geolayer.shapesAria', { defaultValue: 'Map with {{n}} shapes; the table view lists them', n: model.shapes.length })
  };

  return (
    <LayerFrame
      theme={theme}
      title={resolveI18n(component.content, t) || t('widget.geolayer.shapesTitle', { defaultValue: 'Shapes' })}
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
      <ShapeLayer
        shapes={model.shapes}
        colorOf={colorOf}
        opacityOf={opacityOf}
        clickable={!!opts.pointClick}
        onShape={onShape}
        label={s => [nameOf(s), valueField ? `${valueLabel}: ${valueText(s.value, format)}` : '', colorField ? s.category : ''].filter(Boolean).join(' · ')}
      />
    </LayerFrame>
  );
};

const ShapeLayer: React.FC<{
  shapes: Shape[];
  colorOf: (s: Shape) => string;
  opacityOf: (s: Shape) => number;
  clickable: boolean;
  onShape: (s: Shape) => void;
  label: (s: Shape) => string;
}> = ({ shapes, colorOf, opacityOf, clickable, onShape, label }) => {
  const activators = useRef(new Map<number, () => void>());
  activators.current.clear();
  return (
    <>
      {shapes.map(s => {
        const color = colorOf(s);
        const k = opacityOf(s);
        if (clickable) activators.current.set(s.index, () => onShape(s));
        // only the validated geometry reaches Leaflet, as a fresh object without properties
        const feature = { type: 'FeatureCollection', features: s.geometries.map(g => ({ type: 'Feature', properties: {}, geometry: g })) } as FeatureCollection;
        const line = s.geometries.every(g => g.type === 'LineString' || g.type === 'MultiLineString');
        return (
          <GeoJsonLayer
            key={`${s.index}:${color}:${k}`}
            data={feature}
            style={() => ({
              color,
              weight: line ? 3 : 1.5,
              opacity: 0.9 * k,
              fillColor: color,
              fillOpacity: 0.45 * k,
              className: clickable ? FOCUSABLE : undefined
            })}
            pointToLayer={(_f, at) =>
              L.circleMarker(at, {
                radius: 6,
                color,
                weight: 1.5,
                opacity: k,
                fillColor: color,
                fillOpacity: 0.7 * k,
                className: clickable ? FOCUSABLE : undefined
              })
            }
            eventHandlers={{
              click: () => {
                if (clickable) onShape(s);
              },
              add: e => {
                let first = true;
                (e.target as L.FeatureGroup).eachLayer(l => {
                  keyboardPath(l, label(s), clickable && first ? () => activators.current.get(s.index)?.() : null);
                  first = false;
                });
              }
            }}
          >
            <Tooltip sticky>{label(s)}</Tooltip>
          </GeoJsonLayer>
        );
      })}
    </>
  );
};

export default ShapeMap;
