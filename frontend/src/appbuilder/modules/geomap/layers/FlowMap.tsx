import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleMarker, Polygon, Polyline, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import type { ComponentRenderProps } from '../../registry';
import { useVizTheme } from '../../../viz';
import type { LegendEntry, TableColumn } from '../../../viz';
import type { VizTheme } from '../../../viz/theme';
import { resolveI18n } from '../../../utils/textResolve';
import { fieldLabel } from '../../../utils/fieldLabels';
import { aggOf, emitPoint, fieldOr, formatOf, labelOf, useCrossHighlight, useWidgetRows, valueText, vizOptions } from '../../vizkit';
import { pinnedColor, valueColor } from '../../vizkit/colors';
import { textMap } from '../../vizkit/options';
import { countryName } from '../../countrycontext/countryModel';
import type { CountryShape } from '../../countrycontext/countryModel';
import { DEFAULT_TILE_URL, LayerFrame, unionBounds } from './LayerFrame';
import type { LayerView } from './LayerFrame';
import { FOCUSABLE, keyboardPath, loadCountryShapes } from './mapKit';
import { placeIndex } from './outline';
import { arcPoints, buildFlows, coordMode, flowPoint, flowWidth } from './flowModel';
import type { Flow, FlowEnd, FlowFields } from './flowModel';

/**
 * Flow map: arcs between two places, width by value - where the goods or the
 * shipments go (origin country -> destination country). Ends from country codes or
 * coordinate pairs; a click on an arc sends the point event.
 */
const SAMPLE = [
  ['CN', 'US', 140, 'express'],
  ['MX', 'US', 85, 'express'],
  ['GB', 'US', 60, 'standard'],
  ['JP', 'US', 120, 'express'],
  ['FR', 'US', 70, 'standard'],
  ['BR', 'PT', 45, 'express'],
  ['CN', 'GB', 55, 'express'],
  ['US', 'CA', 30, 'standard'],
  ['IN', 'GB', 40, 'express'],
  ['US', 'US', 210, 'standard']
].map(([origin_country, dest_country, shipments, channel]) => ({ origin_country, dest_country, shipments, channel }));

const MAX_CATEGORIES = 8;

export const FlowMap: React.FC<ComponentRenderProps> = ({ component, editMode, pageId }) => {
  const { t, i18n } = useTranslation();
  const theme = useVizTheme(component.properties?.palette);
  const props = component.properties || {};
  const colorMap = useMemo(() => textMap(props.colorMap), [props.colorMap]);
  const opts = vizOptions(props);
  const data = useWidgetRows(component, editMode, SAMPLE);
  const lang = i18n?.resolvedLanguage || i18n?.language || 'en';
  const fields: FlowFields = {
    fromField: fieldOr(props.fromField, data.columns, 'x', 0, data.sample ? 'origin_country' : ''),
    toField: fieldOr(props.toField, data.columns, 'group', 0, data.sample ? 'dest_country' : ''),
    fromLatField: String(props.fromLatField || '').trim(),
    fromLonField: String(props.fromLonField || '').trim(),
    toLatField: String(props.toLatField || '').trim(),
    toLonField: String(props.toLonField || '').trim(),
    valueField: fieldOr(props.valueField, data.columns, 'metric', 0, data.sample ? 'shipments' : ''),
    colorField: String(props.colorField || '').trim() || (data.sample ? 'channel' : ''),
    agg: aggOf(props.agg, 'sum')
  };
  const coords = coordMode(fields);
  const format = formatOf(data.columns, fields.valueField || '', props.valueFormat);
  const basemap = props.basemap === 'tiles' ? 'tiles' : 'outline';

  const [shapes, setShapes] = useState<CountryShape[] | null>(null);
  const [shapeError, setShapeError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    loadCountryShapes()
      .then(s => {
        if (live) setShapes(s);
      })
      .catch(() => {
        if (live) setShapeError(t('workbench.mapLoadFailed', { defaultValue: 'The country reference could not be loaded.' }));
      });
    return () => {
      live = false;
    };
  }, [t]);
  const places = useMemo(() => placeIndex(shapes || []), [shapes]);
  const model = useMemo(
    () => buildFlows(coords || shapes ? data.rows : [], fields, places),
    [
      data.rows,
      places,
      shapes,
      coords,
      fields.fromField,
      fields.toField,
      fields.fromLatField,
      fields.fromLonField,
      fields.toLatField,
      fields.toLonField,
      fields.valueField,
      fields.colorField,
      fields.agg
    ]
  );

  const valueLabel =
    labelOf(data.columns, fields.valueField || '') || fieldLabel(fields.valueField || '', t) || t('widget.hierarchy.rows', { defaultValue: 'Rows' });
  const categories = useMemo(() => {
    const totals = new Map<string, number>();
    model.flows.forEach(f => totals.set(f.category, (totals.get(f.category) || 0) + Math.abs(f.value ?? 0)));
    return [...totals.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_CATEGORIES)
      .map(([c]) => c)
      .sort((a, b) => a.localeCompare(b));
  }, [model.flows]);
  const colorOf = (f: Flow): string => {
    if (!fields.colorField) return theme.categorical[0];
    const i = categories.indexOf(f.category);
    return i < 0 ? pinnedColor(theme, colorMap, f.category) ?? theme.deemphasis : valueColor(theme, colorMap, f.category, i, opts.stableColors, pageId);
  };
  const endName = (e: FlowEnd): string => (e.place ? `${countryName(e.place.shape, lang)} (${e.place.iso2})` : e.key.replace(',', ', '));

  // cross-filter set by this map: the chosen flows full, the rest muted ('' = nothing chosen)
  const highlight = useCrossHighlight(component.id, props);
  const chosenOf = (f: Flow): '' | 'chosen' | 'muted' => {
    if (!highlight.active) return '';
    const point = flowPoint(f, fields);
    return highlight.isChosen(point.x, point.groups) ? 'chosen' : 'muted';
  };

  const onFlow = (f: Flow) => {
    const point = flowPoint(f, fields);
    emitPoint(opts, {
      componentId: component.id,
      pageId,
      queryName: props.queryName,
      chartType: 'flowmap',
      x: point.x,
      groups: point.groups,
      value: f.value,
      series: fields.valueField ? { key: fields.valueField, label: valueLabel } : null,
      row: { [coords ? fields.fromLatField! : fields.fromField]: f.from.raw, ...point.groups, [fields.valueField || 'value']: f.value }
    });
  };

  const notes: string[] = [];
  if (model.dropped > 0)
    notes.push(
      t('widget.geolayer.flowsCapped', {
        defaultValue: 'The {{shown}} strongest flows are drawn, {{n}} weaker ones are left out (table and export have the drawn ones).',
        shown: model.flows.length,
        n: model.dropped
      })
    );
  if (model.domestic.length > 0) {
    const total = model.domestic.reduce((s, f) => s + (f.value ?? 0), 0);
    notes.push(
      t('widget.geolayer.flowsDomestic', {
        defaultValue: '{{n}} flows stay within one place ({{value}}); they are listed in the table, not drawn as arcs.',
        n: model.domestic.length,
        value: valueText(total, format)
      })
    );
  }
  if (model.unknown.size > 0) {
    const codes = [...model.unknown.keys()];
    notes.push(
      t('widget.choropleth.unknown', {
        defaultValue: '{{n}} codes have no country outline and are not drawn: {{codes}}.',
        n: codes.length,
        codes: codes.slice(0, 8).join(', ') + (codes.length > 8 ? ' …' : '')
      })
    );
  }
  if (model.skipped > 0) notes.push(t('widget.geolayer.flowsSkipped', { defaultValue: '{{n}} rows without both ends were skipped.', n: model.skipped }));
  if (data.truncated) notes.push(t('widget.geolayer.truncated', { defaultValue: 'The query was cut at its row limit - the map may miss data.' }));

  const tableColumns: TableColumn[] = [
    {
      key: 'from',
      label: fieldLabel(coords ? fields.fromLatField! : fields.fromField, t) || t('widget.geolayer.from', { defaultValue: 'From' }),
      align: 'left'
    },
    { key: 'to', label: fieldLabel(coords ? fields.toLatField! : fields.toField, t) || t('widget.geolayer.to', { defaultValue: 'To' }), align: 'left' },
    ...(fields.colorField ? [{ key: 'category', label: fieldLabel(fields.colorField, t), align: 'left' as const }] : []),
    { key: 'value', label: valueLabel }
  ];
  const exportRows = useMemo(
    () => [...model.flows, ...model.domestic].map(f => ({ from: endName(f.from), to: endName(f.to), category: f.category, value: f.value })),
    [model, lang]
  );
  const legend: LegendEntry[] = fields.colorField ? categories.map((c, i) => ({ label: c, color: valueColor(theme, colorMap, c, i, opts.stableColors, pageId) })) : [];

  const view: LayerView = {
    summary: [
      valueLabel,
      t('widget.geolayer.flowsCount', { defaultValue: '{{n}} flows', n: model.flows.length + model.domestic.length }),
      t('widget.geolayer.widthNote', { defaultValue: 'line width ≙ value' })
    ],
    legend,
    notes,
    tableColumns,
    tableRows: exportRows.map(r => ({ ...r, value: valueText(r.value, format) })),
    exportRows,
    empty: model.flows.length + model.domestic.length === 0 && (!!shapes || coords),
    emptyText:
      !fields.fromField && !coords
        ? t('widget.geolayer.noFlowFields', { defaultValue: 'No from / to columns (fromField, toField) configured' })
        : resolveI18n(props.emptyText, t) || undefined,
    bounds: unionBounds(model.flows.flatMap(f => [f.from, f.to]).map(e => [e.lat, e.lon, e.lat, e.lon] as [number, number, number, number])),
    ariaLabel: t('widget.geolayer.flowsAria', {
      defaultValue: 'Flow map of {{label}} with {{n}} arcs; the table view lists them',
      label: valueLabel,
      n: model.flows.length
    })
  };

  return (
    <LayerFrame
      theme={theme}
      title={resolveI18n(component.content, t) || t('widget.geolayer.flowsTitle', { defaultValue: 'Flows' })}
      view={view}
      loading={data.loading}
      error={data.error || (coords ? null : shapeError)}
      exportMenu={opts.exportMenu}
      showSummary={opts.showSummary}
      editMode={editMode}
      basemap={basemap}
      tileUrl={props.tileUrl || DEFAULT_TILE_URL}
      shapes={shapes}
      height={parseInt(props.height || '', 10)}
    >
      <FlowLayer
        flows={model.flows}
        max={model.max}
        theme={theme}
        colorOf={colorOf}
        chosenOf={chosenOf}
        clickable={!!opts.pointClick}
        onFlow={onFlow}
        label={f => `${endName(f.from)} → ${endName(f.to)}: ${valueText(f.value, format)}${f.category ? ` (${f.category})` : ''}`}
      />
    </LayerFrame>
  );
};

interface LayerProps {
  flows: Flow[];
  max: number;
  theme: VizTheme;
  colorOf: (f: Flow) => string;
  chosenOf: (f: Flow) => '' | 'chosen' | 'muted';
  clickable: boolean;
  onFlow: (f: Flow) => void;
  label: (f: Flow) => string;
}

/** Arcs, arrow heads (re-drawn per zoom, so they keep their screen size) and the end dots. */
const FlowLayer: React.FC<LayerProps> = ({ flows, max, theme, colorOf, chosenOf, clickable, onFlow, label }) => {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  const [hover, setHover] = useState<string | null>(null);
  const activators = useRef(new Map<string, () => void>());
  const arcs = useMemo(() => flows.map(f => ({ flow: f, points: arcPoints(f.from, f.to), width: flowWidth(f.value, max) })), [flows, max]);
  const heads = useMemo(
    () =>
      arcs.map(({ points, width }) => {
        const a = map.project(points[18], zoom);
        const b = map.project(points[20], zoom);
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const ux = (b.x - a.x) / len;
        const uy = (b.y - a.y) / len;
        const s = 5 + width * 0.9;
        const corner = (x: number, y: number) => {
          const ll = map.unproject([x, y], zoom);
          return [ll.lat, ll.lng] as [number, number];
        };
        return [
          corner(b.x + ux * s * 0.6, b.y + uy * s * 0.6),
          corner(b.x - ux * s * 0.6 - uy * s * 0.55, b.y - uy * s * 0.6 + ux * s * 0.55),
          corner(b.x - ux * s * 0.6 + uy * s * 0.55, b.y - uy * s * 0.6 - ux * s * 0.55)
        ];
      }),
    [arcs, map, zoom]
  );
  const ends = useMemo(() => {
    const seen = new Map<string, [number, number]>();
    flows.forEach(f => {
      seen.set(f.from.key, [f.from.lat, f.from.lon]);
      seen.set(f.to.key, [f.to.lat, f.to.lon]);
    });
    return [...seen.entries()];
  }, [flows]);
  activators.current.clear();
  return (
    <>
      {arcs.map(({ flow, points, width }, i) => {
        const color = colorOf(flow);
        const chosen = chosenOf(flow);
        const dim = (hover !== null && hover !== flow.id) || chosen === 'muted';
        if (clickable) activators.current.set(flow.id, () => onFlow(flow));
        return (
          <React.Fragment key={flow.id}>
            <Polyline
              positions={points}
              pathOptions={{
                color,
                weight: width,
                opacity: chosen === 'muted' ? 0.12 : dim ? 0.25 : hover === flow.id || chosen === 'chosen' ? 0.95 : 0.6,
                lineCap: 'round',
                className: clickable ? FOCUSABLE : undefined
              }}
              eventHandlers={{
                click: () => {
                  if (clickable) onFlow(flow);
                },
                mouseover: () => setHover(flow.id),
                mouseout: () => setHover(h => (h === flow.id ? null : h)),
                add: e => keyboardPath(e.target, label(flow), clickable ? () => activators.current.get(flow.id)?.() : null)
              }}
            >
              <Tooltip sticky>{label(flow)}</Tooltip>
            </Polyline>
            <Polygon positions={heads[i]} interactive={false} pathOptions={{ color, weight: 0, fillColor: color, fillOpacity: dim ? 0.3 : 0.9 }} />
          </React.Fragment>
        );
      })}
      {ends.map(([key, at]) => (
        <CircleMarker
          key={key}
          center={at}
          radius={2.5}
          interactive={false}
          pathOptions={{ color: theme.surface, weight: 1, fillColor: theme.ink.secondary, fillOpacity: 1 }}
        />
      ))}
    </>
  );
};

export default FlowMap;
