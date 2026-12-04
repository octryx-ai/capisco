import { act, cleanup, renderHook } from '@testing-library/react';
import { useAppBuilderStore } from '../../../store';
import { statementOf, triggersOf } from '../pageQuerySlice';
import type { PageQueryDef } from '../pageQuerySlice';
import { usePageDataBridge, usePageQuery } from '../../../hooks/usePageData';
import { resolveChartValues } from '../../../chartquery/chartQueryBindings';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: any) => o?.defaultValue || key }) }));

/** kind=chart: a chart description instead of SQL, run by name in the viewer, as preview in the editor. */

const chart = {
  version: 1 as const,
  metrics: [{ id: 'cancellations', metric: 'cancellations' }],
  x: { column: 'created_at', grain: 'day' as const },
  filters: [{ column: 'tenant_alias', op: 'in' as const, param: 'tenant' }],
  time: { range: 'last 30 days', param: 'period' }
};
const def = (extra: Partial<PageQueryDef> = {}): PageQueryDef => ({
  name: 'chartCancellations',
  kind: 'chart',
  datasetId: '45',
  sql: '',
  chart,
  params: { tenant: '${filter.tenant}', period: '${filter.period}' },
  ...extra
});
const answer = (rows: any[], extra: Record<string, unknown> = {}) => ({
  ok: true,
  headers: { get: () => null },
  json: async () => ({
    columns: [
      { name: 'created_at', role: 'x', type: 'time', grain: 'day' },
      { name: 'cancellations', role: 'metric', label: 'Cancellations' }
    ],
    rows,
    rowCount: rows.length,
    truncated: false,
    executionTimeMs: 12,
    range: { from: '2026-10-06T00:00:00', to: '2026-11-04T21:15:00' },
    ...extra
  })
});
const chartCalls = (mock: any) => mock.mock.calls.filter((c: any[]) => /\/chart/.test(String(c[0])));

beforeEach(() => {
  (window as any).appBuilderPageId = 7;
});
afterEach(() => {
  cleanup();
  act(() => useAppBuilderStore.getState().resetPageQueries());
  delete (window as any).appBuilderPageFilters;
  delete (window as any).appBuilderPageId;
  delete (window as any).appBuilderRegistered;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('chart query values and triggers', () => {
  it('keeps a multi-select filter as a list, leaves empty values out, derives the filter trigger', () => {
    (window as any).appBuilderPageFilters = { tenant: ['Acme', 'Contoso'], period: '' };
    expect(resolveChartValues(def().params)).toEqual({ tenant: ['Acme', 'Contoso'] });
    expect(triggersOf(def())).toEqual(['filters']);
    expect(triggersOf(def({ params: { m: '${customer}' } }))).toEqual(['selection']);
  });

  it('signs a viewer request by name + values, an editor request by the draft description', () => {
    (window as any).appBuilderPageFilters = { tenant: 'Acme' };
    expect(statementOf(def())).toBe(JSON.stringify(['chart', '45', chart, { tenant: 'Acme' }]));
    (window as any).appBuilderRegistered = true;
    expect(statementOf(def())).toBe(JSON.stringify(['chart', 'chartCancellations', { tenant: 'Acme' }]));
  });
});

describe('chart query data path', () => {
  it('editor: runs the draft through /chart/preview; rows feed widgets like SQL rows, the columns come along', async () => {
    (window as any).appBuilderPageFilters = { tenant: ['Acme'], period: 'last 7 days' };
    const fetchMock = vi.fn(async () => answer([{ created_at: '2026-11-01T00:00:00', cancellations: 182 }]));
    vi.stubGlobal('fetch', fetchMock);
    act(() => useAppBuilderStore.getState().setPageQueries([def()]));
    const rows = await act(() => useAppBuilderStore.getState().runPageQuery('chartCancellations', { force: true }));
    expect(rows).toEqual([{ created_at: '2026-11-01T00:00:00', cancellations: 182 }]);
    const [url, init] = chartCalls(fetchMock)[0];
    expect(String(url)).toMatch(/\/api\/appbuilder\/v2\/chart\/preview$/);
    expect(JSON.parse(init.body)).toEqual({ datasetId: 45, chart, values: { tenant: ['Acme'], period: 'last 7 days' }, pageId: 7 });
    const state = useAppBuilderStore.getState().queryStates.chartCancellations;
    expect(state.error).toBeNull();
    expect(state.chart?.columns.map(c => c.role)).toEqual(['x', 'metric']);
    expect(state.truncated).toBe(false);
  });

  it('viewer: names the published query and sends only the page values, never the description', async () => {
    (window as any).appBuilderRegistered = true;
    (window as any).appBuilderPageFilters = { tenant: 'Acme' };
    const fetchMock = vi.fn(async () => answer([], { truncated: true }));
    vi.stubGlobal('fetch', fetchMock);
    act(() => useAppBuilderStore.getState().setPageQueries([def()]));
    await act(() => useAppBuilderStore.getState().runPageQuery('chartCancellations', { force: true }));
    const [url, init] = chartCalls(fetchMock)[0];
    expect(String(url)).toMatch(/\/api\/appbuilder\/v2\/pages\/7\/chart$/);
    expect(JSON.parse(init.body)).toEqual({ query: 'chartCancellations', values: { tenant: 'Acme' } });
    expect(useAppBuilderStore.getState().queryStates.chartCancellations.truncated).toBe(true);
  });

  it('shows the server reason of a refused description', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 400, text: async () => JSON.stringify({ error: "'sum' on personal field 'customer_email' - only count" }) }))
    );
    act(() => useAppBuilderStore.getState().setPageQueries([def()]));
    await act(() => useAppBuilderStore.getState().runPageQuery('chartCancellations', { force: true }));
    expect(useAppBuilderStore.getState().queryStates.chartCancellations.error).toMatch(/only count/);
  });

  it('a draft without metrics or dataset sends nothing', async () => {
    const fetchMock = vi.fn(async () => answer([]));
    vi.stubGlobal('fetch', fetchMock);
    act(() => useAppBuilderStore.getState().setPageQueries([def({ name: 'a', chart: { version: 1, metrics: [] } }), def({ name: 'b', datasetId: '' })]));
    await act(() => useAppBuilderStore.getState().runPageQuery('a', { force: true }));
    await act(() => useAppBuilderStore.getState().runPageQuery('b', { force: true }));
    expect(chartCalls(fetchMock)).toHaveLength(0);
    expect(useAppBuilderStore.getState().queryStates.b.error).toMatch(/no dataset/);
  });

  it('reruns on a page filter change and on the live interval the viewer picks (refreshFrom)', async () => {
    vi.useFakeTimers();
    (window as any).appBuilderRegistered = true;
    (window as any).appBuilderPageFilters = { tenant: 'Acme', live: 'off' };
    const fetchMock = vi.fn(async () => answer([{ created_at: '2026-11-01T00:00:00', cancellations: 1 }]));
    vi.stubGlobal('fetch', fetchMock);
    const defs = [def({ refreshFrom: 'live' })];
    renderHook(() => usePageDataBridge(defs));
    const widget = renderHook(() => usePageQuery('chartCancellations'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(chartCalls(fetchMock)).toHaveLength(1);
    expect(widget.result.current.data).toEqual([{ created_at: '2026-11-01T00:00:00', cancellations: 1 }]);
    // the widget gets the column description (labels, formats) of the answer
    expect(widget.result.current.chart?.columns.find(c => c.name === 'cancellations')?.label).toBe('Cancellations');

    await act(async () => {
      (window as any).appBuilderPageFilters = { tenant: 'Contoso', live: 'off' };
      document.dispatchEvent(new CustomEvent('appbuilder-filters-changed', { detail: {} }));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(chartCalls(fetchMock)).toHaveLength(2);
    expect(JSON.parse(chartCalls(fetchMock)[1][1].body).values).toEqual({ tenant: 'Contoso' });

    await act(async () => {
      (window as any).appBuilderPageFilters = { tenant: 'Contoso', live: '15s' };
      document.dispatchEvent(new CustomEvent('appbuilder-filters-changed', { detail: {} }));
      await vi.advanceTimersByTimeAsync(0);
    });
    const before = chartCalls(fetchMock).length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30000);
    });
    expect(chartCalls(fetchMock).length).toBe(before + 2);
  });
});
