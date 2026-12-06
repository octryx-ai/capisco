import React from 'react';
import { useTranslation } from 'react-i18next';
import { Layers, Map as MapIcon, Navigation, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, FieldItem, SpecSection } from '../../components/props';
import { VizInteractionSection } from '../vizkit';
import { aggField, chartQueryNote, formatField } from '../vizkit/fields';
import { mapLayerOf } from './GeomapComponent';
import { paletteField } from '../vizkit/paletteField';
import { colorMapField } from '../vizkit/colorMapField';

/**
 * Geo map: the layer (points, flows, density, GeoJSON shapes) and its basemap, where the marks come from (and what
 * they carry), for points an optional route with distance rings, and the map itself.
 */
export const GeomapProperties: React.FC<ComponentPropertiesProps> = panel => {
  const { component, containerId, onUpdateComponent, datasets = [] } = panel;
  const { t } = useTranslation();
  const card = { component, containerId, onUpdateComponent };
  const layerNow = mapLayerOf(component.properties);
  const is =
    (...layers: string[]) =>
    (v: Record<string, any>) =>
      layers.includes(mapLayerOf(v));

  const layer: FieldItem[] = [
    {
      kind: 'select',
      key: 'mapLayer',
      label: t('props.geomap.mapLayer', { defaultValue: 'Layer' }),
      fallback: 'points',
      options: [
        { value: 'points', label: t('props.geomap.layerPoints', { defaultValue: 'Points (lat / lon)' }) },
        { value: 'flows', label: t('props.geomap.layerFlows', { defaultValue: 'Flows between two places' }) },
        { value: 'density', label: t('props.geomap.layerDensity', { defaultValue: 'Density of many points (hexagons)' }) },
        { value: 'shapes', label: t('props.geomap.layerShapes', { defaultValue: 'Shapes from a GeoJSON column' }) }
      ]
    },
    {
      kind: 'select',
      key: 'basemap',
      label: t('props.geomap.basemap', { defaultValue: 'Background' }),
      fallback: '',
      options: [
        { value: '', label: t('props.geomap.basemapAuto', { defaultValue: 'Automatic (points: tiles, other layers: outlines)' }) },
        { value: 'outline', label: t('props.geomap.basemapOutline', { defaultValue: 'Country outlines (bundled, no request)' }) },
        { value: 'tiles', label: t('props.geomap.basemapTiles', { defaultValue: 'Map tiles (tile URL)' }) }
      ],
      hint: t('props.geomap.basemapHint', {
        defaultValue: 'Country outlines come with the app (Natural Earth, public domain): nothing is fetched from another host. Tiles load from the tile URL.'
      })
    }
  ];

  const layerFields: FieldItem[] = [
    {
      kind: 'row',
      when: is('flows'),
      items: [
        { key: 'fromField', label: t('props.geomap.fromField', { defaultValue: 'From (country code)' }), placeholder: 'origin_country' },
        { key: 'toField', label: t('props.geomap.toField', { defaultValue: 'To (country code)' }), placeholder: 'dest_country' }
      ]
    },
    {
      kind: 'group',
      when: is('flows'),
      title: t('props.geomap.flowCoords', { defaultValue: 'Coordinates instead of country codes (all four)' }),
      items: [
        {
          kind: 'row',
          items: [
            { key: 'fromLatField', label: t('props.geomap.fromLatField', { defaultValue: 'From latitude' }), placeholder: 'from_lat' },
            { key: 'fromLonField', label: t('props.geomap.fromLonField', { defaultValue: 'From longitude' }), placeholder: 'from_lon' }
          ]
        },
        {
          kind: 'row',
          items: [
            { key: 'toLatField', label: t('props.geomap.toLatField', { defaultValue: 'To latitude' }), placeholder: 'to_lat' },
            { key: 'toLonField', label: t('props.geomap.toLonField', { defaultValue: 'To longitude' }), placeholder: 'to_lon' }
          ]
        }
      ]
    },
    {
      key: 'geoField',
      when: is('shapes'),
      label: t('props.geomap.geoField', { defaultValue: 'GeoJSON column' }),
      placeholder: 'area_geojson',
      hint: t('props.geomap.geoFieldHint', {
        defaultValue:
          'A geometry, Feature or FeatureCollection per row. Checked before drawing: at most 200,000 characters and 20,000 points per value; invalid values are counted, not drawn.'
      })
    },
    { kind: 'row', when: is('flows', 'density', 'shapes'), items: [aggField(t), formatField(t)] },
    {
      key: 'binSize',
      when: is('density'),
      label: t('props.geomap.binSize', { defaultValue: 'Hexagon size' }),
      unit: 'px',
      placeholder: '22',
      hint: t('props.geomap.binSizeHint', { defaultValue: 'Width on screen (8-80). Re-binned on every zoom, so a dense cell splits when you zoom in.' })
    },
    { key: 'colorSteps', when: is('density', 'shapes'), label: t('props.calendar.colorSteps', { defaultValue: 'Colour classes' }), placeholder: '5' },
    { ...chartQueryNote(t), when: is('flows', 'density') }
  ];

  const fields: FieldItem[] = [
    {
      kind: 'row',
      when: is('points', 'density'),
      items: [
        {
          key: 'latField',
          label: t('props.geomap.latField', { defaultValue: 'Latitude field' }),
          placeholder: t('props.geomap.latPlaceholder', { defaultValue: 'e.g. lat' })
        },
        {
          key: 'lonField',
          label: t('props.geomap.lonField', { defaultValue: 'Longitude field' }),
          placeholder: t('props.geomap.lonPlaceholder', { defaultValue: 'e.g. lon' })
        }
      ]
    },
    {
      kind: 'note',
      when: is('points', 'density'),
      text: t('props.geomap.coordsHint', { defaultValue: 'Rows without parsable coordinates are skipped and counted in the notice.' })
    },
    ...layerFields,
    {
      key: 'valueField',
      label: t('props.geomap.valueField', { defaultValue: 'Value field (optional)' }),
      placeholder: t('props.common.egAmount', { defaultValue: 'e.g. amount' }),
      hint: t('props.geomap.valueFieldHint', { defaultValue: 'Circle radius between 4 and 14px (square-root scale); the subtitle names the mapping.' })
    },
    {
      key: 'labelField',
      when: is('points', 'shapes'),
      label: t('props.geomap.labelField', { defaultValue: 'Caption field (optional)' }),
      placeholder: t('props.geomap.labelPlaceholder', { defaultValue: 'e.g. city' }),
      hint: t('props.geomap.labelHint', { defaultValue: 'Shown in the popup of the marker.' })
    },
    {
      key: 'colorField',
      when: is('points', 'flows', 'shapes'),
      label: t('props.geomap.categoryField', { defaultValue: 'Category field for the colour (optional)' }),
      placeholder: t('props.geomap.categoryPlaceholder', { defaultValue: 'e.g. region' }),
      hint: t('props.geomap.categoryHint', { defaultValue: 'At most 8 categories; the rest are folded into "Other" and named in the capping notice.' })
    },
    paletteField(t),
    colorMapField(t, 'colorField')
  ];
  const trajectory: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          key: 'orderField',
          label: t('props.geomap.orderField', { defaultValue: 'Order field for a route (optional)' }),
          placeholder: 'e.g. stop_time'
        },
        { key: 'focusField', label: t('props.geomap.focusField', { defaultValue: 'Focus field (optional)' }), placeholder: 'e.g. is_current_stop' }
      ]
    },
    {
      kind: 'row',
      items: [
        { key: 'speedField', label: t('props.geomap.speedField', { defaultValue: 'Speed field (optional)' }), placeholder: 'e.g. speed_kmh' },
        { key: 'speedLimit', label: t('props.geomap.speedLimitLabel', { defaultValue: 'Highlight speeds above (optional)' }), placeholder: 'e.g. 90' }
      ]
    },
    {
      kind: 'row',
      items: [
        {
          key: 'segmentLabelField',
          label: t('props.geomap.segmentLabelField', { defaultValue: 'Segment caption field (optional)' }),
          placeholder: 'e.g. hop_text'
        },
        { key: 'detailField', label: t('props.geomap.detailField', { defaultValue: 'Detail field for the popup (optional)' }), placeholder: 'e.g. detail' }
      ]
    },
    { key: 'accuracyField', label: t('props.geomap.accuracyField', { defaultValue: 'Accuracy field km (optional)' }), placeholder: 'e.g. gps_accuracy_km' },
    {
      kind: 'row',
      items: [
        {
          key: 'radiusOptions',
          label: t('props.geomap.radiusOptionsLabel', { defaultValue: 'Distance ring steps (optional)' }),
          unit: 'km',
          placeholder: 'e.g. 5,20,50'
        },
        { key: 'radiusDefault', label: t('props.geomap.radiusDefaultLabel', { defaultValue: 'Default radius' }), unit: 'km', placeholder: 'e.g. 20' }
      ]
    },
    {
      kind: 'note',
      text: t('props.geomap.trajectoryHint', {
        defaultValue:
          'With an order field the points are joined in that order into a route. With a speed limit set, segments above it are highlighted and dashed. Distance rings are drawn around the focus point (otherwise the last point).'
      })
    }
  ];
  const display: FieldItem[] = [
    {
      key: 'tileUrl',
      label: t('props.geomap.tileUrl', { defaultValue: 'Tile URL (optional)' }),
      placeholder: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      hint: t('props.geomap.tileUrlHint', { defaultValue: 'Empty = public OSM tiles. For an internal tile server, enter its own URL with {z}/{x}/{y}.' })
    },
    {
      kind: 'select',
      key: 'pointClick',
      when: is('points'),
      label: t('props.chart.pointClick', { defaultValue: 'Click on a point' }),
      fallback: '',
      options: [
        { value: '', label: t('props.chart.pointClickNone', { defaultValue: 'Nothing' }) },
        { value: 'drill', label: t('props.chart.pointClickDrill', { defaultValue: 'Show the rows behind it (drill)' }) },
        { value: 'select', label: t('props.chart.pointClickSelect', { defaultValue: 'Select it for the page (cross filter)' }) },
        { value: 'param', label: t('props.chart.pointClickParam', { defaultValue: 'Write the x value into a page parameter' }) }
      ]
    },
    {
      key: 'pointParam',
      when: v => is('points')(v) && v.pointClick === 'param',
      label: t('props.chart.pointParam', { defaultValue: 'Page parameter' }),
      placeholder: 'lat'
    },
    {
      key: 'height',
      label: t('props.geomap.heightLabel', { defaultValue: 'Height (optional)' }),
      unit: 'px',
      placeholder: t('props.geomap.heightPlaceholder', { defaultValue: 'empty = height of the container' })
    }
  ];

  return (
    <>
      <DataSourceSection
        id="geomap.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        rowLimit
        selectionSource
        labels={{
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          rowLimit: t('props.common.pointLimit', { defaultValue: 'Point limit' }),
          rowLimitPlaceholder: '2000',
          rowLimitHint: t('props.geomap.limitHint', {
            defaultValue: 'Above the limit the points are thinned out evenly (not cut off) and this is pointed out.'
          })
        }}
      />
      <SpecSection
        {...card}
        id="geomap.layer"
        defaultOpen
        icon={<Layers />}
        title={t('props.geomap.layerSection', { defaultValue: 'Layer and background' })}
        items={layer}
      />
      <SpecSection
        {...card}
        id="geomap.fields"
        defaultOpen
        titleSlot
        icon={<MapIcon />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={fields}
        summary={v => [[v.latField, v.lonField].filter(Boolean).join(' / '), v.valueField, v.colorField].filter(Boolean).join(' · ')}
      />
      {layerNow === 'points' && (
        <SpecSection
          {...card}
          id="geomap.trajectory"
          icon={<Navigation />}
          title={t('props.geomap.trajectory', { defaultValue: 'Route and distance rings' })}
          items={trajectory}
          summary={v =>
            [v.orderField, v.speedLimit ? `> ${v.speedLimit}` : '', v.radiusDefault ? `${v.radiusDefault} km` : ''].filter(Boolean).join(' · ') ||
            t('props.panel.none', { defaultValue: 'None' })
          }
        />
      )}
      <SpecSection
        {...card}
        id="geomap.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        summary={v =>
          [v.tileUrl ? t('props.geomap.ownTiles', { defaultValue: 'Own tiles' }) : 'OSM', v.height ? `${v.height} px` : ''].filter(Boolean).join(' · ')
        }
      />
      {layerNow !== 'points' && (
        <VizInteractionSection
          panel={panel}
          type="geomap"
          colors={layerNow !== 'density'}
          clickHint={
            layerNow === 'flows'
              ? t('props.geomap.flowClickHint', { defaultValue: 'A click on an arc sends from as x and to as group.' })
              : layerNow === 'density'
                ? t('props.geomap.densityClickHint', {
                    defaultValue: 'A click on a cell with several places zooms in; a cell with one place sends latitude as x and longitude as group.'
                  })
                : t('props.geomap.shapeClickHint', { defaultValue: 'A click on a shape sends its caption as x.' })
          }
        />
      )}
    </>
  );
};

export default GeomapProperties;
