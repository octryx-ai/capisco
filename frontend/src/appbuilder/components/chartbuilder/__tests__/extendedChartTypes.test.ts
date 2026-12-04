/**
 * The extended chart types in the builder: in the gallery, mapped to their
 * widget with the field properties the widget reads, point click offered.
 */
import type { DatasetFields, DatasetField } from '../../../chartquery/types';
import { buildSpec } from '../spec';
import { addDatasetMetric, applyFieldUse } from '../actions';
import { BUILDER_WIDGETS, TYPES, emptyState, typeForWidget, typeInfo } from '../state';
import type { BuilderState, BuilderTypeId } from '../state';
import { widgetProps } from '../widgetProps';
import { typeLabels } from '../texts';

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
    field('closed_at', 'time'),
    field('country', 'text'),
    field('customer', 'text'),
    field('category', 'text'),
    field('amount_eur', 'number')
  ],
  metrics: [
    { name: 'cancellations', label: 'Cancellations', format: 'integer' },
    { name: 'target', label: 'Target' }
  ]
};
const f = (name: string) => FIELDS.fields.find(x => x.name === name)!;
const NEW: BuilderTypeId[] = ['calendarheatmap', 'sunburst', 'partition', 'choropleth', 'timeseriestable', 'bullet', 'gantt', 'horizon'];

const props = (s: BuilderState) => {
  const built = buildSpec(s, FIELDS);
  expect(built.problems).toEqual([]);
  return widgetProps(s, built, FIELDS);
};

describe('extended chart types in the builder', () => {
  it('are in the gallery with a label, open from their own widget and offer the point click', () => {
    const labels = typeLabels((k: string, o?: any) => o?.defaultValue ?? k);
    NEW.forEach(id => {
      expect(TYPES.some(t => t.id === id)).toBe(true);
      expect(labels[id]).toBeTruthy();
      expect(BUILDER_WIDGETS[id]).toBe(id);
      expect(typeForWidget(id)).toBe(id);
      expect(typeInfo(id).pointClick).toBe(true);
    });
  });

  it('calendar: day x + metric', () => {
    let s = emptyState('45', 'calendarheatmap', 'cal');
    s = applyFieldUse(s, f('created_at'), 'x');
    s = addDatasetMetric(s, 'cancellations');
    s = { ...s, interaction: { pointClick: 'drill' } };
    expect(props(s)).toEqual({
      type: 'calendarheatmap',
      properties: expect.objectContaining({ dateField: 'created_at', valueField: 'cancellations', pointClick: 'drill', queryName: 'cal' })
    });
  });

  it('sunburst / partition: x and up to three splits are the levels', () => {
    for (const type of ['sunburst', 'partition'] as const) {
      let s = emptyState('45', type, 'tree');
      s = applyFieldUse(s, f('country'), 'x');
      s = applyFieldUse(s, f('customer'), 'group');
      s = applyFieldUse(s, f('category'), 'group');
      s = addDatasetMetric(s, 'cancellations');
      expect(props(s).properties).toMatchObject({ levelFields: 'country,customer,category', valueField: 'cancellations' });
    }
  });

  it('choropleth, trend table, bullet, gantt, horizon map their roles', () => {
    let c = emptyState('45', 'choropleth', 'map');
    c = applyFieldUse(c, f('country'), 'x');
    c = addDatasetMetric(c, 'cancellations');
    expect(props(c).properties).toMatchObject({ countryField: 'country', valueField: 'cancellations' });

    let ts = emptyState('45', 'timeseriestable', 'watch');
    ts = applyFieldUse(ts, f('created_at'), 'x');
    ts = applyFieldUse(ts, f('customer'), 'group');
    ts = addDatasetMetric(ts, 'cancellations');
    expect(props(ts).properties).toMatchObject({ timeField: 'created_at', entityField: 'customer', valueFields: 'cancellations' });

    let b = emptyState('45', 'bullet', 'goal');
    b = applyFieldUse(b, f('customer'), 'x');
    b = addDatasetMetric(b, 'cancellations');
    b = addDatasetMetric(b, 'target');
    expect(props(b).properties).toMatchObject({ labelField: 'customer', valueField: 'cancellations', targetField: 'target', rangeFields: '' });

    let g = emptyState('45', 'gantt', 'deadlines');
    g = applyFieldUse(g, f('customer'), 'x');
    g = applyFieldUse(g, f('country'), 'group');
    g = applyFieldUse(g, f('created_at'), 'metric', 'min');
    g = applyFieldUse(g, f('closed_at'), 'metric', 'max');
    const gp = props(g).properties;
    expect(gp).toMatchObject({ labelField: 'customer', laneField: 'country' });
    expect(gp.startField).toMatch(/created_at/);
    expect(gp.endField).toMatch(/closed_at/);

    let h = emptyState('45', 'horizon', 'wall');
    h = applyFieldUse(h, f('created_at'), 'x');
    h = applyFieldUse(h, f('country'), 'group');
    h = addDatasetMetric(h, 'cancellations');
    expect(props(h).properties).toMatchObject({ timeField: 'created_at', seriesField: 'country', valueFields: 'cancellations' });
  });
});
