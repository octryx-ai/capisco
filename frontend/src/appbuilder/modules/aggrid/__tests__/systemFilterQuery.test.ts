import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTableFilters } from '../hooks/useTableFilters';

/**
 * The path that kicks in when a system filter is set: applyFiltersToQuery embeds the base query and appends
 * the WHERE. That is where the same trap sat as in wrapForPage - the bracket without a line break.
 */

/** What is left of the SQL after Postgres drops the line comments. */
const whatPostgresSees = (sql: string): string =>
  sql
    .split('\n')
    .map(row => row.replace(/--.*$/, ''))
    .join('\n');

const filterHook = () =>
  renderHook(() =>
    useTableFilters({
      component: { properties: {} },
      gridRef: { current: null } as any,
      getColumnConfigs: () => ({}),
      columnDataTypes: { revision: 'number' },
      getValidColumns: () => ['revision']
    })
  );

describe('applyFiltersToQuery', () => {
  it('without a filter the query stays as it is', () => {
    const { result } = filterHook();
    expect(result.current.applyFiltersToQuery('SELECT a FROM t')).toBe('SELECT a FROM t');
  });

  /**
   * The core. If the base query ends with a line comment, then without a line
   * break that comment swallows the closing bracket AND the whole WHERE:
   * Postgres fails with "syntax error at end of input", and the system filter
   * would be lost anyway.
   */
  it('bracket and WHERE do not end up inside the line comment of the query', () => {
    const { result } = filterHook();

    act(() => {
      result.current.addUserFilter({
        column: 'revision',
        type: 'number',
        operator: 'equals',
        value: 230
      });
    });

    const visible = whatPostgresSees(result.current.applyFiltersToQuery('SELECT revision FROM t   -- only the active ones'));

    expect(visible).toContain(') AS base');
    expect(visible).toContain('WHERE');
    expect(visible).toContain('revision');
    // Bracket balance: a swallowed bracket shows up here even if the alias
    // changes at some point.
    expect((visible.match(/\)/g) ?? []).length).toBe((visible.match(/\(/g) ?? []).length);
  });

  it('a semicolon of the base query does not travel into the subquery', () => {
    const { result } = filterHook();

    act(() => {
      result.current.addUserFilter({
        column: 'revision',
        type: 'number',
        operator: 'equals',
        value: 230
      });
    });

    const sql = result.current.applyFiltersToQuery('SELECT revision FROM t;');
    expect(sql).not.toContain(';');
    expect(whatPostgresSees(sql)).toContain('WHERE');
  });
});

it('keeps a numeric range beginning at zero in SQL and in a restored saved view', () => {
  const api = { setFilterModel: vi.fn() };
  const { result } = renderHook(() =>
    useTableFilters({
      component: { properties: {} },
      gridRef: { current: { api } } as any,
      getColumnConfigs: () => ({}),
      columnDataTypes: { revision: 'number' },
      getValidColumns: () => ['revision']
    })
  );
  act(() => result.current.addUserFilter({ column: 'revision', type: 'number', operator: 'between', value: { from: 0, to: 0.75 } }));
  const sql = result.current.applyFiltersToQuery('SELECT revision FROM t');
  expect(sql).toContain('BETWEEN 0 AND 0.75');
  act(() =>
    result.current.setSavedFilterSets([
      { id: 'range', name: 'Range', filters: [{ column: 'revision', type: 'number', filterType: 'inRange', valueFrom: 0, valueTo: 0.75 }] } as any
    ])
  );
  act(() => result.current.applySavedFilter('range'));
  expect(api.setFilterModel).toHaveBeenLastCalledWith({ revision: { type: 'inRange', filter: 0, filterTo: 0.75, filterType: 'number' } });
});
