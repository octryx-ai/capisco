import { STATE, load, rowList, finalState } from './serverFilterFixture';
import { renderHook, act } from '@testing-library/react';
import { useTableData } from '../hooks/useTableData';
import { CountMode } from '../utils/serverMode';

/**
 * The COUNT is the one part of working server-side that costs without showing anything for it: the page
 * comes from its own query and is right without it. On most queries it is free.
 */
describe('the total-count query has a budget', () => {
  test('a count within the budget gives the total, and the same set is not counted twice', async () => {
    const slowCountRef = { current: null as string | null };
    const { sent, setTotal, serverState } = await load({
      countDuration: 40, countBudgetMs: 1000, runs: 2, slowCountRef
    });
    // page + count, then only the page: the total of this set is known
    expect(sent).toHaveLength(3);
    expect(sent.filter(r => String(r.query).includes('COUNT(*)'))).toHaveLength(1);
    expect(setTotal).toHaveBeenLastCalledWith(500);
    expect(serverState().countSkipped).toBe(false);
    expect(slowCountRef.current).toBeNull();
  });

  test('a count over the budget is not asked for a second time', async () => {
    const slowCountRef = { current: null as string | null };
    const { sent, setTotal, serverState } = await load({
      countDuration: 9000, countBudgetMs: 1000, runs: 2, slowCountRef
    });
    // First run: page + count. Second run: page only.
    expect(sent).toHaveLength(3);
    expect(sent.filter(r => String(r.query).includes('COUNT(*)'))).toHaveLength(1);
    expect(slowCountRef.current).toContain('SELECT * FROM beliebig');
    expect(serverState().countSkipped).toBe(true);
    // No figure rather than a wrong one - the page size must never stand in
    // for a total.
    expect(setTotal).toHaveBeenLastCalledWith(null);
  });

  /**
   * Dropping the count must not cost the pager its "next" button. The page
   * query fetches one row more than it shows, and that row answers it.
   */
  test('without a total, the extra row says whether a page follows', async () => {
    const slowCountRef = { current: 'SELECT * FROM beliebig' as string | null };
    const { serverState, setRowData } = await load({
      slowCountRef,
      // the tile asked for 26 and got 26 -> there is more
      responses: [{ rows: rowList(26) }]
    });
    // slowCountRef is set to the base query on the first server-side run, so
    // the count is skipped from the start here.
    expect(serverState().hasNextPage).toBe(true);
    // Shown are 25 - the extra row is a probe, not a row of the page.
    expect(setRowData).toHaveBeenCalledWith(rowList(25));
  });

  test('a full page with no further rows does not offer a next page', async () => {
    const slowCountRef = { current: 'SELECT * FROM beliebig' as string | null };
    const { serverState, setRowData } = await load({
      slowCountRef,
      responses: [{ rows: rowList(25) }]
    });
    expect(serverState().hasNextPage).toBe(false);
    expect(setRowData).toHaveBeenCalledWith(rowList(25));
  });
});

/**
 * The page never waits for its total. On a heavy page
 * the count took 3.2 s for a page that took 0.14 s - and the grid
 * showed nothing until both were done.
 */
describe('the page does not wait for the count', () => {
  test('rows are on screen while the count is still running', async () => {
    let releaseCount: (v: any) => void = () => {};
    const sent: any[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, options: any) => {
      const sentBody = JSON.parse(options.body);
      sent.push(sentBody);
      if (String(sentBody.query).includes('COUNT(*)')) {
        return new Promise(resolve => {
          releaseCount = () => resolve({ ok: true, json: async () => ({ rows: [{ __total: 77 }] }) });
        });
      }
      return { ok: true, json: async () => ({ rows: rowList(26) }) };
    }));
    const setRowData = vi.fn();
    const setServerState = vi.fn();
    const setTotal = vi.fn();
    const { result } = renderHook(() =>
      useTableData({
        component: { dataset: 'd', properties: { query: 'SELECT * FROM t' } } as any,
        editMode: false,
        applyFiltersToQuery: (q: string) => q,
        buildQueryWithVisibleColumns: (q: string) => q,
        requiredFiltersSatisfied: () => ({ ok: true }),
        setRowData,
        setError: vi.fn(),
        setLoading: vi.fn(),
        loadingRef: { current: false },
        setColumnDataTypes: vi.fn(),
        serverPagination: {
          enabled: true, page: 0, pageSize: 25, sort: [], filterModel: null,
          columnType: () => 'number', setTotal, setPage: vi.fn(), setServerState,
          lastBaseQueryRef: { current: null }, countBudgetMs: 1000,
          slowCountRef: { current: null }, countMode: CountMode.EXACT
        }
      })
    );
    await act(async () => { await result.current.loadData(); });
    // The page is set although the count has not answered.
    expect(setRowData).toHaveBeenCalledWith(rowList(25));
    expect(finalState(setServerState)).toEqual(STATE({ active: true, hasNextPage: true, countPending: true }));
    await act(async () => { releaseCount(null); await result.current.whenCounted(); });
    expect(setTotal).toHaveBeenLastCalledWith(77);
    expect(finalState(setServerState)).toEqual(STATE({ active: true, hasNextPage: true }));
    // and the page was fetched exactly once
    expect(sent.filter(r => !String(r.query).includes('COUNT(*)'))).toHaveLength(1);
  });

  test('the count carries the budget as a server-side timeout', async () => {
    const { sent } = await load({ countBudgetMs: 1500 });
    const count = sent.find(r => String(r.query).includes('COUNT(*)'));
    expect(count.timeoutMs).toBe(1500);
    expect(sent[0].timeoutMs).toBeUndefined();
  });

  test('a cancelled count leaves the page and drops only the figure', async () => {
    const slowCountRef = { current: null as string | null };
    vi.stubGlobal('fetch', vi.fn(async (_url: string, options: any) => {
      const sentBody = JSON.parse(options.body);
      if (String(sentBody.query).includes('COUNT(*)')) {
        return { ok: false, status: 422, text: async () => '{"error":"canceling statement due to statement timeout"}' };
      }
      return { ok: true, json: async () => ({ rows: rowList(26) }) };
    }));
    const setError = vi.fn();
    const setServerState = vi.fn();
    const setRowData = vi.fn();
    const { result } = renderHook(() =>
      useTableData({
        component: { dataset: 'd', properties: { query: 'SELECT * FROM t' } } as any,
        editMode: false,
        applyFiltersToQuery: (q: string) => q,
        buildQueryWithVisibleColumns: (q: string) => q,
        requiredFiltersSatisfied: () => ({ ok: true }),
        setRowData,
        setError,
        setLoading: vi.fn(),
        loadingRef: { current: false },
        setColumnDataTypes: vi.fn(),
        serverPagination: {
          enabled: true, page: 0, pageSize: 25, sort: [], filterModel: null,
          columnType: () => 'number', setTotal: vi.fn(), setPage: vi.fn(), setServerState,
          lastBaseQueryRef: { current: null }, countBudgetMs: 1000,
          slowCountRef, countMode: CountMode.EXACT
        }
      })
    );
    await act(async () => { await result.current.loadData(); await result.current.whenCounted(); });
    expect(setRowData).toHaveBeenCalledWith(rowList(25));
    expect(setError).not.toHaveBeenCalledWith(expect.stringContaining('timeout'));
    expect(finalState(setServerState)).toEqual(STATE({ active: true, hasNextPage: true, countSkipped: true }));
    expect(slowCountRef.current).toBe('SELECT * FROM t');
  });
});

describe('a capped count', () => {
  test('stops after cap + 1 rows', async () => {
    const { sent } = await load({ countMode: CountMode.CAPPED, countCap: 10000 });
    const count = sent.find(r => String(r.query).includes('COUNT(*)'));
    expect(count.query).toContain('SELECT 1 FROM (');
    expect(count.query).toContain('LIMIT 10001');
    expect(count.query).toMatch(/^SELECT COUNT\(\*\) AS __total FROM \(/);
  });

  test('keeps the filter inside the capped count', async () => {
    const { sent } = await load({
      countMode: CountMode.CAPPED, countCap: 50,
      filterModel: { amount: { filterType: 'number', type: 'equals', filter: 230 } }
    });
    const count = sent.find(r => String(r.query).includes('COUNT(*)'));
    expect(count.query).toContain('WHERE ("amount" = ?) LIMIT 51');
    expect(count.params).toEqual([230]);
  });

  test('above the cap the pager gets "more than"', async () => {
    const { setTotal, serverState } = await load({
      countMode: CountMode.CAPPED, countCap: 100,
      responses: [{ rows: rowList(26) }, { rows: [{ __total: 101 }] }]
    });
    expect(setTotal).toHaveBeenLastCalledWith(100);
    expect(serverState()).toEqual(STATE({ active: true, hasNextPage: true, totalCapped: true }));
  });

  test('below the cap it is the exact figure', async () => {
    const { setTotal, serverState } = await load({
      countMode: CountMode.CAPPED, countCap: 100,
      responses: [{ rows: rowList(26) }, { rows: [{ __total: 60 }] }]
    });
    expect(setTotal).toHaveBeenLastCalledWith(60);
    expect(serverState().totalCapped).toBe(false);
  });

  test('"off" sends no count at all', async () => {
    const { sent, serverState } = await load({ countMode: CountMode.OFF });
    expect(sent).toHaveLength(1);
    expect(serverState()).toEqual(STATE({ active: true, countSkipped: true }));
  });
});
