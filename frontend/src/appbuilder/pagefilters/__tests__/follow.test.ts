/**
 * New tiles follow the page: once the tile editor knows the dataset, a fresh tile is linked to the header's time
 * range, to every header filter the dataset has a matching field for, and to the live update. Protected: what matches
 * and what does not (personal fields never), that a tile's own choices win, and that the chart description built from
 * it reads the header's values.
 */
import type { DatasetFields } from '../../chartquery/types';
import { emptyState } from '../../components/chartbuilder/state';
import { buildSpec } from '../../components/chartbuilder/spec';
import { followPage } from '../follow';
import type { PageFiltersDef } from '../model';

const field = (name: string, type: 'time' | 'text' | 'number', personal = false) =>
  ({
    name,
    type,
    personal,
    usage: { dimension: true, timeAxis: type === 'time', filterOps: personal ? ['is null', 'is not null'] : ['=', 'in'], aggregates: ['count'] }
  }) as any;
const fields = (list: any[], defaultTimeColumn: string | null = 'created_at'): DatasetFields =>
  ({ datasetId: 45, name: 'Tickets', chartable: true, defaultTimeColumn, fields: list, metrics: [] }) as DatasetFields;

const def: PageFiltersDef = {
  time: { name: 'range', format: 'short' },
  live: { name: 'live' },
  filters: [
    { name: 'tenant', optionsSource: 'tenants' },
    { name: 'zone', type: 'select' },
    { name: 'project', type: 'text' }
  ]
};

test('a new tile follows time range, matching filters and live update', () => {
  const state = { ...emptyState('45', 'bar', 'q1'), metrics: [{ key: 'm', aggregate: 'count' as const }] };
  const next = followPage(
    state,
    fields([field('created_at', 'time'), field('tenant_id', 'number'), field('zone', 'text'), field('project', 'text', true)]),
    def
  );
  // the short range of a metric page: charts read its grammar twin
  expect(next.time).toEqual({ bind: 'range.spec' });
  expect(next.filters.map(f => [f.column, f.op, f.bind])).toEqual([
    ['tenant_id', '=', 'tenant'],
    ['zone', '=', 'zone']
  ]);
  expect(next.interaction.refreshFrom).toBe('live');
  // the description reads the header's values
  const built = buildSpec(next, null);
  expect(built.params).toEqual({ range_spec: '${filter.range.spec}', tenant: '${filter.tenant}', zone: '${filter.zone}' });
  expect(built.spec.time).toEqual({ param: 'range_spec' });
});

test('without a time field there is no time link; without a header nothing changes', () => {
  const state = emptyState('45', 'bar', 'q1');
  expect(followPage(state, fields([field('zone', 'text')], null), def).time).toBeNull();
  expect(followPage(state, fields([field('zone', 'text')]), null)).toBe(state);
  // a dataset without standard time field: its first time field
  expect(followPage(state, fields([field('booked_at', 'time')], null), { time: { name: 'range' } }).time).toEqual({ bind: 'range', column: 'booked_at' });
});

test("the tile's own choices win", () => {
  const own = {
    ...emptyState('45', 'bar', 'q1'),
    time: { range: 'last 7 days' },
    interaction: { pointClick: '' as const, refreshIntervalMs: 60000 },
    filters: [{ key: 'f', column: 'zone', op: '=' as const, value: 'cancel' }]
  };
  const next = followPage(own, fields([field('created_at', 'time'), field('zone', 'text')]), def);
  expect(next.time).toEqual({ range: 'last 7 days' });
  expect(next.filters).toEqual(own.filters);
  expect(next.interaction.refreshFrom).toBeUndefined();
});
