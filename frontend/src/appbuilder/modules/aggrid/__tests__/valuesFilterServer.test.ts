/**
 * The value list's question to the server: the column's values under the
 * other column filters. It goes the page's own way - in the viewer the
 * registered statement by name with a GROUP BY hull around it, never SQL of
 * the browser's own - and its values travel as parameters.
 */
import { renderHook, act } from '@testing-library/react';
import { useTableData } from '../hooks/useTableData';

vi.mock('../../../store', () => ({
  useAppBuilderStore: { getState: () => ({ pageQueries: {}, runPageQuery: vi.fn() }) }
}));
vi.mock('../../../utils/backend', () => ({
  getBackendUrl: () => 'http://backend.test',
  getAuthHeaders: () => ({ 'Content-Type': 'application/json' })
}));

const STATEMENT = "SELECT tenant_id, outcome, amount FROM orders WHERE region = '${param.region}'";

const hook = (component: any) => renderHook(() => useTableData({
  component,
  editMode: false,
  applyFiltersToQuery: (q: string) => q,
  buildQueryWithVisibleColumns: (q: string) => q,
  requiredFiltersSatisfied: () => ({ ok: true }),
  setRowData: vi.fn(),
  setError: vi.fn(),
  setLoading: vi.fn(),
  loadingRef: { current: false },
  setColumnDataTypes: vi.fn()
})).result;

const answering = (rows: any[]) => {
  const sent: Array<{ url: string; body: any }> = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: any) => {
    sent.push({ url, body: JSON.parse(init.body) });
    return { ok: true, json: async () => ({ rows }) };
  }));
  return sent;
};

afterEach(() => {
  vi.unstubAllGlobals();
  delete (window as any).appBuilderRegistered;
  delete (window as any).appBuilderPageId;
  window.history.replaceState(null, '', '/');
});

describe('distinct values from the server', () => {
  test('viewer: the registered statement by name, a grouping hull, the filter values as parameters', async () => {
    (window as any).appBuilderRegistered = true;
    (window as any).appBuilderPageId = 42;
    window.history.replaceState(null, '', '/?region=EU');
    const sent = answering([{ outcome: 'Y', __count: 7 }, { outcome: null, __count: 1 }]);
    const result = hook({ id: 'grid', dataset: 9, properties: { query: STATEMENT } });
    let answer: any;
    await act(async () => {
      answer = await result.current.loadDistinctValues('outcome',
        { amount: { filterType: 'number', type: 'greaterThan', filter: 10 }, zone: { filterType: 'set', values: ["x') OR 1=1 --"] } },
        field => (field === 'amount' ? 'number' : 'string'));
    });
    expect(answer).toEqual({ values: [{ value: 'Y', count: 7 }, { value: null, count: 1 }], capped: false });
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe('http://backend.test/api/appbuilder/v2/pages/42/run');
    const run = sent[0].body;
    expect(run.template).toBe(STATEMENT);
    expect(run.datasetId).toBe(9);
    expect(run.wrapper).toBe('SELECT "outcome", COUNT(*) AS "__count" FROM (\n__BASE__\n) AS __dv\n'
      + 'WHERE ("amount" > ?) AND ((LOWER(CAST("zone" AS TEXT)) IN (?)))\nGROUP BY "outcome" LIMIT 201');
    expect(run.params).toEqual([10, "x') or 1=1 --"]);
    expect(run.wrapper).not.toContain('OR 1=1');
  });

  test('asked once per statement, column and other filters', async () => {
    const sent = answering([{ outcome: 'Y', __count: 1 }]);
    const result = hook({ id: 'grid', dataset: 9, properties: { query: 'SELECT outcome FROM orders' } });
    await act(async () => {
      await result.current.loadDistinctValues('outcome', null);
      await result.current.loadDistinctValues('outcome', null);
    });
    expect(sent).toHaveLength(1);
    expect(sent[0].body.query).toContain('GROUP BY "outcome"');
    expect(sent[0].body.params).toBeUndefined();
  });

  test('a named page query, an external data source or a bad column name: not askable', async () => {
    const sent = answering([]);
    const named = hook({ id: 'a', dataset: 9, properties: { queryName: 'tickets', query: 'SELECT 1' } });
    const service = hook({ id: 'b', dataSource: 'svc', properties: { query: 'SELECT 1' } });
    const plain = hook({ id: 'c', dataset: 9, properties: { query: 'SELECT 1' } });
    let answers: any[] = [];
    await act(async () => {
      answers = [
        await named.current.loadDistinctValues('x', null),
        await service.current.loadDistinctValues('x', null),
        await plain.current.loadDistinctValues('x" FROM y --', null)
      ];
    });
    expect(answers).toEqual([null, null, null]);
    expect(sent).toHaveLength(0);
  });

  test('a refused answer is an error, not an empty list', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 403, text: async () => 'denied' })));
    const result = hook({ id: 'grid', dataset: 9, properties: { query: 'SELECT outcome FROM orders' } });
    await expect(result.current.loadDistinctValues('outcome', null)).rejects.toThrow('denied');
  });
});
