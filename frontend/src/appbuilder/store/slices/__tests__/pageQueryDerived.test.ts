import { useAppBuilderStore } from '../../../store';
import { deriveQueryState } from '../pageQuerySlice';
const store = () => useAppBuilderStore.getState();
const defs = () => [
  { name: 'source', datasetId: 7, sql: 'SELECT aggregate' },
  { name: 'kpi', datasetId: 7, sql: '', derive: { from: 'source', where: { kind: 'kpi' }, columns: { value: 'amount' } } },
  { name: 'rows', datasetId: 7, sql: '', limit: 2, derive: { from: 'source', where: { kind: 'row' } } }
];
beforeEach(() => {
  store().resetPageQueries();
  store().setSettings({});
});
afterEach(() => {
  store().resetPageQueries();
  vi.unstubAllGlobals();
});
it('one request feeds multiple derived widgets with exact projection and independent limits', async () => {
  const fetcher = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      rows: [
        { kind: 'kpi', amount: 42 },
        { kind: 'row', id: 1 },
        { kind: 'row', id: 2 },
        { kind: 'row', id: 3 }
      ],
      hasMore: false
    })
  });
  vi.stubGlobal('fetch', fetcher);
  store().setPageQueries(defs());
  await store().runQueriesOnLoad();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(store().getQueryState('kpi')?.data).toEqual([{ value: 42 }]);
  expect(store().getQueryState('rows')?.data).toHaveLength(2);
  expect(store().getQueryState('rows')?.truncated).toBe(true);
  expect(store().getQueryState('kpi')?.truncated).toBe(false);
});
it('publishes loading and shared errors while an unrelated request can finish', async () => {
  let finish: (v: any) => void;
  const fetcher = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = resolve;
        })
    )
    .mockResolvedValue({ ok: true, json: async () => ({ rows: [{ value: 'ready' }], hasMore: false }) });
  vi.stubGlobal('fetch', fetcher);
  store().setPageQueries([...defs(), { name: 'independent', datasetId: 7, sql: 'SELECT independent' }]);
  const all = store().runQueriesOnLoad();
  expect(store().getQueryState('kpi')?.isLoading).toBe(true);
  expect(store().getQueryState('rows')?.isLoading).toBe(true);
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  expect(store().getQueryState('independent')?.data).toEqual([{ value: 'ready' }]);
  finish!({ ok: false, status: 403, text: async () => '' });
  await all;
  expect(store().getQueryState('kpi')?.error).toMatch(/permission/);
  expect(store().getQueryState('kpi')?.isLoading).toBe(false);
});
it('fails closed on missing sources and dependency cycles without network requests', async () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  store().setPageQueries([
    { name: 'missing', datasetId: 7, sql: '', derive: { from: 'absent' } },
    { name: 'a', datasetId: 7, sql: '', derive: { from: 'b' } },
    { name: 'b', datasetId: 7, sql: '', derive: { from: 'a' } }
  ]);
  await store().runQueriesOnLoad();
  expect(fetcher).not.toHaveBeenCalled();
  expect(store().getQueryState('missing')?.error).toMatch(/missing/i);
  expect(store().getQueryState('a')?.error).toMatch(/cyclic/i);
});
it('derived chains retain incompleteness from the source and distinguish empty data', async () => {
  const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ rows: [{ kind: 'row', id: 1 }], hasMore: true }) });
  vi.stubGlobal('fetch', fetcher);
  store().setPageQueries([...defs(), { name: 'empty', datasetId: 7, sql: '', derive: { from: 'kpi', where: { value: 99 } } }]);
  await store().runQueriesOnLoad();
  expect(store().getQueryState('rows')?.truncated).toBe(true);
  expect(store().getQueryState('empty')?.data).toEqual([]);
  expect(store().getQueryState('empty')?.error).toBeNull();
  expect(store().getQueryState('empty')?.truncated).toBe(true);
});
it('late obsolete replies never overwrite derived data after source definition changes', async () => {
  let finish: (v: any) => void;
  const fetcher = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = resolve;
        })
    )
    .mockResolvedValue({ ok: true, json: async () => ({ rows: [{ kind: 'kpi', amount: 99 }], hasMore: false }) });
  vi.stubGlobal('fetch', fetcher);
  store().setPageQueries(defs());
  const old = store().runQueriesOnLoad();
  store().setPageQueries(defs().map(d => (d.name === 'source' ? { ...d, sql: 'SELECT new' } : d)));
  await store().runQueriesOnLoad();
  finish!({ ok: true, json: async () => ({ rows: [{ kind: 'kpi', amount: 1 }], hasMore: false }) });
  await old;
  expect(store().getQueryState('kpi')?.data).toEqual([{ value: 99 }]);
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it('uses literal field matches and an explicit safe column mapping', () => {
  const def = { name: 'literal', datasetId: 7, sql: '', derive: { from: 'source', where: { kind: 'x' }, columns: { value: 'n' } } };
  const parent = { data: [{ kind: 'x', n: 0 }, { kind: 1, n: 9 }, null], isLoading: false, error: null, lastRun: null, truncated: false };
  expect(deriveQueryState(def, parent).data).toEqual([{ value: 0 }]);
  expect(parent.data).toHaveLength(3);
});

it('late widgets reuse the completed source beyond SQL TTL; explicit refresh still runs', async () => {
  const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ rows: [{ kind: 'kpi', amount: 42 }], hasMore: false }) });
  vi.stubGlobal('fetch', fetcher);
  store().setPageQueries(defs());
  await store().runQueriesOnLoad();
  const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 10000);
  try {
    const snapshot = store().getQueryState('kpi');
    await store().runPageQuery('kpi');
    expect(store().getQueryState('kpi')).toBe(snapshot);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await store().runPageQuery('kpi', { force: true });
    expect(fetcher).toHaveBeenCalledTimes(2);
  } finally {
    clock.mockRestore();
  }
});
