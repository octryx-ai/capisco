import type { DatasetFields, DatasetField } from '../../../chartquery/types';
import { browserTimeZone } from '../../../../utils/timeZones';
import { buildSpec, metricIds, offsetKey, parseSpec } from '../spec';
import { addDatasetMetric, applyFieldUse, setType, usesOf } from '../actions';
import { emptyState } from '../state';
import type { BuilderState } from '../state';
import { widgetProps } from '../widgetProps';
import { applyBuilder, suggestQueryName } from '../apply';
import type { PageQueryDef } from '../../../store/slices/pageQuerySlice';

const usage = (type: DatasetField['type'], personal = false): DatasetField['usage'] => ({
  dimension: !personal && type !== 'time',
  timeAxis: !personal && type === 'time',
  filterOps: personal ? ['is null', 'is not null'] : ['=', '!=', 'in', 'not in', '>', '>=', '<', '<=', 'between', 'is null', 'is not null'],
  aggregates: personal
    ? ['count', 'count_distinct']
    : type === 'number'
      ? ['sum', 'avg', 'count', 'count_distinct', 'min', 'max', 'median', 'p90', 'p95', 'p99']
      : ['count', 'count_distinct', 'min', 'max']
});
const field = (name: string, type: DatasetField['type'], personal = false): DatasetField => ({
  name,
  label: name,
  type,
  personal,
  usage: usage(type, personal)
});
const FIELDS: DatasetFields = {
  datasetId: 45,
  name: 'tx',
  chartable: true,
  defaultTimeColumn: 'created_at',
  fields: [
    field('created_at', 'time'),
    field('tenant_alias', 'text'),
    field('zone', 'text'),
    field('amount_eur', 'number'),
    field('customer_hash', 'text', true)
  ],
  metrics: [{ name: 'cancellations', label: 'Cancellations', format: 'integer' }]
};
const f = (name: string) => FIELDS.fields.find(x => x.name === name)!;

/** Cancellations per day and tenant, top 5, compared with the previous week, last 30 days, tenant from the page filter. */
const cancellationsPerDay = (): BuilderState => {
  let s = emptyState('45', 'line', 'chartCancellations');
  s = applyFieldUse(s, f('created_at'), 'x');
  s = addDatasetMetric(s, 'cancellations');
  s = applyFieldUse(s, f('amount_eur'), 'metric');
  s = applyFieldUse(s, f('customer_hash'), 'metric', 'count_distinct');
  s = applyFieldUse(s, f('tenant_alias'), 'group');
  s = applyFieldUse(s, f('zone'), 'filter');
  s = {
    ...s,
    filters: [
      { ...s.filters[0], value: 'cancel' },
      { key: 'f2', column: 'tenant_alias', op: 'in', bind: 'tenant' }
    ]
  };
  s = { ...s, time: { range: 'last 30 days', bind: 'period' }, topN: { count: 5, rest: 'other', otherLabel: 'Others' } };
  return { ...s, analysis: { comparison: { offsets: ['1 week'], output: 'actual' } } };
};

describe('spec from the builder state', () => {
  it('builds the chart description and the page-value params', () => {
    const built = buildSpec(cancellationsPerDay(), FIELDS);
    expect(built.problems).toEqual([]);
    expect(built.spec).toEqual({
      version: 1,
      metrics: [
        { id: 'cancellations', metric: 'cancellations' },
        { id: 'amount_eur_sum', aggregate: 'sum', column: 'amount_eur' },
        { id: 'customer_hash_count_distinct', aggregate: 'count_distinct', column: 'customer_hash' }
      ],
      x: { column: 'created_at', grain: 'day' },
      groupBy: ['tenant_alias'],
      seriesLimit: { count: 5, rest: 'other', otherLabel: 'Others' },
      filters: [
        { column: 'zone', op: '=', value: 'cancel' },
        { column: 'tenant_alias', op: 'in', param: 'tenant' }
      ],
      time: { range: 'last 30 days', param: 'period' },
      timeZone: browserTimeZone(),
      analysis: { comparison: { offsets: ['1 week'], output: 'actual' } }
    });
    expect(built.params).toEqual({ tenant: '${filter.tenant}', period: '${filter.period}' });
  });

  it('metric ids follow the answer rules: lower case, unique, never a field name', () => {
    const ids = metricIds(
      [
        { key: 'a', column: 'Amount EUR', aggregate: 'sum' },
        { key: 'b', column: 'Amount EUR', aggregate: 'sum' },
        { key: 'c', metric: 'zone' },
        { key: 'd', aggregate: 'count' }
      ],
      FIELDS
    );
    expect(ids).toEqual({ a: 'amount_eur_sum', b: 'amount_eur_sum_2', c: 'zone_2', d: 'count' });
    expect(offsetKey('1 week')).toBe('1w');
    expect(offsetKey('14 days')).toBe('2w');
    expect(offsetKey('1 month')).toBe('1m');
  });

  it('typed filter values: numbers stay numbers, in-lists and between take lists', () => {
    const s = {
      ...emptyState('45', 'bar', 'q'),
      metrics: [{ key: 'm', aggregate: 'count' as const }],
      x: { column: 'zone' },
      filters: [
        { key: '1', column: 'amount_eur', op: '>=' as const, value: '100' },
        { key: '2', column: 'zone', op: 'in' as const, values: ['a', ' b ', ''] },
        { key: '3', column: 'amount_eur', op: 'between' as const, value: '1', value2: '9' },
        { key: '4', column: 'zone', op: '=' as const }
      ]
    };
    const built = buildSpec(s, FIELDS);
    expect(built.spec.filters).toEqual([
      { column: 'amount_eur', op: '>=', value: 100 },
      { column: 'zone', op: 'in', values: ['a', 'b'] },
      { column: 'amount_eur', op: 'between', values: [1, 9] }
    ]);
    expect(built.problems).toEqual([{ code: 'filterValue', subject: 'zone' }]);
  });
});

describe('switching the chart type keeps the fields', () => {
  it('a KPI tile leaves out x and split, the way back finds them again', () => {
    const line = cancellationsPerDay();
    const tile = setType(line, 'bignumber');
    expect(tile.x).toEqual(line.x);
    expect(tile.groupBy).toEqual(line.groupBy);
    const tileSpec = buildSpec(tile, FIELDS);
    expect(tileSpec.spec.x).toBeUndefined();
    expect(tileSpec.spec.groupBy).toBeUndefined();
    expect(tileSpec.spec.metrics).toHaveLength(1);
    expect(tileSpec.problems.map(p => p.code)).toEqual(['tooManyMetrics']);
    expect(buildSpec(setType(tile, 'line'), FIELDS).spec).toEqual(buildSpec(line, FIELDS).spec);
  });

  it('sets the widget field properties consistently for each type', () => {
    const line = cancellationsPerDay();
    const chart = widgetProps(line, buildSpec(line, FIELDS), FIELDS);
    expect(chart.type).toBe('chart');
    expect(chart.properties).toMatchObject({
      queryName: 'chartCancellations',
      chartType: 'line',
      xField: 'created_at',
      xValueType: 'timestamp',
      seriesField: 'tenant_alias',
      valueField: 'cancellations',
      yFields: ''
    });

    const noSplit = { ...line, groupBy: [], topN: null };
    expect(widgetProps(noSplit, buildSpec(noSplit, FIELDS), FIELDS).properties.yFields).toBe(
      'cancellations,cancellations__prev_1w,amount_eur_sum,amount_eur_sum__prev_1w,customer_hash_count_distinct,customer_hash_count_distinct__prev_1w'
    );

    const tile = setType(line, 'bignumber');
    expect(widgetProps(tile, buildSpec(tile, FIELDS), FIELDS)).toEqual(
      expect.objectContaining({
        type: 'bignumber',
        properties: expect.objectContaining({
          valueField: 'cancellations',
          agg: 'first',
          compareField: 'cancellations__prev_1w',
          label: 'Cancellations',
          format: 'integer'
        })
      })
    );

    const heat = setType(line, 'heatmap');
    expect(widgetProps(heat, buildSpec(heat, FIELDS), FIELDS).properties).toMatchObject({
      xField: 'created_at',
      yField: 'tenant_alias',
      valueField: 'cancellations'
    });
    const funnel = setType(line, 'funnel');
    expect(JSON.parse(widgetProps(funnel, buildSpec(funnel, FIELDS), FIELDS).properties.stages).map((s: any) => s.field)).toEqual([
      'cancellations',
      'amount_eur_sum',
      'customer_hash_count_distinct'
    ]);
  });
});

describe('renderer properties', () => {
  it('band, thresholds, formats, dashed comparisons and the x format follow the builder; panel settings of other series stay', () => {
    const base = cancellationsPerDay();
    const s: BuilderState = {
      ...base,
      groupBy: [],
      topN: null,
      analysis: { comparison: { offsets: ['1 week'], output: 'actual' }, band: { weeks: 4, stat: 'minmax' } },
      metrics: base.metrics.slice(0, 1),
      thresholds: [
        { key: 't', value: '180', label: 'Alarm' },
        { key: 'u', value: '' }
      ]
    };
    const existing = {
      referenceLines: JSON.stringify([
        { axis: 'x', value: '2026-10-20T00:00:00', label: 'Release', tone: 'neutral' },
        { axis: 'y', value: 99 }
      ]),
      seriesStyles: JSON.stringify({ other: { mark: 'step' }, cancellations__prev_1w: { mark: 'area' } }),
      bands: 'auto'
    };
    const p = widgetProps(s, buildSpec(s, FIELDS), FIELDS, existing).properties;
    expect(p.bands).toBe('auto');
    expect(JSON.parse(p.referenceLines)).toEqual([
      { axis: 'y', value: 180, label: 'Alarm', tone: 'critical' },
      { axis: 'x', value: '2026-10-20T00:00:00', label: 'Release', tone: 'neutral' }
    ]);
    expect(JSON.parse(p.seriesFormats)).toEqual({ cancellations: 'integer', cancellations__prev_1w: 'integer' });
    expect(p.yFormat).toBe('integer');
    expect(JSON.parse(p.seriesStyles)).toEqual({ other: { mark: 'step' }, cancellations__prev_1w: { dash: true } });
    expect(p.xFormat).toBe('date');

    // taken back in the builder: the builder's own settings leave the widget, hand-made bands stay
    const off = { ...s, analysis: {}, thresholds: [] };
    const q = widgetProps(off, buildSpec(off, FIELDS), FIELDS, existing).properties;
    expect(q.bands).toBe('');
    expect(JSON.parse(q.referenceLines)).toEqual([{ axis: 'x', value: '2026-10-20T00:00:00', label: 'Release', tone: 'neutral' }]);
    expect(widgetProps(off, buildSpec(off, FIELDS), FIELDS, { bands: '[{"low":"a","high":"b"}]' }).properties.bands).toBe('[{"low":"a","high":"b"}]');

    // a change in % gets the right axis as a dashed line with its own format
    const pct = { ...s, analysis: { comparison: { offsets: ['1 week'], output: 'percent' as const } } };
    const r = widgetProps(pct, buildSpec(pct, FIELDS), FIELDS).properties;
    expect(r.yFields).toBe('cancellations');
    expect(r.y2Fields).toBe('cancellations__pct_1w');
    expect(r.y2Format).toBe('percent');
    expect(JSON.parse(r.seriesStyles)).toEqual({ cancellations__pct_1w: { dash: true, mark: 'line' } });
  });
});

describe('personal fields are only counted', () => {
  it('the field list offers counting and the empty-test only', () => {
    expect(usesOf(f('customer_hash'))).toEqual(['metric', 'filter']);
    expect(usesOf(f('tenant_alias'))).toEqual(['x', 'metric', 'group', 'filter']);
    const s = emptyState('45', 'bar', 'q');
    expect(applyFieldUse(s, f('customer_hash'), 'x')).toBe(s);
    expect(applyFieldUse(s, f('customer_hash'), 'group')).toBe(s);
    // asked for a sum, it gets a count - the only kinds a personal field allows
    expect(applyFieldUse(s, f('customer_hash'), 'metric', 'sum').metrics[0].aggregate).toBe('count_distinct');
    expect(applyFieldUse(s, f('customer_hash'), 'filter').filters[0].op).toBe('is not null');
  });

  it('a state that still uses one as axis, split, sum or value filter is refused before the server sees it', () => {
    const s = {
      ...emptyState('45', 'bar', 'q'),
      x: { column: 'customer_hash' },
      groupBy: ['customer_hash'],
      metrics: [{ key: 'm', column: 'customer_hash', aggregate: 'sum' as const }],
      filters: [{ key: 'f', column: 'customer_hash', op: '=' as const, value: '1234' }]
    };
    const built = buildSpec(s, FIELDS);
    expect(built.problems.map(p => p.code).sort()).toEqual(['personalAggregate', 'personalFilter', 'personalX']);
    expect(built.spec.filters).toBeUndefined();
    // the split equal to x is dropped as a split; on its own it is refused as well
    expect(buildSpec({ ...s, x: { column: 'created_at' } }, FIELDS).problems.map(p => p.code)).toContain('personalGroup');
  });
});

describe('reopen and apply', () => {
  it('parses an existing chart query back into the same description', () => {
    const state = cancellationsPerDay();
    const built = buildSpec(state, FIELDS);
    const def: PageQueryDef = { name: 'chartCancellations', kind: 'chart', datasetId: '45', sql: '', chart: built.spec, params: built.params };
    const again = buildSpec(parseSpec(def, 'line'), FIELDS);
    expect(again.spec).toEqual(built.spec);
    expect(again.params).toEqual(built.params);
  });

  it('writes a named chart query and the widget props; never overwrites an SQL query', () => {
    const state = cancellationsPerDay();
    const built = buildSpec(state, FIELDS);
    const component: any = { id: 'w1', type: 'chart', content: 'Cancellations per day', properties: { queryName: 'old', chartType: 'bar', colors: '#123' } };
    const sqlQuery: PageQueryDef = { name: 'old', datasetId: '45', sql: 'SELECT 1' };
    const applied = applyBuilder(state, built, component, { old: sqlQuery });
    expect(applied.queries.find(q => q.name === 'old')).toEqual(sqlQuery);
    expect(applied.queries.find(q => q.name === 'chartCancellations')).toMatchObject({
      kind: 'chart',
      datasetId: '45',
      sql: '',
      chart: built.spec,
      params: built.params
    });
    expect(applied.update.properties).toMatchObject({ queryName: 'chartCancellations', chartType: 'line', colors: '#123' });
    expect(() => applyBuilder({ ...state, queryName: 'old' }, built, component, { old: sqlQuery })).toThrow(/not a chart query/);
    expect(suggestQueryName(component, ['chartCancellationsPerDay'])).toBe('chartCancellationsPerDay2');
  });
});
