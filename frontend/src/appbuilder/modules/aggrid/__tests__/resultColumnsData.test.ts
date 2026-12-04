import { act, renderHook } from '@testing-library/react';
import { useTableData, ServerPaginationParams } from '../hooks/useTableData';
import { CountMode } from '../utils/serverMode';

const namedStore = vi.hoisted(() => ({ current: null as any }));
vi.mock('../../../store', () => ({
  useAppBuilderStore: { getState: () => namedStore.current || { pageQueries: {} } }
}));
vi.mock('../../../utils/backend', () => ({
  getBackendUrl: () => 'http://backend.test',
  getAuthHeaders: () => ({ 'Content-Type': 'application/json' })
}));

const paging = (overrides: Partial<ServerPaginationParams> = {}): ServerPaginationParams => ({
  enabled: true, page: 0, pageSize: 2, sort: [], filterModel: null,
  columnType: () => 'number', setTotal: vi.fn(), setPage: vi.fn(),
  setServerState: vi.fn(), lastBaseQueryRef: { current: null },
  countBudgetMs: 10000, slowCountRef: { current: null }, countMode: CountMode.EXACT,
  ...overrides
});

const deferred = () => {
  let resolve!: (value: any) => void;
  const promise = new Promise<any>(done => { resolve = done; });
  return { promise, resolve };
};

const setup = (responses: any[], options: {
  component?: any;
  serverPagination?: ServerPaginationParams;
} = {}) => {
  const fetch = vi.fn(async (_url: string, _options?: unknown) => {
    const next = await responses.shift();
    return next?.ok === false ? next : { ok: true, json: async () => next };
  });
  vi.stubGlobal('fetch', fetch);
  const onColumnsLoaded = vi.fn();
  const setRowData = vi.fn();
  const setError = vi.fn();
  const params = {
    component: options.component || {
      id: 'result-grid', dataset: 'fixture',
      properties: { query: 'SELECT * FROM fixture', columnConfigs: JSON.stringify({ id: { field: 'id' } }) }
    },
    editMode: false, applyFiltersToQuery: (q: string) => q,
    buildQueryWithVisibleColumns: (q: string) => q,
    requiredFiltersSatisfied: () => ({ ok: true }),
    setRowData, setError, setLoading: vi.fn(), loadingRef: { current: false },
    setColumnDataTypes: vi.fn(), onColumnsLoaded,
    serverPagination: options.serverPagination
  };
  const hook = renderHook(() => useTableData(params));
  const load = async () => { await act(async () => { await hook.result.current.loadData(); }); };
  const counted = async () => { await act(async () => { await hook.result.current.whenCounted(); }); };
  return { ...hook, load, counted, fetch, onColumnsLoaded, setRowData, setError, params };
};

afterEach(() => { namedStore.current = null; delete (window as any).capiscoSelectedRow; vi.unstubAllGlobals(); });

it('delegates section remount snapshot reuse to the page layer without changing explicit reloads', async () => {
  const row={request_id:'synthetic-original'};
  const runPageQuery=vi.fn(async()=>[row]);
  namedStore.current={pageQueries:{history:{name:'history',reuseOnSameSqlFilters:true}},runPageQuery,
    getQueryState:()=>({data:[row],lastRun:'synthetic-previous-read',truncated:false})};
  const loader=setup([],{component:{id:'history-table',properties:{queryName:'history'}}});
  await act(async()=>{await loader.result.current.loadData({reuseNamedSnapshot:true});});
  expect(runPageQuery).toHaveBeenLastCalledWith('history',{reuseSnapshot:true});
  expect(loader.setRowData).toHaveBeenLastCalledWith([row]);
  await loader.load();
  expect(runPageQuery).toHaveBeenLastCalledWith('history');
  expect(loader.fetch).not.toHaveBeenCalled();
});

it('publishes the full loaded schema with sparse formatting config and no discovery query', async () => {
  const columns = ['id', 'tenantid', 'eventkey', 'importancemax', 'CaseNo', 'amount', 'currency', 'timestamp', 'CustomerName'];
  const loader = setup([{ rows: [{ id: 1 }], columns }]);
  await loader.load();
  expect(loader.onColumnsLoaded).toHaveBeenCalledExactlyOnceWith(columns);
  expect(loader.fetch).toHaveBeenCalledTimes(1);
  expect(loader.setRowData).toHaveBeenCalledWith([{ id: 1 }]);
});

it('preserves aliases and order from object metadata even with zero rows', async () => {
  const loader = setup([{ rows: [], columns: [{ name: 'Priority Score' }, { name: 'TenantID' }, { name: 'event_key' }] }]);
  await loader.load();
  expect(loader.onColumnsLoaded).toHaveBeenCalledExactlyOnceWith(['Priority Score', 'TenantID', 'event_key']);
  expect(loader.setRowData).toHaveBeenCalledWith([]);
  expect(loader.fetch).toHaveBeenCalledTimes(1);
});

it('uses exact first-row keys when result metadata is absent', async () => {
  const row = { 'Priority.Score': 0, TenantID: 57, 'Original Alias': null };
  const loader = setup([{ rows: [row] }]);
  await loader.load();
  expect(loader.onColumnsLoaded).toHaveBeenCalledExactlyOnceWith(Object.keys(row));
});

it('reads an external data source through the backend and keeps its column metadata', async () => {
  const loader = setup([[{ id: 5, externalDatabaseName: 'fixture-service' }], { rows: [], columns: ['Customer ID', 'PriorityScore'], rowCount: 0 }], {
    component: { id: 'remote', dataSource: 'fixture-service', properties: { query: 'SELECT customer AS "Customer ID", score AS "PriorityScore" FROM fixture' } }
  });
  await loader.load();
  expect(loader.onColumnsLoaded).toHaveBeenCalledExactlyOnceWith(['Customer ID', 'PriorityScore']);
  expect(loader.fetch.mock.calls[0][0]).toBe('http://backend.test/api/datasources');
  expect(loader.fetch.mock.calls[1][0]).toBe('http://backend.test/api/workbench/5/query');
  expect(loader.fetch).toHaveBeenCalledTimes(2);
});

it('falls back to first-row keys of an external data source when columns are unavailable', async () => {
  const loader = setup([[{ id: 5, externalDatabaseName: 'fixture-service' }], { rows: [{ REF: 'synthetic', score: 0 }] }], {
    component: { dataSource: 'fixture-service', properties: { query: 'SELECT * FROM fixture' } }
  });
  await loader.load();
  expect(loader.onColumnsLoaded).toHaveBeenCalledExactlyOnceWith(['REF', 'score']);
});

it('does not replace known columns with an invented schema for an empty untyped response', async () => {
  const loader = setup([{ rows: [] }]);
  await loader.load();
  expect(loader.onColumnsLoaded).not.toHaveBeenCalled();
});

it('publishes page schema immediately and never publishes delayed COUNT metadata', async () => {
  let resolveCount!: (value: any) => void;
  const count = new Promise(resolve => { resolveCount = resolve; });
  const sp = paging();
  const loader = setup([
    { rows: [{ MixedAlias: 'row' }], columns: ['MixedAlias', 'Priority Score'] }, count
  ], { serverPagination: sp });
  await loader.load();
  expect(loader.onColumnsLoaded).toHaveBeenCalledExactlyOnceWith(['MixedAlias', 'Priority Score']);
  expect(loader.fetch).toHaveBeenCalledTimes(2);
  resolveCount({ rows: [{ __total: 10 }], columns: [{ name: '__total' }] });
  await loader.counted();
  expect(loader.onColumnsLoaded).toHaveBeenCalledExactlyOnceWith(['MixedAlias', 'Priority Score']);
  expect(sp.setTotal).toHaveBeenLastCalledWith(10);
});

it('preserves an empty page schema without substituting its COUNT column', async () => {
  const loader = setup([
    { rows: [], columns: ['TenantID', 'EmptyAlias'] },
    { rows: [{ __total: 0 }], columns: ['__total'] }
  ], { serverPagination: paging() });
  await loader.load(); await loader.counted();
  expect(loader.onColumnsLoaded).toHaveBeenCalledExactlyOnceWith(['TenantID', 'EmptyAlias']);
});

it('only publishes data-result schemas when an asynchronous multi-source count selects browser fallback', async () => {
  const fallbackRows = [{ OriginalAlias: 'all', tenantid: 57 }];
  const loader = setup([
    { rows: [{ PageAlias: 1 }], columns: ['PageAlias'] },
    { rows: [{ __total: 1 }, { __total: 2 }], columns: ['__total'] },
    { rows: fallbackRows, columns: [{ name: 'OriginalAlias' }, { name: 'tenantid' }] }
  ], { serverPagination: paging() });
  await loader.load(); await loader.counted();
  expect(loader.onColumnsLoaded.mock.calls).toEqual([[['PageAlias']], [['OriginalAlias', 'tenantid']]]);
  expect(loader.setRowData).toHaveBeenLastCalledWith(fallbackRows);
  expect(loader.fetch).toHaveBeenCalledTimes(3);
});

it('uses only the selected browser result after the server rejects paging', async () => {
  const loader = setup([
    { ok: false, status: 400, text: async () => 'Paging unsupported' },
    { rows: [], columns: [{ name: 'FallbackAlias' }] }
  ], { serverPagination: paging() });
  await loader.load();
  expect(loader.onColumnsLoaded).toHaveBeenCalledExactlyOnceWith(['FallbackAlias']);
  expect(loader.fetch).toHaveBeenCalledTimes(2);
  expect(loader.setError).toHaveBeenLastCalledWith(null);
});

it('publishes the loaded browser schema when a column filter cannot be translated', async () => {
  const loader = setup([{ rows: [], columns: ['OriginalAlias', 'Amount'] }], {
    serverPagination: paging({ filterModel: { Amount: { filterType: 'number', type: 'unsupported', filter: 1 } } })
  });
  await loader.load();
  expect(loader.onColumnsLoaded).toHaveBeenCalledExactlyOnceWith(['OriginalAlias', 'Amount']);
  expect(loader.fetch).toHaveBeenCalledTimes(1);
});

it('takes named-query columns from the actual stored rows rather than configuration or stale return values', async () => {
  const rows = [{ 'Current Alias': 'synthetic', TenantID: 57 }];
  const runPageQuery = vi.fn(async () => [{ stale: true }]);
  namedStore.current = {
    pageQueries: { fixture: {} }, runPageQuery,
    getQueryState: () => ({ data: rows, error: null })
  };
  const loader = setup([], {
    component: { properties: { queryName: 'fixture', columnConfigs: '{"stale":{}}' } }
  });
  await loader.load();
  expect(loader.onColumnsLoaded).toHaveBeenCalledExactlyOnceWith(['Current Alias', 'TenantID']);
  expect(loader.setRowData).toHaveBeenCalledWith(rows);
  expect(runPageQuery).toHaveBeenCalledExactlyOnceWith('fixture');
  expect(loader.fetch).not.toHaveBeenCalled();
});

it('does not invent columns for an empty named-query result', async () => {
  namedStore.current = {
    pageQueries: { fixture: {} }, runPageQuery: vi.fn(async () => []),
    getQueryState: () => ({ data: [], error: null })
  };
  const loader = setup([], { component: { properties: { queryName: 'fixture' } } });
  await loader.load();
  expect(loader.onColumnsLoaded).not.toHaveBeenCalled();
  expect(loader.fetch).not.toHaveBeenCalled();
});

it('discards a late query response including schema and types, then allows the new query to load', async () => {
  const old = deferred();
  const loader = setup([old.promise, { rows: [{ CurrentAlias: 2 }], columns: ['CurrentAlias'] }]);
  let pending!: Promise<void>;
  act(() => { pending = loader.result.current.loadData(); });
  loader.params.component = { ...loader.params.component, properties: { query: 'SELECT current AS "CurrentAlias" FROM fixture' } };
  loader.rerender();
  await act(async () => { old.resolve({ rows: [{ OldAlias: 1 }], columns: ['OldAlias'] }); await pending; });
  expect(loader.setRowData).not.toHaveBeenCalled();
  expect(loader.onColumnsLoaded).not.toHaveBeenCalled();
  expect(loader.params.setColumnDataTypes).not.toHaveBeenCalled();
  expect(loader.params.loadingRef.current).toBe(false);
  await loader.load();
  expect(loader.onColumnsLoaded).toHaveBeenCalledExactlyOnceWith(['CurrentAlias']);
  expect(loader.setRowData).toHaveBeenCalledExactlyOnceWith([{ CurrentAlias: 2 }]);
  expect(loader.fetch).toHaveBeenCalledTimes(2);
});

it('also discards late rows when only the dataset changes', async () => {
  const old = deferred();
  const loader = setup([old.promise]);
  let pending!: Promise<void>;
  act(() => { pending = loader.result.current.loadData(); });
  loader.params.component = { ...loader.params.component, dataset: 'different-fixture' };
  loader.rerender();
  await act(async () => { old.resolve({ rows: [{ WrongSource: 1 }] }); await pending; });
  expect(loader.onColumnsLoaded).not.toHaveBeenCalled();
  expect(loader.setRowData).not.toHaveBeenCalled();
});

it('discards a late named-query response after switching the query name', async () => {
  const old = deferred();
  namedStore.current = {
    pageQueries: { old: {}, current: {} }, runPageQuery: vi.fn(() => old.promise),
    getQueryState: () => ({ data: [{ OldAlias: 1 }], error: null })
  };
  const loader = setup([], { component: { properties: { queryName: 'old' } } });
  let pending!: Promise<void>;
  act(() => { pending = loader.result.current.loadData(); });
  loader.params.component = { properties: { queryName: 'current' } };
  loader.rerender();
  await act(async () => { old.resolve([{ OldAlias: 1 }]); await pending; });
  expect(loader.onColumnsLoaded).not.toHaveBeenCalled();
  expect(loader.setRowData).not.toHaveBeenCalled();
  expect(loader.fetch).not.toHaveBeenCalled();
});

it('ignores a stale multi-source count without starting a fallback request', async () => {
  const oldCount = deferred();
  const loader = setup([
    { rows: [{ OldAlias: 1 }] }, oldCount.promise,
    { rows: [{ CurrentAlias: 2 }] }, { rows: [{ __total: 2 }] }
  ], { serverPagination: paging() });
  await loader.load();
  const countedOld = loader.result.current.whenCounted();
  loader.params.component = { ...loader.params.component, properties: { query: 'SELECT current FROM fixture' } };
  loader.rerender();
  await loader.load(); await loader.counted();
  await act(async () => { oldCount.resolve({ rows: [{ __total: 1 }, { __total: 2 }], columns: ['__total'] }); await countedOld; });
  expect(loader.onColumnsLoaded.mock.calls).toEqual([[['OldAlias']], [['CurrentAlias']]]);
  expect(loader.setRowData).toHaveBeenLastCalledWith([{ CurrentAlias: 2 }]);
  expect(loader.fetch).toHaveBeenCalledTimes(4);
});

it('discards a late count fallback after a newer data result has been displayed', async () => {
  const oldFallback = deferred();
  const loader = setup([
    { rows: [{ OldPage: 1 }] }, { rows: [{ __total: 1 }, { __total: 2 }] }, oldFallback.promise,
    { rows: [{ CurrentAlias: 2 }] }, { rows: [{ __total: 2 }] }
  ], { serverPagination: paging() });
  await loader.load();
  const countedOld = loader.result.current.whenCounted();
  expect(loader.fetch).toHaveBeenCalledTimes(3);
  loader.params.component = { ...loader.params.component, properties: { query: 'SELECT current FROM fixture' } };
  loader.rerender();
  await loader.load(); await loader.counted();
  await act(async () => { oldFallback.resolve({ rows: [{ OldFallback: 3 }], columns: ['OldFallback'] }); await countedOld; });
  expect(loader.onColumnsLoaded.mock.calls).toEqual([[['OldPage']], [['CurrentAlias']]]);
  expect(loader.setRowData).toHaveBeenLastCalledWith([{ CurrentAlias: 2 }]);
  expect(loader.params.setColumnDataTypes).toHaveBeenCalledTimes(2);
  expect(loader.fetch).toHaveBeenCalledTimes(5);
});

it('invalidates a pending page after a real server-filter change without starting an old COUNT', async () => {
  const old = deferred();
  const sp = paging();
  const loader = setup([old.promise], { serverPagination: sp });
  let pending!: Promise<void>;
  act(() => { pending = loader.result.current.loadData(); });
  sp.filterModel = { amount: { filterType: 'number', type: 'equals', filter: 10 } };
  loader.rerender();
  await act(async () => { old.resolve({ rows: [{ WrongFilter: 1 }] }); await pending; });
  expect(loader.onColumnsLoaded).not.toHaveBeenCalled();
  expect(loader.setRowData).not.toHaveBeenCalled();
  expect(loader.fetch).toHaveBeenCalledTimes(1);
});

it('does not invalidate a pending count because equivalent callback objects were recreated', async () => {
  const count = deferred();
  const sp = paging();
  const loader = setup([{ rows: [{ CurrentAlias: 1 }] }, count.promise], { serverPagination: sp });
  await loader.load();
  loader.params.applyFiltersToQuery = q => q;
  loader.params.buildQueryWithVisibleColumns = q => q;
  sp.sort = [];
  loader.rerender();
  count.resolve({ rows: [{ __total: 3 }] });
  await loader.counted();
  expect(sp.setTotal).toHaveBeenLastCalledWith(3);
  expect(loader.onColumnsLoaded).toHaveBeenCalledExactlyOnceWith(['CurrentAlias']);
  expect(loader.fetch).toHaveBeenCalledTimes(2);
});

it('counts a new dataset separately even when SQL and filter text match a previously counted source', async () => {
  const sp = paging();
  const loader = setup([
    { rows: [{ SourceA: 1 }] }, { rows: [{ __total: 7 }] },
    { rows: [{ SourceB: 2 }] }, { rows: [{ __total: 13 }] }
  ], { serverPagination: sp });
  await loader.load(); await loader.counted();
  expect(sp.setTotal).toHaveBeenLastCalledWith(7);
  loader.params.component = { ...loader.params.component, dataset: 'source-b' };
  loader.rerender();
  await loader.load(); await loader.counted();
  expect(sp.setTotal).toHaveBeenLastCalledWith(13);
  expect(loader.onColumnsLoaded).toHaveBeenLastCalledWith(['SourceB']);
  expect(loader.fetch).toHaveBeenCalledTimes(4);
});

it('does not inherit a slow-count suppression from another dataset with identical SQL', async () => {
  const sp = paging();
  const loader = setup([
    { rows: [{ SourceA: 1 }] }, { ok: false, status: 500, text: async () => 'COUNT timed out' },
    { rows: [{ SourceB: 2 }] }, { rows: [{ __total: 13 }] }
  ], { serverPagination: sp });
  await loader.load(); await loader.counted();
  expect(sp.slowCountRef.current).toBe('SELECT * FROM fixture');
  loader.params.component = { ...loader.params.component, dataset: 'source-b' };
  loader.rerender();
  await loader.load(); await loader.counted();
  expect(sp.setTotal).toHaveBeenLastCalledWith(13);
  expect(sp.slowCountRef.current).toBeNull();
  expect(loader.fetch).toHaveBeenCalledTimes(4);
});

it('captures selection placeholders at invocation before the loading-state rerender', async () => {
  (window as any).capiscoSelectedRow = { id: 'old-selection' };
  const response = deferred();
  const loader = setup([response.promise], {
    component: { dataset: 'fixture', properties: { query: "SELECT * FROM fixture WHERE id = '${id}'" } }
  });
  (window as any).capiscoSelectedRow = { id: 'current-selection' };
  let pending!: Promise<void>;
  act(() => { pending = loader.result.current.loadData(); });
  loader.rerender();
  await act(async () => { response.resolve({ rows: [{ CurrentAlias: 2 }] }); await pending; });
  expect(loader.onColumnsLoaded).toHaveBeenCalledExactlyOnceWith(['CurrentAlias']);
  expect(loader.setRowData).toHaveBeenCalledExactlyOnceWith([{ CurrentAlias: 2 }]);
  expect(loader.fetch).toHaveBeenCalledTimes(1);
});
