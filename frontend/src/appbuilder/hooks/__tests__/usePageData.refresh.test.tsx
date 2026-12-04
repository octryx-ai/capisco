import { act, cleanup, renderHook } from '@testing-library/react';
import { usePageDataBridge } from '../usePageData';
import { useAppBuilderStore } from '../../store';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: any) => o?.defaultValue || key }) }));

const visibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => { vi.useFakeTimers(); visibility('visible'); });
afterEach(() => { cleanup(); act(() => useAppBuilderStore.getState().resetPageQueries()); vi.useRealTimers(); vi.unstubAllGlobals(); });

const answer = () => ({ ok: true, json: async () => ({ rows: [{ n: 1 }], columns: ['n'] }) });

test('reruns a query with refreshIntervalMs while visible, catches up once after hiding and stops on unmount', async () => {
  const fetchMock = vi.fn(async () => answer());
  vi.stubGlobal('fetch', fetchMock);
  const defs = [{ name: 'live', kind: 'provider' as const, providerId: 'k8s.deployments', datasetId: '', sql: '', refreshIntervalMs: 10000 },
                { name: 'static', datasetId: 3, sql: 'SELECT 1' }];
  const hook = renderHook(() => usePageDataBridge(defs));
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(fetchMock).toHaveBeenCalledTimes(2);

  await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(fetchMock.mock.calls[2][0]).toMatch(/page-providers/);

  visibility('hidden');
  await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
  expect(fetchMock).toHaveBeenCalledTimes(3);
  await act(async () => { visibility('visible'); await vi.advanceTimersByTimeAsync(0); });
  expect(fetchMock).toHaveBeenCalledTimes(4);

  hook.unmount();
  await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
  expect(fetchMock).toHaveBeenCalledTimes(4);
});

test('the builder (autoRun=false) never refreshes on its own', async () => {
  const fetchMock = vi.fn(async () => answer());
  vi.stubGlobal('fetch', fetchMock);
  renderHook(() => usePageDataBridge([{ name: 'live', datasetId: 3, sql: 'SELECT 1', refreshIntervalMs: 5000 }], true, false));
  await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
  expect(fetchMock).not.toHaveBeenCalled();
});
