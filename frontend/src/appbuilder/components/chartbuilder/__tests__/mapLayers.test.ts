/**
 * Map layers in the builder: the map layers in the gallery (flows, density on the
 * geomap widget, regions on the choropleth), the layer written on apply and read
 * back on reopen - and the time check for calendar, trend table and horizon.
 */
import type { DatasetFields, DatasetField } from '../../../chartquery/types';
import { buildSpec } from '../spec';
import { addDatasetMetric, applyFieldUse } from '../actions';
import { TYPES, emptyState, typeForWidget, typeInfo } from '../state';
import type { BuilderState, BuilderTypeId } from '../state';
import { widgetProps } from '../widgetProps';
import { problemText, typeLabels } from '../texts';

const usage = (type: DatasetField['type']): DatasetField['usage'] => ({
  dimension: type !== 'time',
  timeAxis: type === 'time',
  filterOps: ['='],
  aggregates: type === 'number' ? ['sum', 'avg', 'count', 'min', 'max'] : ['count', 'count_distinct', 'min', 'max']
});
const field = (name: string, type: DatasetField['type']): DatasetField => ({ name, label: name, type, personal: false, usage: usage(type) });
const FIELDS: DatasetFields = {
  datasetId: 45,
  name: 'tx',
  chartable: true,
  defaultTimeColumn: 'created_at',
  fields: [
    field('created_at', 'time'),
    field('origin_country', 'text'),
    field('customer_country', 'text'),
    field('state', 'text'),
    field('lat', 'number'),
    field('lon', 'number'),
    field('customer', 'text')
  ],
  metrics: [{ name: 'cancellations', label: 'Cancellations', format: 'integer' }]
};
const f = (name: string) => FIELDS.fields.find(x => x.name === name)!;
const MAPS: BuilderTypeId[] = ['flowmap', 'densitymap', 'regionmap'];

const build = (type: BuilderTypeId, x: string, group?: string) => {
  let s = emptyState('45', type, 'q');
  s = applyFieldUse(s, f(x), 'x');
  if (group) s = applyFieldUse(s, f(group), 'group');
  s = addDatasetMetric(s, 'cancellations');
  return { ...s, interaction: { pointClick: 'drill' as const } };
};
const props = (s: BuilderState, existing: Record<string, unknown> = {}) => {
  const built = buildSpec(s, FIELDS);
  expect(built.problems).toEqual([]);
  return widgetProps(s, built, FIELDS, existing);
};

describe('map layers in the builder', () => {
  it('are in the gallery with a label and the point click', () => {
    const labels = typeLabels((k: string, o?: any) => o?.defaultValue ?? k);
    MAPS.forEach(id => {
      expect(TYPES.some(t => t.id === id)).toBe(true);
      expect(labels[id]).toBeTruthy();
      expect(typeInfo(id).pointClick).toBe(true);
    });
    expect(typeInfo('flowmap').widget).toBe('geomap');
    expect(typeInfo('densitymap').widget).toBe('geomap');
    expect(typeInfo('regionmap').widget).toBe('choropleth');
  });

  it('reopen on the widget finds the type by its layer', () => {
    expect(typeForWidget('geomap', {})).toBe('geomap');
    expect(typeForWidget('geomap', { mapLayer: 'flows' })).toBe('flowmap');
    expect(typeForWidget('geomap', { mapLayer: 'density' })).toBe('densitymap');
    expect(typeForWidget('geomap', { mapLayer: 'shapes' })).toBe('geomap');
    expect(typeForWidget('choropleth', { mapLevel: 'regions' })).toBe('regionmap');
    expect(typeForWidget('choropleth', { mapLevel: 'countries' })).toBe('choropleth');
  });

  it('flows: x = from, split = to; density: x = latitude, split = longitude; regions: x = region code', () => {
    expect(props(build('flowmap', 'origin_country', 'customer_country'))).toEqual({
      type: 'geomap',
      properties: expect.objectContaining({
        mapLayer: 'flows',
        fromField: 'origin_country',
        toField: 'customer_country',
        valueField: 'cancellations',
        agg: 'sum',
        fromLatField: '',
        pointClick: 'drill'
      })
    });
    expect(props(build('densitymap', 'lat', 'lon')).properties).toMatchObject({
      mapLayer: 'density',
      latField: 'lat',
      lonField: 'lon',
      valueField: 'cancellations'
    });
    expect(props(build('regionmap', 'state'))).toEqual({
      type: 'choropleth',
      properties: expect.objectContaining({
        mapLevel: 'regions',
        regionField: 'state',
        valueField: 'cancellations',
        pointClick: 'drill'
      })
    });
  });

  it('switching back to the plain types writes their layer, so a flow widget does not stay a flow map', () => {
    expect(props(build('geomap', 'lat', 'lon'), { mapLayer: 'flows' }).properties).toMatchObject({ mapLayer: 'points', latField: 'lat' });
    expect(props(build('choropleth', 'origin_country'), { mapLevel: 'regions' }).properties).toMatchObject({
      mapLevel: 'countries',
      countryField: 'origin_country'
    });
  });
});

describe('time x check', () => {
  it('calendar, trend table and horizon refuse an x that is not a time field, with the field named', () => {
    for (const type of ['calendarheatmap', 'timeseriestable', 'horizon'] as BuilderTypeId[]) {
      const bad = buildSpec(build(type, 'customer'), FIELDS);
      expect(bad.problems).toContainEqual({ code: 'xNotTime', subject: 'customer' });
      const ok = buildSpec(build(type, 'created_at'), FIELDS);
      expect(ok.problems.map(p => p.code)).not.toContain('xNotTime');
    }
    expect(problemText((k: string, o?: any) => (o?.defaultValue ?? k).replace('{{field}}', o?.field), 'xNotTime', 'customer')).toBe(
      'customer is not a time field - this chart type needs a date or time on the x axis.'
    );
  });

  it('other types keep accepting a category x', () => {
    for (const type of ['bar', 'line', 'flowmap', 'choropleth'] as BuilderTypeId[]) {
      expect(buildSpec(build(type, 'customer', type === 'flowmap' ? 'origin_country' : undefined), FIELDS).problems.map(p => p.code)).not.toContain('xNotTime');
    }
  });

  it('without field metadata the grain decides (a time grain counts as a time x)', () => {
    const s = { ...emptyState('45', 'calendarheatmap', 'q'), x: { column: 'day' }, metrics: [{ key: 'm1', aggregate: 'count' as const }] };
    expect(buildSpec(s, null).problems.map(p => p.code)).toContain('xNotTime');
    expect(buildSpec({ ...s, x: { column: 'day', grain: 'day' as const } }, null).problems.map(p => p.code)).not.toContain('xNotTime');
  });
});
