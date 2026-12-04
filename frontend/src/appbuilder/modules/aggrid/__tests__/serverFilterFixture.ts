import { renderHook, act } from '@testing-library/react';
import { useTableData, ServerState } from '../hooks/useTableData';
import { CountMode } from '../utils/serverMode';

/** The state after all calls - the count updates it with a function. */
const finalState = (setServerState: { mock: { calls: any[][] } }): ServerState =>
  setServerState.mock.calls.reduce(
    (state: any, [arg]: any[]) => (typeof arg === 'function' ? arg(state) : arg), undefined);

const STATE = (overrides: Partial<ServerState> = {}): ServerState => ({
  active: false, openColumns: [], reason: null, countSkipped: false, hasNextPage: false,
  totalCapped: false, countPending: false, ...overrides
});

vi.mock('../../../store', () => ({
  useAppBuilderStore: { getState: () => ({ pageQueries: {}, runPageQuery: vi.fn() }) }
}));

vi.mock('../../../utils/backend', () => ({
  getBackendUrl: () => 'http://backend.test',
  getAuthHeaders: () => ({ 'Content-Type': 'application/json' })
}));

const rowList = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ identifier: i }));

interface Run {
  filterModel?: Record<string, any> | null;
  sort?: Array<{ column: string; direction: 'asc' | 'desc' }>;
  page?: number;
  /** Responses per query: the order is page, then total. */
  responses?: any[];
  /** Status code with which the server rejects. */
  errorStatus?: number;
  /** How often to load - only the second run really pages. */
  runs?: number;
  /** Budget for the total-count query, in ms. */
  countBudgetMs?: number;
  /** How long the count query is made to take, in ms. */
  countDuration?: number;
  /** Shared across the runs, exactly as in the tile. */
  slowCountRef?: { current: string | null };
  /** exact | capped | off - capped is the tile's default. */
  countMode?: CountMode;
  countCap?: number;
}

const load = async ({
  filterModel = null,
  sort = [],
  page = 0,
  responses,
  errorStatus,
  runs = 1,
  countBudgetMs = 1000,
  countDuration,
  slowCountRef = { current: null },
  countMode = CountMode.EXACT,
  countCap
}: Run) => {
  const sent: any[] = [];
  let numberValue = 0;
  vi.stubGlobal('fetch', vi.fn(async (_url: string, options: any) => {
    const sentBody = JSON.parse(options.body);
    sent.push(sentBody);
    if (errorStatus && sentBody.params) {
      return { ok: false, status: errorStatus, json: async () => ({}) };
    }
    const isCountQuery = String(sentBody.query).includes('COUNT(*)');
    if (isCountQuery && countDuration !== undefined) {
      // Move the clock rather than really waiting - the tile measures with
      // Date.now(), and a test that sleeps a second per case is a test that
      // gets switched off.
      const nowMs = Date.now();
      vi.spyOn(Date, 'now').mockReturnValue(nowMs + countDuration);
    }
    // Without an explicit setting the count query answers with EXACTLY one
    // row - anything else means "multiple data sources" to the tile.
    const response = responses
      ? responses[Math.min(numberValue, responses.length - 1)]
      : (isCountQuery
          ? { rows: [{ __total: 500 }] }
          : { rows: rowList(25) });
    numberValue += 1;
    return { ok: true, json: async () => response };
  }));

  const setRowData = vi.fn();
  const setTotal = vi.fn();
  const setServerState = vi.fn();
  const setLoadState = vi.fn();

  const { result } = renderHook(() =>
    useTableData({
      component: {
        dataset: 'some-dataset',
        properties: { query: 'SELECT * FROM beliebig', dataLimit: '200' }
      } as any,
      editMode: false,
      applyFiltersToQuery: (q: string) => q,
      buildQueryWithVisibleColumns: (q: string) => q,
      requiredFiltersSatisfied: () => ({ ok: true }),
      setRowData,
      setError: vi.fn(),
      setLoading: vi.fn(),
      loadingRef: { current: false },
      setColumnDataTypes: vi.fn(),
      setLoadState,
      serverPagination: {
        enabled: true,
        page: page,
        pageSize: 25,
        sort,
        filterModel,
        columnType: () => 'number',
        setTotal,
        setPage: vi.fn(),
        setServerState,
        lastBaseQueryRef: { current: null },
        countBudgetMs,
        slowCountRef,
        countMode,
        countCap
      }
    })
  );

  for (let i = 0; i < runs; i += 1) {
    await act(async () => {
      await result.current.loadData();
      await result.current.whenCounted();
    });
  }

  const serverState = (): ServerState => finalState(setServerState);
  return { sent, setRowData, setTotal, setServerState, setLoadState, serverState };
};

afterEach(() => {
  vi.unstubAllGlobals();
  // The budget cases move Date.now; without this the next test would measure
  // against a clock that is still standing where the last one left it.
  vi.restoreAllMocks();
});

export { STATE, load, rowList, finalState };
