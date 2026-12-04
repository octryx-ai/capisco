/**
 * The value-list column filter: its rules without a grid. Where the values
 * come from, how ticks become a model, that the model filters the same rows in
 * the browser as on the server, that the server gets values only as
 * parameters, which columns get the list, and that a stored model comes back
 * as the same filter.
 */
import { renderHook } from '@testing-library/react';
import {
  buildEntries,
  chooseFilter,
  countValues,
  distinctValuesSql,
  EMPTY_KEY,
  entriesFromMappings,
  modelFromSelection,
  modelPasses,
  readDistinctRows,
  recurringColumns,
  selectedKeys,
  setPasses,
  VALUES_CAP
} from '../utils/valuesFilter';
import { toSqlFilter } from '../utils/filterModel';
import { gridFilterTags } from '../utils/gridFilterTags';
import { useTableColumns } from '../hooks/useTableColumns';
import { ValuesFilter } from '../components/ValuesFilter';
import { BooleanFilter } from '../components/BooleanFilter';
import type { ColumnConfig } from '../shared/types';

vi.mock('../../../utils/usePagePresentation', () => ({ usePagePresentation: () => ({ formatProfiles: {} }) }));
vi.mock('../../../store', () => ({
  useAppBuilderStore: { getState: () => ({ pageQueries: {}, runPageQuery: vi.fn() }) }
}));

const RECOMMENDATION = [
  { sourceValue: 'F', sourceValues: ['accept'], displayValue: '→ Accept' },
  { sourceValue: 'C', displayValue: '→ Review' },
  { sourceValue: 'D', displayValue: '→ Reject' }
];

describe('entries from the column mapping', () => {
  it('offers exactly the mapping entries, in order, with their aliases', () => {
    const entries = entriesFromMappings(RECOMMENDATION, []);
    expect(entries.map(e => e.values)).toEqual([['F', 'accept'], ['C'], ['D']]);
    expect(entries[0].search).toContain('accept');
  });

  it('local entries win over the list; disabled list items are not offered', () => {
    const entries = entriesFromMappings(
      [{ sourceValue: 'Y', displayValue: 'Yes (local)' }],
      [
        { sourceValue: 'y', displayValue: 'Yes' },
        { sourceValue: 'N', displayValue: 'No', sortOrder: 2 },
        { sourceValue: 'X', displayValue: 'Old', isActive: false }
      ]
    );
    expect(entries.map(e => e.sample)).toEqual(['Y', 'N']);
  });

  it('counts per entry, an unmapped value of the data as its own line, and always an (empty) line', () => {
    const counted = countValues(['F', 'accept', 'C', 'C', 'Q', null, '']);
    const entries = buildEntries(entriesFromMappings(RECOMMENDATION, []), counted);
    expect(entries.map(e => [e.key, e.count])).toEqual([
      ['f', 2],
      ['c', 2],
      ['d', 0],
      ['q', 1],
      [EMPTY_KEY, 2]
    ]);
    expect(entries[entries.length - 1].values).toEqual([null, '']);
    // without counts (mapping column, server-paged): no numbers, still the empty line
    const plain = buildEntries(entriesFromMappings(RECOMMENDATION, []), undefined);
    expect(plain.map(e => e.count)).toEqual([undefined, undefined, undefined, undefined]);
    expect(plain[3].empty).toBe(true);
  });

  it('a ticked value the list does not offer stays in it - otherwise it could not be unticked', () => {
    const entries = buildEntries(entriesFromMappings(RECOMMENDATION, []), undefined, ['ZZ']);
    expect(entries.map(e => e.sample)).toContain('ZZ');
  });

  it('distinct values without a mapping are sorted naturally', () => {
    const entries = buildEntries([], countValues([10, 2, 2, 1]));
    expect(entries.map(e => e.sample)).toEqual([1, 2, 10, null]);
    expect(entries.map(e => e.count)).toEqual([1, 2, 1, 0]);
  });
});

describe('ticks and the model', () => {
  const entries = buildEntries(entriesFromMappings(RECOMMENDATION, []), undefined);

  it('everything ticked is no filter at all', () => {
    expect(modelFromSelection(entries, new Set(entries.map(e => e.key)))).toBeNull();
    expect(selectedKeys(null, entries).size).toBe(entries.length);
  });

  it('a ticked entry filters on all its technical values, the empty line on NULL', () => {
    const model = modelFromSelection(entries, new Set(['f', EMPTY_KEY]));
    expect(model).toEqual({ filterType: 'set', values: ['F', 'accept', null] });
    expect([...selectedKeys(model, entries)].sort()).toEqual([EMPTY_KEY, 'f'].sort());
  });

  it('nothing ticked shows nothing - here and on the server', () => {
    const model = modelFromSelection(entries, new Set());
    expect(model).toEqual({ filterType: 'set', values: [] });
    expect(setPasses(model!.values, 'F')).toBe(false);
    expect(toSqlFilter({ rec: model }).sql).toBe('(FALSE)');
  });
});

describe('the same rows in the browser as on the server', () => {
  it('text ignores case, NULL needs its tick, numbers compare as numbers', () => {
    expect(setPasses(['F', 'accept'], 'ACCEPT')).toBe(true);
    expect(setPasses(['F'], 'C')).toBe(false);
    expect(setPasses(['F'], null)).toBe(false);
    expect(setPasses(['F', null], null)).toBe(true);
    expect(setPasses([1, 2], '2')).toBe(true);
    expect(setPasses([1.5], 1.5)).toBe(true);
    expect(setPasses([1], '')).toBe(false);
  });

  it('a text condition left on the column (fallback, older state) still filters', () => {
    expect(modelPasses({ filterType: 'text', type: 'contains', filter: 'ject' }, '→ Reject')).toBe(true);
    expect(modelPasses({ filterType: 'text', type: 'contains', filter: 'ject' }, 'Review')).toBe(false);
    expect(
      modelPasses(
        {
          filterType: 'text',
          operator: 'OR',
          conditions: [
            { filterType: 'text', type: 'equals', filter: 'C' },
            { filterType: 'text', type: 'equals', filter: 'D' }
          ]
        },
        'd'
      )
    ).toBe(true);
    expect(modelPasses({ filterType: 'number', type: 'greaterThan', filter: 3 }, 4)).toBe(true);
    expect(modelPasses(null, 'anything')).toBe(true);
  });
});

describe('server translation: values only as parameters', () => {
  it('the set becomes LOWER(CAST(...)) IN (?, ...) with the values beside the statement', () => {
    const evil = ["x') OR 1=1 --", "'; DROP TABLE orders; --", 'D'];
    const { sql, parameter, unresolved } = toSqlFilter({ rec: { filterType: 'set', values: [...evil, null] } });
    expect(unresolved).toEqual([]);
    expect(sql).toBe('((LOWER(CAST("rec" AS TEXT)) IN (?, ?, ?) OR "rec" IS NULL))');
    expect(parameter).toEqual(evil.map(v => v.toLowerCase()));
    for (const v of evil) expect(sql).not.toContain(v);
  });

  it('a field name that is no identifier is not translated, and not grouped', () => {
    expect(toSqlFilter({ 'a"b': { filterType: 'set', values: ['x'] } }).unresolved).toEqual(['a"b']);
    expect(distinctValuesSql('SELECT 1', 'a" FROM x --', '')).toBeNull();
  });

  it('the distinct hull groups the one column under the OTHER filters, one row over the cap', () => {
    const other = toSqlFilter({ amount: { filterType: 'number', type: 'greaterThan', filter: 10 } });
    const sql = distinctValuesSql('SELECT * FROM orders', 'outcome', other.sql)!;
    expect(sql).toBe(
      `SELECT "outcome", COUNT(*) AS "__count" FROM (\nSELECT * FROM orders\n) AS __dv\nWHERE ("amount" > ?)\nGROUP BY "outcome" LIMIT ${VALUES_CAP + 1}`
    );
    expect(other.parameter).toEqual([10]);
  });

  it('reads the answer; more than the cap means "too many"', () => {
    expect(
      readDistinctRows(
        [
          { outcome: 'Y', __count: '3' },
          { outcome: null, __count: 1 },
          { outcome: '', __count: 2 }
        ],
        'outcome'
      )
    ).toEqual({
      values: [
        { value: 'Y', count: 3 },
        { value: null, count: 1 },
        { value: '', count: 2 }
      ],
      capped: false
    });
    const many = Array.from({ length: VALUES_CAP + 1 }, (_, i) => ({ OUTCOME: `v${i}`, __COUNT: 1 }));
    const read = readDistinctRows(many, 'outcome');
    expect(read.capped).toBe(true);
    expect(read.values).toHaveLength(VALUES_CAP);
    expect(read.values[0]).toEqual({ value: 'v0', count: 1 });
  });
});

describe('which columns get the list', () => {
  const pick = (config: Partial<ColumnConfig>, type = 'string', recurring = false) => chooseFilter({ field: 'c', ...config } as ColumnConfig, type, recurring);

  it('mapping, mapping list and category renderers: the list', () => {
    expect(pick({ valueMappings: RECOMMENDATION as any })).toBe('values');
    expect(pick({ mappingListId: '12' }, 'number')).toBe('values');
    expect(pick({ useCustomRenderer: 'badge' })).toBe('values');
    expect(pick({ useCustomRenderer: 'flag' })).toBe('values');
    expect(pick({ useCustomRenderer: 'tenant' }, 'number')).toBe('values');
  });

  it('few recurring values: the list; else by type; dates and yes/no keep theirs', () => {
    expect(pick({}, 'string', true)).toBe('values');
    expect(pick({}, 'string')).toBe('text');
    expect(pick({}, 'number')).toBe('number');
    expect(pick({ mappingListId: '12' }, 'date')).toBe('date');
    expect(pick({}, 'boolean', true)).toBe('boolean');
    expect(pick({ valueMappings: RECOMMENDATION as any, multiValueSeparator: ' | ' })).toBe('text');
  });

  it('the column setting wins', () => {
    expect(pick({ mappingListId: '12', filterKind: 'text' })).toBe('text');
    expect(pick({ filterKind: 'values' }, 'number')).toBe('values');
    expect(pick({ filterKind: 'auto' }, 'string', true)).toBe('values');
    expect(pick({ filterKind: 'date' })).toBe('date');
  });

  it('recurring means few values that repeat - not a short table', () => {
    const rows = [
      { id: 1, outcome: 'Y', note: 'a' },
      { id: 2, outcome: 'N', note: 'b' },
      { id: 3, outcome: 'Y', note: 'c' },
      { id: 4, outcome: 'Y', note: 'd' }
    ];
    expect([...recurringColumns(rows, ['id', 'outcome', 'note'])]).toEqual(['outcome']);
    const wide = Array.from({ length: 100 }, (_, i) => ({ code: `c${i % 25}` }));
    expect(recurringColumns(wide, ['code']).size).toBe(0);
    expect(recurringColumns([{ x: 'a' }], ['x']).size).toBe(0);
  });

  it('the grid columns get the matching filter component', () => {
    const configs: Record<string, ColumnConfig> = {
      rec: { field: 'rec', valueMappings: RECOMMENDATION as any },
      note: { field: 'note' },
      outcome: { field: 'outcome' },
      flag: { field: 'flag', dataType: 'boolean' },
      forced: { field: 'forced', mappingListId: '7', filterKind: 'text' }
    };
    const { result } = renderHook(() =>
      useTableColumns({
        component: { id: 'grid', properties: {} },
        editMode: false,
        columns: [],
        setColumns: vi.fn(),
        setColumnDefs: vi.fn(),
        columnDataTypes: {},
        currentLayout: null,
        getColumnConfigs: () => configs,
        getActionSettings: () => ({ showRowSelector: false, showCheckbox: false }) as any,
        setError: vi.fn(),
        recurringColumns: new Set(['outcome'])
      })
    );
    const defs = Object.fromEntries(result.current.createColumnDefs(Object.keys(configs), []).map(d => [d.field, d]));
    expect(defs.rec.filter).toBe(ValuesFilter);
    expect(defs.rec.filterParams).toEqual({ valuesFilter: { valueMappings: RECOMMENDATION, mappingListId: undefined } });
    expect(defs.outcome.filter).toBe(ValuesFilter);
    expect(defs.note.filter).toBe('agTextColumnFilter');
    expect(defs.flag.filter).toBe(BooleanFilter);
    expect(defs.forced.filter).toBe('agTextColumnFilter');
  });
});

describe('a stored model comes back as the same filter', () => {
  it('JSON round trip: same ticks, same SQL, same rows', () => {
    const entries = buildEntries(entriesFromMappings(RECOMMENDATION, []), undefined);
    const model = { rec: modelFromSelection(entries, new Set(['c', 'd'])) };
    const restored = JSON.parse(JSON.stringify(model));
    expect(restored).toEqual(model);
    expect(selectedKeys(restored.rec, entries)).toEqual(new Set(['c', 'd']));
    expect(toSqlFilter(restored)).toEqual(toSqlFilter(model));
    expect(['C', 'D', 'F', null].map(v => modelPasses(restored.rec, v))).toEqual([true, true, false, false]);
  });

  it('the filter chip names the ticked entries as the cell shows them, each once', () => {
    const tags = gridFilterTags(
      { rec: { filterType: 'set', values: ['F', 'accept', 'D', null] } },
      {
        columnType: () => 'string',
        columnLabel: () => 'Recommendation',
        language: 'en',
        valueLabel: (_column, value) => RECOMMENDATION.find(m => m.sourceValue === value || m.sourceValues?.includes(String(value)))?.displayValue
      }
    );
    expect(tags[0].label).toBe('Recommendation: ∈ (→ Accept, → Reject, Empty)');
    expect(tags[0].gridModel).toEqual({ filterType: 'set', values: ['F', 'accept', 'D', null] });
  });
});
