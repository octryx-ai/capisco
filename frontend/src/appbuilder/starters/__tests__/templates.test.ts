import type { DatasetFields } from '../../chartquery/types';
import { buildSpec, parseSpec } from '../../components/chartbuilder/spec';
import { typeForWidget } from '../../components/chartbuilder/state';
import { getComponentModule } from '../../modules/registry';
import '../../modules';
import { publishedValues } from '../../pagefilters/model';
import { TEMPLATES, slotsOf, templateById } from '../templates/registry';
import { defaultAnswers, grainForRange, compareForRange, measureOptions } from '../templates/answers';
import { buildTemplate, plannedHeader } from '../templates/build';
import { sectionOf } from '../insert';
import { previewValues } from '../templates/usePreviews';
import { freeGridOf, itemsOf } from '../../freegrid/model';

/** Every template yields valid layout JSON and a valid chart description - the same a hand-built tile has. */

const t = (key: string, o?: Record<string, unknown>) =>
  String(o?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_: string, k: string) => String(o?.[k] ?? ''));

const field = (name: string, type: 'time' | 'text' | 'number', extra: Partial<DatasetFields['fields'][number]> = {}) =>
  ({
    name,
    label: name.replace(/_/g, ' '),
    type,
    personal: false,
    usage: {
      dimension: type !== 'number',
      timeAxis: type === 'time',
      filterOps: type === 'time' ? ['between', '>=', '<'] : ['=', '!=', 'in', 'not in', 'is null', 'is not null'],
      aggregates: type === 'number' ? ['sum', 'avg', 'count', 'count_distinct', 'min', 'max', 'median', 'p95'] : ['count', 'count_distinct']
    },
    ...extra
  }) as DatasetFields['fields'][number];

const FIELDS: DatasetFields = {
  datasetId: 45,
  name: 'Orders',
  chartable: true,
  dialect: 'clickhouse',
  defaultTimeColumn: 'created_at',
  fields: [
    field('created_at', 'time'),
    field('tenant_alias', 'text'),
    field('channel', 'text'),
    field('amount_eur', 'number'),
    field('customer_email', 'text', {
      personal: true,
      usage: { dimension: false, timeAxis: false, filterOps: ['is null', 'is not null'], aggregates: ['count', 'count_distinct'] }
    })
  ],
  metrics: [
    { name: 'cancellations', label: 'Cancellations', format: 'integer' },
    { name: 'cancellation_rate', label: 'Cancellation rate', format: 'percent' }
  ]
};

/** The keys a tile in a columns section may carry today - a template writes nothing new (layout stays compatible). */
const TILE_KEYS = new Set([
  'id',
  'type',
  'content',
  'properties',
  'column',
  'columnSpan',
  'columnRow',
  'columnRowSpan',
  'flowHeight',
  'gridX',
  'gridY',
  'gridWidth',
  'gridHeight'
]);
/** Keys of a chart description - the server rejects any other. */
const SPEC_KEYS = new Set([
  'version',
  'metrics',
  'x',
  'groupBy',
  'seriesLimit',
  'filters',
  'time',
  'timeZone',
  'sort',
  'rowLimit',
  'analysis',
  'drill',
  'crossFilter'
]);

const answersFor = () => ({ ...defaultAnswers(FIELDS), datasetId: '45', grain: grainForRange('7d'), compare: compareForRange('7d') });

describe.each(TEMPLATES.map(x => [x.id, x] as const))('template %s', (_id, template) => {
  for (const withHeader of [true, false]) {
    test(`valid tiles and chart queries ${withHeader ? 'following a planned header' : 'without header'}`, () => {
      const taken: string[] = ['existing'];
      const plan = withHeader ? plannedHeader({ rangeToken: '7d', filterFields: ['tenant_alias'] }, FIELDS, '45', taken) : null;
      const answers = answersFor();
      const tiles = buildTemplate(template, answers, { fields: FIELDS, header: plan?.header || null, taken, t });
      expect(tiles.length).toBe(template.tiles.some(r => r.perMeasure) ? answers.measures.length : template.tiles.length);
      const names = new Set<string>();
      for (const tile of tiles) {
        // a valid description: nothing the server would refuse, only known keys, version 1
        expect(tile.built.problems).toEqual([]);
        const chart = tile.query.chart!;
        expect(chart.version).toBe(1);
        expect(Object.keys(chart).every(k => SPEC_KEYS.has(k))).toBe(true);
        expect(chart.metrics.length).toBe(1);
        expect(tile.query).toMatchObject({ kind: 'chart', datasetId: '45', sql: '' });
        expect(names.has(tile.query.name) || taken.filter(n => n === tile.query.name).length !== 1).toBe(false);
        names.add(tile.query.name);
        // the time range: the header's when there is one (its default as fallback), else the last 7 days
        if (withHeader) {
          expect(chart.time).toMatchObject({ range: 'last 7 days', param: 'range' });
          expect(tile.query.params).toMatchObject({ range: '${filter.range}' });
          expect(chart.filters).toEqual([{ column: 'tenant_alias', op: '=', param: 'tenant_alias' }]);
        } else {
          expect(chart.time).toMatchObject({ range: 'last 7 days' });
          expect(tile.query.params).toBeUndefined();
        }
        // the tile: a known widget reading the query, only today's layout keys
        const c = tile.component;
        expect(getComponentModule(c.type)).toBeTruthy();
        expect(c.properties?.queryName).toBe(tile.query.name);
        expect(Object.keys(c).every(k => TILE_KEYS.has(k))).toBe(true);
        expect(JSON.parse(JSON.stringify(c))).toEqual(c);
        // opened in the tile editor later, the description reads back to the same one
        const reread = parseSpec(tile.query, typeForWidget(c.type, c.properties));
        expect({ ...buildSpec({ ...reread, type: tile.state.type }, FIELDS).spec, crossFilter: true }).toEqual(chart);
      }
      // laid out as a new section on the free grid: inside the 24 columns, no tile over another
      const section = sectionOf(tiles.map(x => x.component));
      expect(section).toMatchObject({ type: 'container', layoutType: 'absolute-grid', freeGrid: {}, autoCompact: 'vertical' });
      const items = itemsOf(section.components, freeGridOf(section));
      for (const a of items) {
        expect(a.x >= 0 && a.x + a.w <= 24).toBe(true);
        for (const b of items) if (a !== b) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
      }
      for (const c of section.components) expect(Object.keys(c).every(k => TILE_KEYS.has(k))).toBe(true);
    });
  }
});

test('what each template shows', () => {
  const answers = { ...answersFor(), category: 'channel' };
  const one = (id: string) => buildTemplate(templateById(id)!, answers, { fields: FIELDS, header: null, taken: [], t });
  const kpis = one('kpiRow');
  expect(kpis.map(k => k.component.type)).toEqual(['bignumber', 'bignumber']);
  expect(kpis[0].query.chart).toMatchObject({ metrics: [{ metric: 'cancellations' }], analysis: { comparison: { offsets: ['1 week'], output: 'actual' } } });
  expect(kpis[0].query.chart!.x).toBeUndefined();
  expect(kpis[0].component.properties).toMatchObject({ valueField: 'cancellations', compareField: 'cancellations__prev_1w' });
  expect(kpis.map(k => k.component.columnSpan)).toEqual([6, 6]);
  // side by side on the free grid: one row, half the width each
  const placed = itemsOf(sectionOf(kpis.map(k => k.component)).components, { columns: 24, rowHeight: 10, gap: 12 });
  expect(placed.map(i => [i.x, i.y, i.w])).toEqual([
    [0, 0, 12],
    [12, 0, 12]
  ]);

  const [trend] = one('trend');
  expect(trend.component).toMatchObject({ type: 'chart', properties: { chartType: 'line', bands: 'auto' } });
  expect(trend.query.chart).toMatchObject({
    x: { column: 'created_at', grain: 'day' },
    analysis: { comparison: { offsets: ['1 week'] }, band: { weeks: 4, stat: 'minmax' } }
  });

  const [top] = one('topN');
  expect(top.component.type).toBe('aggrid');
  expect(top.query.chart).toMatchObject({ x: { column: 'channel' }, seriesLimit: { count: 10, rest: 'drop' }, sort: [{ by: 'cancellations', desc: true }] });

  const [share] = one('distribution');
  expect(share.component.properties).toMatchObject({ chartType: 'pie', pieVariant: 'donut' });
  expect(share.query.chart!.seriesLimit).toMatchObject({ count: 8, rest: 'other', otherLabel: 'Other' });

  const [stack] = one('breakdown');
  expect(stack.component.properties).toMatchObject({ chartType: 'bar', stacked: 'true', seriesField: 'channel' });
  expect(stack.query.chart).toMatchObject({ groupBy: ['channel'], seriesLimit: { count: 5, rest: 'other' } });
  expect(stack.component.content).toBe('Cancellations by channel, per day');
});

test('personal fields are never offered as axis or split; they are only counted', () => {
  const answers = defaultAnswers(FIELDS);
  expect(answers.category).toBe('tenant_alias');
  const options = measureOptions(FIELDS, a => a, 'Rows').map(o => o.value);
  expect(options).toContain('field:customer_email:count_distinct');
  expect(options).not.toContain('field:customer_email:sum');
});

test('a month grain drops the usual band (it needs a grain up to a week)', () => {
  const [trend] = buildTemplate(templateById('trend')!, { ...answersFor(), grain: 'month' }, { fields: FIELDS, header: null, taken: [], t });
  expect(trend.built.problems).toEqual([]);
  expect(trend.query.chart!.analysis?.band).toBeUndefined();
});

test('the planned header: time range and a select per field, its values from a small chart query', () => {
  const taken: string[] = [];
  const { header, queries } = plannedHeader({ rangeToken: '24h', filterFields: ['channel', 'customer_email'] }, FIELDS, '45', taken);
  expect(header.time).toMatchObject({ name: 'range', defaultValue: '24h' });
  // the personal field is left out
  expect(header.filters).toEqual([
    { name: 'channel', label: 'channel', type: 'select', optionsQuery: queries[0].name, valueField: 'channel', labelField: 'channel', allowAll: true }
  ]);
  expect(queries[0].chart).toMatchObject({ x: { column: 'channel' }, rowLimit: 200, crossFilter: false });
  expect(queries[0].chart!.filters).toBeUndefined();
  // the preview sends what the header will send once it is on the page
  expect(previewValues(queries[0].params || {}, header)).toEqual({ range: publishedValues(header, { values: {} }).range });
});

test('the questions of several templates are asked once each', () => {
  expect(slotsOf(TEMPLATES)).toEqual(['measures', 'time', 'category', 'grain', 'compare']);
  expect(slotsOf([templateById('trend')!])).toEqual(['measure', 'time', 'grain']);
});
