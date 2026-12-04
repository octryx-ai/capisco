import { STATE, load, rowList } from './serverFilterFixture';
import { renderHook, act } from '@testing-library/react';
import { useTableData } from '../hooks/useTableData';

describe('the query that reaches the server', () => {
  test('page and total run as two queries', async () => {
    const { sent } = await load({});
    expect(sent).toHaveLength(2);
    expect(sent[0].query).toContain('LIMIT 26 OFFSET 0');
    expect(sent[1].query).toContain('COUNT(*) AS __total');
  });

  /**
   * Base queries routinely end with a line comment. Without a line break the
   * closing bracket would sit INSIDE the comment and the query would fail
   * with "syntax error at end of input".
   */
  test('the wrapped query gets a line break before the bracket', async () => {
    const { sent } = await load({});
    expect(sent[0].query).toContain('FROM (\nSELECT * FROM beliebig\n)');
  });

  /**
   * Two runs: the first fetches the set, only the second pages within it.
   * That is exactly right - a NEW set has to start at page 1, otherwise the
   * user would land on page 7 of a set with four pages and see an empty grid
   * that looks like "no matches".
   */
  test('paging sets the offset', async () => {
    const { sent } = await load({ page: 3, runs: 2 });
    expect(sent[0].query).toContain('LIMIT 26 OFFSET 0');
    // Paging within the same set does not count it again.
    expect(sent).toHaveLength(3);
    expect(sent[2].query).toContain('LIMIT 26 OFFSET 75');
  });

  test('the sort becomes an ORDER BY over the whole set', async () => {
    const { sent } = await load({ sort: [{ column: 'amount', direction: 'desc' }] });
    expect(sent[0].query).toContain('ORDER BY "amount" DESC NULLS LAST LIMIT 26');
  });

  /**
   * The core: the value travels BESIDE the statement, not inside it.
   */
  test('the column filter becomes the condition, the value a parameter', async () => {
    const { sent } = await load({
      filterModel: { amount: { filterType: 'number', type: 'equals', filter: 230 } }
    });
    expect(sent[0].query).toContain('WHERE ("amount" = ?)');
    expect(sent[0].params).toEqual([230]);
    // The same condition MUST appear in the count - otherwise the tile states
    // the size of the unfiltered set next to a filtered result.
    expect(sent[1].query).toContain('WHERE ("amount" = ?)');
    expect(sent[1].params).toEqual([230]);
  });

  test('without a filter no parameter field travels along', async () => {
    const { sent } = await load({});
    expect(sent[0].params).toBeUndefined();
  });

  /**
   * System filters and required filters are already part of the base query
   * (applyFiltersToQuery). The column filter is ADDED - it does not replace
   * them, and both layers combine with AND.
   */
  test('the column filter is added to the existing filter level', async () => {
    const sent: any[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, options: any) => {
      sent.push(JSON.parse(options.body));
      return { ok: true, json: async () => ({ rows: [{ __total: 5 }] }) };
    }));
    const { result } = renderHook(() =>
      useTableData({
        component: { dataset: 'd', properties: { query: 'SELECT * FROM t' } } as any,
        editMode: false,
        applyFiltersToQuery: (q: string) => `SELECT * FROM ( ${q} ) AS base WHERE tenant = 7`,
        buildQueryWithVisibleColumns: (q: string) => q,
        requiredFiltersSatisfied: () => ({ ok: true }),
        setRowData: vi.fn(),
        setError: vi.fn(),
        setLoading: vi.fn(),
        loadingRef: { current: false },
        setColumnDataTypes: vi.fn(),
        serverPagination: {
          enabled: true,
          page: 0,
          pageSize: 25,
          sort: [],
          filterModel: { amount: { filterType: 'number', type: 'equals', filter: 1 } },
          columnType: () => 'number',
          setTotal: vi.fn(),
          setPage: vi.fn(),
          setServerState: vi.fn(),
          lastBaseQueryRef: { current: null },
          countBudgetMs: 1000,
          slowCountRef: { current: null }
        }
      })
    );
    await act(async () => { await result.current.loadData(); });
    expect(sent[0].query).toContain('WHERE tenant = 7');
    expect(sent[0].query).toContain('WHERE ("amount" = ?)');
  });
});

describe('what the widget knows about itself afterwards', () => {
  test('total from the COUNT query, result not truncated', async () => {
    const { setTotal, setLoadState, serverState } = await load({
      responses: [{ rows: rowList(25) }, { rows: [{ __total: 2674 }] }]
    });
    expect(setTotal).toHaveBeenCalledWith(2674);
    expect(setLoadState).toHaveBeenCalledWith({ truncated: false, limit: null });
    expect(serverState()).toEqual(STATE({ active: true }));
  });

  /**
   * The most important fallback. A condition that cannot be translated must
   * NOT simply be dropped - the server would otherwise run unfiltered and the
   * tile would present that as the filter's result.
   */
  test('an untranslatable filter: back to filtering in the browser, and said so', async () => {
    const { sent, setTotal, serverState } = await load({
      filterModel: { amount: { filterType: 'number', type: 'doesNotExist', filter: 1 } },
      responses: [{ rows: rowList(200), hasMore: true }]
    });
    expect(sent).toHaveLength(1);
    expect(sent[0].query).not.toContain('LIMIT 26');
    expect(sent[0].limit).toBe(200);
    expect(setTotal).toHaveBeenCalledWith(null);
    expect(serverState()).toEqual(STATE({ openColumns: ['amount'], reason: 'translation' }));
  });

  /**
   * The server merges multiple data sources in Java - no common WHERE applies
   * there, and a COUNT(*) comes back once PER source. That is exactly how it
   * is detected, and the page is discarded rather than shown.
   */
  test('several rows from the total mean more than one source, so discard it', async () => {
    const { setRowData, serverState } = await load({
      responses: [
        { rows: rowList(25) },
        { rows: [{ __total: 100 }, { __total: 40 }] },
        { rows: rowList(140) }
      ]
    });
    expect(serverState()).toEqual(STATE({ reason: 'multiSource' }));
    expect(setRowData).toHaveBeenCalledWith(rowList(140));
  });

  /** 400 means the server rejected the query, it did not fail on it. Then the tile falls back and says so. */
  test('a rejection with 400 leads to the fallback', async () => {
    const { serverState, setRowData } = await load({
      filterModel: { amount: { filterType: 'number', type: 'equals', filter: 1 } },
      errorStatus: 400,
      responses: [{ rows: rowList(7) }]
    });
    expect(serverState()).toEqual(STATE({ reason: 'rejected' }));
    expect(setRowData).toHaveBeenCalledWith(rowList(7));
  });

  test('a query error (500) stays an error', async () => {
    const setError = vi.fn();
    const setServerState = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })));
    const { result } = renderHook(() =>
      useTableData({
        component: { dataset: 'd', properties: { query: 'SELECT 1' } } as any,
        editMode: false,
        applyFiltersToQuery: (q: string) => q,
        buildQueryWithVisibleColumns: (q: string) => q,
        requiredFiltersSatisfied: () => ({ ok: true }),
        setRowData: vi.fn(),
        setError,
        setLoading: vi.fn(),
        loadingRef: { current: false },
        setColumnDataTypes: vi.fn(),
        serverPagination: {
          enabled: true,
          page: 0,
          pageSize: 25,
          sort: [],
          filterModel: { amount: { filterType: 'number', type: 'equals', filter: 1 } },
          columnType: () => 'number',
          setTotal: vi.fn(),
          setPage: vi.fn(),
          setServerState,
          lastBaseQueryRef: { current: null },
          countBudgetMs: 1000,
          slowCountRef: { current: null }
        }
      })
    );
    await act(async () => { await result.current.loadData(); });
    expect(setError).toHaveBeenCalledWith(expect.stringContaining('500'));
    // After an error the tile must not claim to have filtered server-side -
    // otherwise AG Grid would not filter afterwards and leftover rows would
    // look like the filter's result.
    expect(setServerState).toHaveBeenLastCalledWith(STATE());
  });
});

describe('without the tick everything stays as it was', () => {
  test('one query with a load limit, no WHERE, no LIMIT/OFFSET', async () => {
    const sent: any[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, options: any) => {
      sent.push(JSON.parse(options.body));
      return { ok: true, json: async () => ({ rows: rowList(10), hasMore: false }) };
    }));
    const setServerState = vi.fn();
    const { result } = renderHook(() =>
      useTableData({
        component: { dataset: 'd', properties: { query: 'SELECT * FROM t', dataLimit: '200' } } as any,
        editMode: false,
        applyFiltersToQuery: (q: string) => q,
        buildQueryWithVisibleColumns: (q: string) => q,
        requiredFiltersSatisfied: () => ({ ok: true }),
        setRowData: vi.fn(),
        setError: vi.fn(),
        setLoading: vi.fn(),
        loadingRef: { current: false },
        setColumnDataTypes: vi.fn(),
        serverPagination: {
          enabled: false,
          page: 0,
          pageSize: 25,
          sort: [],
          filterModel: { amount: { filterType: 'number', type: 'equals', filter: 1 } },
          columnType: () => 'number',
          setTotal: vi.fn(),
          setPage: vi.fn(),
          setServerState,
          lastBaseQueryRef: { current: null },
          countBudgetMs: 1000,
          slowCountRef: { current: null }
        }
      })
    );
    await act(async () => { await result.current.loadData(); });
    expect(sent).toHaveLength(1);
    expect(sent[0].query).toBe('SELECT * FROM t');
    expect(sent[0].limit).toBe(200);
    expect(sent[0].params).toBeUndefined();
    expect(setServerState).toHaveBeenCalledWith(STATE());
  });

  /**
   * The measurement that decides everything in automatic mode - and it is
   * free. It comes off the load the tile makes anyway.
   */
  test('the limited load reports whether the result is above the limit', async () => {
    const setOverLimit = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () =>
      ({ ok: true, json: async () => ({ rows: rowList(200), hasMore: true }) })));
    const { result } = renderHook(() =>
      useTableData({
        component: { dataset: 'd', properties: { query: 'SELECT * FROM t', dataLimit: '200' } } as any,
        editMode: false,
        applyFiltersToQuery: (q: string) => q,
        buildQueryWithVisibleColumns: (q: string) => q,
        requiredFiltersSatisfied: () => ({ ok: true }),
        setRowData: vi.fn(),
        setError: vi.fn(),
        setLoading: vi.fn(),
        loadingRef: { current: false },
        setColumnDataTypes: vi.fn(),
        setOverLimit
      })
    );
    await act(async () => { await result.current.loadData(); });
    expect(setOverLimit).toHaveBeenCalledWith(true);
  });

  test('a result that fits under the limit is not reported as above it', async () => {
    const setOverLimit = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () =>
      ({ ok: true, json: async () => ({ rows: rowList(12), hasMore: false }) })));
    const { result } = renderHook(() =>
      useTableData({
        component: { dataset: 'd', properties: { query: 'SELECT * FROM t', dataLimit: '200' } } as any,
        editMode: false,
        applyFiltersToQuery: (q: string) => q,
        buildQueryWithVisibleColumns: (q: string) => q,
        requiredFiltersSatisfied: () => ({ ok: true }),
        setRowData: vi.fn(),
        setError: vi.fn(),
        setLoading: vi.fn(),
        loadingRef: { current: false },
        setColumnDataTypes: vi.fn(),
        setOverLimit
      })
    );
    await act(async () => { await result.current.loadData(); });
    expect(setOverLimit).toHaveBeenCalledWith(false);
  });
});
