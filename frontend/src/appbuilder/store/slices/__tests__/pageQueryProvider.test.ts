import { act } from '@testing-library/react';
import { useAppBuilderStore } from '../../../store';
import { deriveTriggers, formatQueryError, refreshIntervalOf, resolveProviderParams, statementOf, templateOf, triggersOf } from '../pageQuerySlice';
import type { PageQueryDef } from '../pageQuerySlice';

/** kind=provider: a server-registered data provider instead of dataset + SQL. */

const provider = (params: PageQueryDef['params'] = {}, extra: Partial<PageQueryDef> = {}): PageQueryDef => ({
  name: 'models',
  kind: 'provider',
  providerId: 'k8s.deployments',
  datasetId: '',
  sql: '',
  params,
  ...extra
});

const ok = (rows: any[], hasMore = false) => ({ ok: true, json: async () => ({ columns: rows[0] ? Object.keys(rows[0]) : [], rows, hasMore }) });

afterEach(() => {
  act(() => useAppBuilderStore.getState().resetPageQueries());
  delete (window as any).appBuilderPageFilters;
  delete (window as any).appBuilderPageId;
  vi.unstubAllGlobals();
});

describe('provider query definition helpers', () => {
  it('localizes access denials without exposing internal tenant or writer diagnostics', () => {
    for (const status of [401, 403]) {
      for (const message of ['caseSource.tenantDenied', 'This run may not write a case for tenant 68']) {
        const text = formatQueryError('caseContext', status, JSON.stringify({ error: 'Forbidden', message }), true);
        expect(text).toBe('Query "caseContext" failed: no permission for this data source.');
        expect(text).not.toContain(message);
      }
    }
  });
  it('scans the string params for placeholders and derives triggers from them', () => {
    const def = provider({ name: '${filter.model}', namespace: 'analytics', limit: 5 });
    expect(templateOf(def)).toContain('${filter.model}');
    expect(triggersOf(def)).toEqual(['filters']);
    expect(triggersOf(provider({ namespace: 'analytics' }))).toEqual([]);
    expect(deriveTriggers(templateOf(provider({ name: '${param.isvc}' })))).toEqual(['params']);
  });

  it('resolves params as plain text without SQL quoting and omits empty values', () => {
    (window as any).appBuilderPageFilters = { model: "churn-'model" };
    expect(resolveProviderParams(provider({ name: '${filter.model}', namespace: 'analytics', empty: '${filter.none}', off: null }))).toEqual({
      name: "churn-'model",
      namespace: 'analytics'
    });
  });

  it('builds a stable signature and rejects an invalid provider id', () => {
    expect(statementOf(provider({ namespace: 'analytics' }))).toBe(JSON.stringify(['provider', 'k8s.deployments', { namespace: 'analytics' }]));
    expect(() => statementOf(provider({}, { providerId: '../datasets/1' }))).toThrow(/Invalid data provider/);
  });

  it('accepts refresh intervals for any kind with a 5 s floor and none for derived queries', () => {
    expect(refreshIntervalOf(provider({}, { refreshIntervalMs: 30000 }))).toBe(30000);
    expect(refreshIntervalOf({ refreshIntervalMs: 1000 })).toBe(5000);
    expect(refreshIntervalOf({ refreshIntervalMs: undefined })).toBeNull();
    expect(refreshIntervalOf({ refreshIntervalMs: 0 })).toBeNull();
    expect(refreshIntervalOf({ refreshIntervalMs: 30000, derive: { from: 'x' } })).toBeNull();
  });

  it('shows the readable provider message instead of a generic code', () => {
    const body = JSON.stringify({ error: 'pageProvider.unavailable', message: 'The cluster is not reachable from this installation.' });
    expect(formatQueryError('models', 503, body, true)).toBe('Query "models" failed: The cluster is not reachable from this installation.');
    expect(formatQueryError('models', 404, '', true)).toMatch(/data provider not found/);
  });
});

describe('running a provider query', () => {
  it('posts the resolved params to the provider endpoint without dataset or SQL', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok([{ name: 'churn-model', status: 'READY' }]));
    vi.stubGlobal('fetch', fetchMock);
    (window as any).appBuilderPageId = 268;
    (window as any).appBuilderPageFilters = { model: 'churn-model' };
    act(() => useAppBuilderStore.getState().setPageQueries([provider({ name: '${filter.model}', namespace: 'analytics' }, { limit: 50 })]));

    const rows = await useAppBuilderStore.getState().runPageQuery('models', { force: true });

    expect(rows).toEqual([{ name: 'churn-model', status: 'READY' }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/page-providers\/k8s\.deployments\/query$/);
    expect(JSON.parse(init.body)).toEqual({ queryName: 'models', pageId: 268, params: { name: 'churn-model', namespace: 'analytics' }, limit: 50 });
    const state = useAppBuilderStore.getState().getQueryState('models');
    expect(state?.error).toBeNull();
    expect(state?.truncated).toBe(false);
  });

  it('marks a result with hasMore as truncated like SQL', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ok([{ name: 'a' }], true)));
    act(() => useAppBuilderStore.getState().setPageQueries([provider({}, { limit: 1 })]));
    await useAppBuilderStore.getState().runPageQuery('models', { force: true });
    expect(useAppBuilderStore.getState().getQueryState('models')?.truncated).toBe(true);
  });

  it('does not run without a provider and reports no error', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    act(() => useAppBuilderStore.getState().setPageQueries([provider({}, { providerId: undefined })]));
    await useAppBuilderStore.getState().runPageQuery('models', { force: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAppBuilderStore.getState().getQueryState('models')?.error).toBeNull();
  });

  it('caches identical resolved params and reruns when a filter changes', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => ok([{ n: 1 }]));
    vi.stubGlobal('fetch', fetchMock);
    (window as any).appBuilderPageFilters = { model: 'a' };
    act(() => useAppBuilderStore.getState().setPageQueries([provider({ name: '${filter.model}' }, { cacheTtlMs: 60000 })]));
    await useAppBuilderStore.getState().runPageQuery('models');
    await useAppBuilderStore.getState().runPageQuery('models');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    (window as any).appBuilderPageFilters = { model: 'b' };
    useAppBuilderStore.getState().invalidateByTrigger('filters');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).params).toEqual({ name: 'b' });
  });

  it('surfaces the provider message on failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        text: async () => JSON.stringify({ error: 'pageProvider.unavailable', message: 'Kubernetes API not configured' })
      })
    );
    act(() => useAppBuilderStore.getState().setPageQueries([provider()]));
    await useAppBuilderStore.getState().runPageQuery('models', { force: true });
    expect(useAppBuilderStore.getState().getQueryState('models')?.error).toBe('Query "models" failed: Kubernetes API not configured');
  });
});
