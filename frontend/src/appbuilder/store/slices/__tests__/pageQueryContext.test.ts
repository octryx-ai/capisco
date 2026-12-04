import { useAppBuilderStore } from '../../../store';
const response = (rows: any[], hasMore = false) => ({ ok: true, headers: { get: () => null }, json: async () => ({ rows, hasMore }) });
beforeEach(() => {
  useAppBuilderStore.getState().resetPageQueries();
  vi.stubGlobal('fetch', vi.fn());
  (window as any).appBuilderPageParams = { event_id: '7', order_tenant_id: '83' };
});
afterEach(() => vi.unstubAllGlobals());
const configure = () =>
  useAppBuilderStore.getState().setPageQueries([
    { name: 'context', datasetId: 1, sql: 'SELECT * FROM orders WHERE eventid=${param.event_id} AND tenant=${param.order_tenant_id}', limit: 2 },
    {
      name: 'child',
      datasetId: 2,
      contextQuery: 'context',
      sql: 'SELECT * FROM order_lines WHERE eventid=${eventid} AND customer=${customerid} AND tenant=${clientid}',
      limit: 100
    }
  ]);
test('waits for unique context and binds escaped source values rather than unrelated selection', async () => {
  configure();
  (window as any).capiscoSelectedRow = { eventid: 999, customerid: 'wrong', clientid: 99 };
  const fetch = vi.mocked(globalThis.fetch);
  fetch
    .mockResolvedValueOnce(response([{ eventid: 7, customerid: "cust'01", clientid: 83 }]) as any)
    .mockResolvedValueOnce(response([{ id: 'associated' }]) as any);
  const rows = await useAppBuilderStore.getState().runPageQuery('child');
  expect(rows).toEqual([{ id: 'associated' }]);
  expect(fetch).toHaveBeenCalledTimes(2);
  const sql = JSON.parse(String(fetch.mock.calls[1][1]?.body)).query;
  expect(sql).toContain("customer='cust''01'");
  expect(sql).toContain('eventid=7');
  expect(sql).not.toContain('wrong');
});
test.each([
  [[], false],
  [[{ eventid: 7 }, { eventid: 8 }], false],
  [[{ eventid: 7 }], true]
])('empty/ambiguous/truncated context never sends a child query', async (rows, hasMore) => {
  configure();
  vi.mocked(fetch).mockResolvedValueOnce(response(rows, hasMore) as any);
  expect(await useAppBuilderStore.getState().runPageQuery('child')).toEqual([]);
  expect(fetch).toHaveBeenCalledTimes(1);
});
test('failed parent and missing required source fields never send a child query', async () => {
  configure();
  vi.mocked(fetch).mockResolvedValueOnce({ ok: false, status: 403, text: async () => '' } as any);
  await useAppBuilderStore.getState().runPageQuery('child');
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(useAppBuilderStore.getState().queryStates.child.error).toMatch(/permission/);
  configure();
  vi.mocked(fetch)
    .mockReset()
    .mockResolvedValueOnce(response([{ eventid: 7, clientid: 83 }]) as any);
  await useAppBuilderStore.getState().runPageQuery('child', { force: true });
  expect(fetch).toHaveBeenCalledTimes(1);
});
test('missing and cyclic sources are rejected without network calls', async () => {
  for (const source of ['missing', 'child']) {
    useAppBuilderStore.getState().setPageQueries([{ name: 'child', datasetId: 2, sql: 'SELECT 1', contextQuery: source }]);
    await useAppBuilderStore.getState().runPageQuery('child');
    expect(useAppBuilderStore.getState().queryStates.child.error).toMatch(/context/);
  }
  expect(fetch).not.toHaveBeenCalled();
});

test('reuses the child cache for repeated reads of the same unique context', async () => {
  configure();
  vi.mocked(fetch)
    .mockResolvedValueOnce(response([{ eventid: 7, customerid: 'cust01', clientid: 83 }]) as any)
    .mockResolvedValueOnce(response([{ id: 'associated' }]) as any);
  await useAppBuilderStore.getState().runPageQuery('child');
  await useAppBuilderStore.getState().runPageQuery('child');
  expect(fetch).toHaveBeenCalledTimes(2);
});
test('navigation while awaiting a context cannot send or publish the old child', async () => {
  configure();
  let finish: any;
  vi.mocked(fetch).mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = resolve;
      }) as any
  );
  const pending = useAppBuilderStore.getState().runPageQuery('child');
  useAppBuilderStore.getState().resetPageQueries();
  finish(response([{ eventid: 7, customerid: 'cust01', clientid: 83 }]));
  await pending;
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(useAppBuilderStore.getState().pageQueries.child).toBeUndefined();
});

test('parallel page load shares context across siblings and derived consumers', async () => {
  const defs = [
    { name: 'context', datasetId: 1, sql: 'SELECT 1', limit: 2 },
    { name: 'summary', datasetId: 2, sql: 'SELECT ${id}', contextQuery: 'context' },
    { name: 'volume', datasetId: 2, sql: 'SELECT ${id} AS volume', contextQuery: 'context' },
    { name: 'trend', datasetId: 2, sql: '', derive: { from: 'volume' } },
    { name: 'movers', datasetId: 2, sql: 'SELECT ${id} AS movers', contextQuery: 'context' }
  ];
  useAppBuilderStore.getState().setPageQueries(defs);
  let finish: any;
  vi.mocked(fetch)
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = resolve;
        }) as any
    )
    .mockImplementation(async () => response([{ id: 1 }]) as any);
  const loading = useAppBuilderStore.getState().runQueriesOnLoad();
  finish(response([{ id: 1 }]));
  await loading;
  expect(
    vi
      .mocked(fetch)
      .mock.calls.map(c => JSON.parse(String(c[1]?.body)).queryName)
      .sort()
  ).toEqual(['context', 'movers', 'summary', 'volume']);
  for (const name of ['summary', 'volume', 'trend', 'movers']) expect(useAppBuilderStore.getState().queryStates[name].data).toEqual([{ id: 1 }]);
});

test('prioritized real BI bindings consume nullable all-tenant context', async () => {
  const context = {
    date_from: '2026-10-02',
    date_to: '2026-10-08',
    end_exclusive: '2026-10-09',
    previous_from: '2026-09-25',
    previous_end: '2026-10-02',
    length_days: 7,
    valid: true,
    watermark: '11.10.2026 04:00 UTC',
    cohort: '02.10.2026 – 08.10.2026',
    policy: '2026-09-27.1',
    tenant: null,
    period: '7'
  };
  useAppBuilderStore.getState().setPageQueries([
    { name: 'window', datasetId: 1, sql: 'SELECT 1', limit: 2, priority: 100 },
    {
      name: 'summary',
      datasetId: 1,
      sql: "SELECT '${watermark}', '${cohort}', '${policy}' WHERE CAST('${valid}' AS boolean) AND NULLIF('${tenant}','') IS NULL",
      contextQuery: 'window',
      priority: 10
    },
    { name: 'volume', datasetId: 1, sql: "SELECT '${date_from}', '${length_days}', '${previous_from}'", contextQuery: 'window' },
    { name: 'ordertrend', datasetId: 1, sql: '', derive: { from: 'volume' } },
    { name: 'movers', datasetId: 1, sql: "SELECT '${date_from}', '${date_to}', '${tenant}', '${period}'", contextQuery: 'window' }
  ]);
  vi.mocked(fetch).mockImplementation(
    async (_url, opts) => response(JSON.parse(String(opts?.body)).queryName === 'window' ? [context] : [{ value: 1 }]) as any
  );
  await useAppBuilderStore.getState().runQueriesOnLoad();
  expect(
    vi
      .mocked(fetch)
      .mock.calls.map(c => JSON.parse(String(c[1]?.body)).queryName)
      .sort()
  ).toEqual(['movers', 'summary', 'volume', 'window']);
});
