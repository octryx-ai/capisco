import { act, cleanup, renderHook } from '@testing-library/react';
import { usePageDataBridge, usePageQuery } from '../usePageData';
import { useAppBuilderStore } from '../../store';
import { resetProviderCatalogue } from '../../utils/providerCatalogue';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => o?.defaultValue || k }) }));

const answer = (body: unknown) => ({ ok: true, headers: new Headers(), json: async () => body });
const def = (extra: Record<string, unknown> = {}) => ({
  name: 'stockCheck',
  kind: 'provider',
  providerId: 'stock.level-check',
  params: { name: '${input.itemName}', note: '${input.note}' },
  runOnLoad: false,
  ...extra
});
const run = async (defs: any[]) => {
  const { result } = renderHook(() => {
    usePageDataBridge(defs);
    return usePageQuery('stockCheck');
  });
  await act(async () => {
    await useAppBuilderStore.getState().runPageQuery('stockCheck', { force: true });
  });
  return result;
};

beforeEach(() => {
  (window as any).appBuilderPageId = 90;
  (window as any).appBuilderActionInputs = {};
});
afterEach(() => {
  cleanup();
  act(() => useAppBuilderStore.getState().resetPageQueries());
  vi.unstubAllGlobals();
  resetProviderCatalogue();
  delete (window as any).appBuilderPageId;
});

it('does not send a provider query whose noted required parameter is empty and says it needs input', async () => {
  const fetch = vi.fn(async () => answer({ rows: [], columns: [] }));
  vi.stubGlobal('fetch', fetch);
  const result = await run([def({ requiredParams: ['name'] })]);
  expect(fetch).not.toHaveBeenCalled();
  expect(result.current.needsInput).toEqual(['name']);
  expect(result.current.error).toBeNull();
});

it('asks the catalogue once when the query does not note its required parameters', async () => {
  const fetch = vi.fn(async () =>
    answer([{ id: 'stock.level-check', label: 'Stock check', available: true, columns: [], params: [{ name: 'name', type: 'string', required: true }] }])
  );
  vi.stubGlobal('fetch', fetch);
  const result = await run([def()]);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(String(fetch.mock.calls[0][0])).toMatch(/\/api\/page-providers$/);
  expect(result.current.needsInput).toEqual(['name']);
});

it('sends the query once the required input is there, leaving an empty optional one out', async () => {
  (window as any).appBuilderActionInputs = { itemName: 'Desk lamp' };
  const fetch = vi.fn(async () => answer({ rows: [{ level: 'ok' }], columns: ['level'] }));
  vi.stubGlobal('fetch', fetch);
  const result = await run([def({ requiredParams: ['name'] })]);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse(fetch.mock.calls[0][1].body).params).toEqual({ name: 'Desk lamp' });
  expect(result.current.data).toEqual([{ level: 'ok' }]);
  expect(result.current.needsInput).toBeUndefined();
});

it('says which input is missing when the required value is an absent page parameter', async () => {
  const fetch = vi.fn(async () => answer({ rows: [], columns: [] }));
  vi.stubGlobal('fetch', fetch);
  const result = await run([def({ params: { name: '${param.item}' }, requiredParams: ['name'] })]);
  expect(fetch).not.toHaveBeenCalled();
  expect(result.current.needsInput).toEqual(['name']);
});
