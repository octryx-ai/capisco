import { emptyState } from '../../../chartbuilder/state';
import { suggestTypes } from '../suggestTypes';

const fields: any = {
  datasetId: 45, name: 'Orders', chartable: true,
  fields: [
    { name: 'created_at', type: 'time', personal: false, usage: { dimension: false, timeAxis: true, filterOps: [], aggregates: [] } },
    { name: 'tenant', type: 'text', personal: false, usage: { dimension: true, timeAxis: false, filterOps: [], aggregates: [] } },
    { name: 'outcome', type: 'text', personal: false, usage: { dimension: true, timeAxis: false, filterOps: [], aggregates: [] } }
  ],
  metrics: []
};
const m = (key: string) => ({ key, column: 'amount', aggregate: 'sum' as const });
const state = (o: any) => ({ ...emptyState('45', 'bar', 'q'), ...o });

test('time + number: a line first', () => {
  expect(suggestTypes(state({ x: { column: 'created_at', grain: 'hour' }, metrics: [m('a')] }), fields)[0]).toBe('line');
  // a time column without a grain is still time
  expect(suggestTypes(state({ x: { column: 'created_at' }, metrics: [m('a')] }), fields)).toEqual(['line', 'area', 'bar', 'timeseriestable']);
});

test('category + number: bars first, pie and treemap fit too; never a time-only type', () => {
  expect(suggestTypes(state({ x: { column: 'tenant' }, metrics: [m('a')] }), fields)).toEqual(['bar', 'pie', 'treemap', 'table']);
});

test('category + split: stacked bars; a single number: the key figure', () => {
  expect(suggestTypes(state({ x: { column: 'tenant' }, groupBy: ['outcome'], metrics: [m('a')] }), fields)[0]).toBe('barStacked');
  expect(suggestTypes(state({ metrics: [m('a')] }), fields)).toEqual(['bignumber', 'stat', 'table']);
});

test('nothing measured yet: no suggestion; a pie never gets two measures', () => {
  expect(suggestTypes(state({ x: { column: 'tenant' } }), fields)).toEqual([]);
  expect(suggestTypes(state({ x: { column: 'tenant' }, metrics: [m('a'), m('b')] }), fields)).not.toContain('pie');
});
