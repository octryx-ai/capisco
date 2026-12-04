import { act, renderHook } from '@testing-library/react';
import { useTableData } from '../hooks/useTableData';
import { initI18next } from '../../../../__tests__/support/translateMock';
import { FRENCH_TEXTS } from './frenchTexts';

// French comes from the translation rows; these are the ones the checks below rely on.
beforeAll(async () => {
  await initI18next('fr', FRENCH_TEXTS);
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_k: string, o?: any) => o?.defaultValue ?? _k, i18n: { language: 'fr' } }) }));
afterEach(() => vi.unstubAllGlobals());
const setup = (sortNulls?: string, response: any = { ok: true, json: async () => ({ rows: [{ time: 'synthetic' }] }) }) => {
  const fetcher = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetcher);
  const error = vi.fn();
  const rows = vi.fn();
  const { result } = renderHook(() =>
    useTableData({
      component: {
        dataset: 2,
        properties: {
          query: 'SELECT time FROM synthetic ORDER BY time DESC',
          columnConfigs: JSON.stringify({ time: { field: 'time', sortNulls }, other: { field: 'other' } })
        }
      },
      editMode: false,
      applyFiltersToQuery: q => q,
      buildQueryWithVisibleColumns: q => q,
      requiredFiltersSatisfied: () => ({ ok: true }),
      setRowData: rows,
      setError: error,
      setLoading: vi.fn(),
      loadingRef: { current: false },
      setColumnDataTypes: vi.fn(),
      serverPagination: {
        enabled: true,
        page: 0,
        pageSize: 30,
        sort: [
          { column: 'time', direction: 'desc' },
          { column: 'other', direction: 'asc' }
        ],
        filterModel: null,
        columnType: () => 'timestamp',
        setTotal: vi.fn(),
        setPage: vi.fn(),
        setServerState: vi.fn(),
        lastBaseQueryRef: { current: null },
        countBudgetMs: 1500,
        slowCountRef: { current: null },
        countMode: 'off' as any
      }
    })
  );
  return { result, fetcher, error, rows };
};
it.each([undefined, 'grid', 'database', 'first', 'last'])('uses configured per-column null policy in the real paged request (%s)', async policy => {
  const { result, fetcher } = setup(policy);
  await act(async () => {
    await result.current.loadData();
  });
  const sql = JSON.parse(fetcher.mock.calls[0][1].body).query;
  const suffix = policy === 'database' ? '' : policy === 'first' ? ' NULLS FIRST' : ' NULLS LAST';
  expect(sql).toContain(`ORDER BY "time" DESC${suffix}, "other" ASC NULLS FIRST`);
  expect(sql).toContain('LIMIT');
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it.each([
  ['QUERY_TIMEOUT', 'limite de temps'],
  ['QUERY_CANCELLED', 'arrêtée']
])('shows a readable structured %s instead of JDBC internals', async (kind, word) => {
  const { result, error } = setup('database', {
    ok: false,
    status: 408,
    text: async () => JSON.stringify({ kind, sqlState: '57014', error: 'PreparedStatementCallback; private technical error' })
  });
  await act(async () => {
    await result.current.loadData();
  });
  expect(error.mock.calls.at(-1)?.[0]).toContain(word);
  expect(error.mock.calls.at(-1)?.[0]).not.toContain('PreparedStatement');
});
