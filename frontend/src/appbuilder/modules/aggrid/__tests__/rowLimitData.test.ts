/**
 * The tile has to learn that its result is truncated. The server has always said so (`hasMore`); in the
 * frontend the response was unpacked and the field thrown away.
 */
import { renderHook, act } from '@testing-library/react';
import { useTableData } from '../hooks/useTableData';

const namedState = vi.hoisted(() => ({ current: null as any }));
vi.mock('../../../store', () => ({
  useAppBuilderStore: { getState: () => namedState.current || { pageQueries: {}, runPageQuery: vi.fn() } }
}));

vi.mock('../../../utils/backend', () => ({
  getBackendUrl: () => 'http://backend.test',
  getAuthHeaders: () => ({ 'Content-Type': 'application/json' })
}));

/** Made-up rows - the content does not matter, only how many there are. */
const rowList = (count: number) => Array.from({ length: count }, (_, i) => ({ identifier: i, value: `Row ${i}` }));

interface Response {
  rows: any[];
  hasMore?: boolean;
}

const load = async (tileLimit: string | undefined, response: Response) => {
  const sent: any[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, options: any) => {
      sent.push(JSON.parse(options.body));
      return { ok: true, json: async () => response };
    })
  );

  const setLoadState = vi.fn();
  const { result } = renderHook(() =>
    useTableData({
      component: {
        dataset: 'any-dataset',
        properties: { query: 'SELECT * FROM beliebig', dataLimit: tileLimit }
      } as any,
      editMode: false,
      applyFiltersToQuery: (q: string) => q,
      buildQueryWithVisibleColumns: (q: string) => q,
      requiredFiltersSatisfied: () => ({ ok: true }),
      setRowData: vi.fn(),
      setError: vi.fn(),
      setLoading: vi.fn(),
      loadingRef: { current: false },
      setColumnDataTypes: vi.fn(),
      setLoadState
    })
  );

  await act(async () => {
    await result.current.loadData();
  });

  return { setLoadState, sent };
};

afterEach(() => {
  namedState.current = null;
  vi.unstubAllGlobals();
});

describe('completeness is taken from the response', () => {
  test('a result at the limit with hasMore counts as truncated', async () => {
    const { setLoadState } = await load('200', { rows: rowList(200), hasMore: true });
    expect(setLoadState).toHaveBeenCalledWith({ truncated: true, limit: 200 });
  });

  test('a result below the limit still counts as complete', async () => {
    const { setLoadState } = await load('200', { rows: rowList(12), hasMore: false });
    expect(setLoadState).toHaveBeenCalledWith({ truncated: false, limit: 200 });
  });

  test('without hasMore the exhausted limit decides', async () => {
    const { setLoadState } = await load('50', { rows: rowList(50) });
    expect(setLoadState).toHaveBeenCalledWith({ truncated: true, limit: 50 });
  });
});

describe('the configured limit is sent along', () => {
  test('the setting of the widget goes to the server as limit', async () => {
    const { sent } = await load('250', { rows: rowList(10), hasMore: false });
    expect(sent[0].limit).toBe(250);
  });

  test('without a setting no invented limit is sent', async () => {
    // Then the server caps it - a number invented here would be a second,
    // invisible limit.
    const { sent } = await load(undefined, { rows: rowList(10), hasMore: false });
    expect(sent[0].limit).toBeUndefined();
  });
});

test('named and derived queries preserve their English completeness metadata', async () => {
  const data = [{ id: 1 }];
  namedState.current = {
    pageQueries: { shared_view: { derive: { from: 'source' } } },
    runPageQuery: vi.fn(async () => data),
    getQueryState: () => ({ data, truncated: true, limit: 400, error: null })
  };
  const setLoadState = vi.fn();
  const setRowData = vi.fn();
  const { result } = renderHook(() =>
    useTableData({
      component: { id: 'shared-grid', properties: { queryName: 'shared_view' } } as any,
      editMode: false,
      applyFiltersToQuery: q => q,
      buildQueryWithVisibleColumns: q => q,
      requiredFiltersSatisfied: () => ({ ok: true }),
      setRowData,
      setError: vi.fn(),
      setLoading: vi.fn(),
      loadingRef: { current: false },
      setColumnDataTypes: vi.fn(),
      setLoadState
    })
  );
  await act(async () => {
    await result.current.loadData();
  });
  expect(setLoadState).toHaveBeenCalledWith({ truncated: true, limit: 400 });
  expect(setRowData).toHaveBeenCalledWith(data);
});
