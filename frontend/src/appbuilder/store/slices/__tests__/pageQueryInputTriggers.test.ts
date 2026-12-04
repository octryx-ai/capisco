import { afterEach, describe, expect, it } from 'vitest';
import { inputDebounceOf, inputDependenciesOf, inputsBelowMinimum } from '../pageQuery/inputTriggers';
import { MAX_PARALLEL_QUERIES, parallelLimitOf } from '../pageQuery/queryConcurrency';
import type { PageQueryDef } from '../pageQuerySlice';

const query = (patch: Partial<PageQueryDef> = {}): PageQueryDef =>
  ({ name: 'q', datasetId: 1, sql: 'SELECT * FROM t WHERE a = ${input.search} AND b = ${filter.x} AND c = ${ input.code }', ...patch });

describe('input-triggered page queries', () => {
  afterEach(() => { delete (window as any).appBuilderActionInputs; });

  it('lists only the ${input.*} names a query binds', () => {
    expect(inputDependenciesOf(query())).toEqual(['search', 'code']);
    expect(inputDependenciesOf(query({ kind: 'provider', sql: '', params: { name: '${input.name}', n: 3 } }))).toEqual(['name']);
  });

  it('reports inputs shorter than inputMinChars, and never without a minimum', () => {
    (window as any).appBuilderActionInputs = { search: 'ab', code: '  ' };
    expect(inputsBelowMinimum(query({ inputMinChars: 2 }), ['search'])).toBe(false);
    expect(inputsBelowMinimum(query({ inputMinChars: 2 }), ['search', 'code'])).toBe(true);
    expect(inputsBelowMinimum(query(), ['code'])).toBe(false);
  });

  it('clamps the debounce to 0..2000 ms with 250 as default', () => {
    expect(inputDebounceOf(query())).toBe(250);
    expect(inputDebounceOf(query({ inputDebounceMs: 5000 }))).toBe(2000);
    expect(inputDebounceOf(query({ inputDebounceMs: -3 }))).toBe(0);
    expect(inputDebounceOf(query({ inputDebounceMs: Number.NaN }))).toBe(250);
  });
});

describe('page query concurrency limit', () => {
  it('takes a configured whole number up to the ceiling, else the ceiling', () => {
    expect(parallelLimitOf({ queryConcurrency: '2' })).toBe(2);
    expect(parallelLimitOf({ queryConcurrency: '50' })).toBe(MAX_PARALLEL_QUERIES);
    expect(parallelLimitOf({ queryConcurrency: '1.5' })).toBe(MAX_PARALLEL_QUERIES);
    expect(parallelLimitOf(undefined)).toBe(MAX_PARALLEL_QUERIES);
  });
});
