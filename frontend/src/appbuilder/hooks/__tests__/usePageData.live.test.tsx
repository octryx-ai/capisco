import { act, cleanup, renderHook } from '@testing-library/react';
import { usePageDataBridge, usePageQuery } from '../usePageData';
import { useAppBuilderStore } from '../../store';
import { liveIntervalOf } from '../../store/slices/pageQuerySlice';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: any) => o?.defaultValue || key }) }));

const visibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
};
const pick = (live: string) => {
  (window as any).appBuilderPageFilters = { live };
  document.dispatchEvent(new CustomEvent('appbuilder-filters-changed', { detail: { live } }));
};

beforeEach(() => {
  vi.useFakeTimers();
  visibility('visible');
  (window as any).appBuilderPageFilters = { live: 'off' };
});
afterEach(() => {
  cleanup();
  act(() => useAppBuilderStore.getState().resetPageQueries());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const answer = () => ({ ok: true, json: async () => ({ rows: [{ n: 1 }], columns: ['n'] }) });
const defs = [
  { name: 'shown', kind: 'provider' as const, providerId: 'connector.m.range', datasetId: '', sql: '', refreshFrom: 'live', refreshIntervalMs: 60000 },
  { name: 'unseen', kind: 'provider' as const, providerId: 'connector.m.range', datasetId: '', sql: '', refreshFrom: 'live' }
];
const providerCalls = (mock: any) => mock.mock.calls.filter((c: any[]) => /page-providers/.test(String(c[0]))).length;

test('the viewer picks the interval; only queries a mounted widget shows rerun; "off" stops; a hidden tab pauses', async () => {
  const fetchMock = vi.fn(async () => answer());
  vi.stubGlobal('fetch', fetchMock);
  renderHook(() => usePageDataBridge(defs));
  const widget = renderHook(() => usePageQuery('shown'));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  const start = providerCalls(fetchMock);

  // off: refreshIntervalMs does not apply either
  await act(async () => {
    await vi.advanceTimersByTimeAsync(120000);
  });
  expect(providerCalls(fetchMock)).toBe(start);

  await act(async () => {
    pick('15s');
    await vi.advanceTimersByTimeAsync(30000);
  });
  expect(providerCalls(fetchMock)).toBe(start + 2); // 'shown' twice, 'unseen' never

  visibility('hidden');
  await act(async () => {
    await vi.advanceTimersByTimeAsync(60000);
  });
  expect(providerCalls(fetchMock)).toBe(start + 2);
  await act(async () => {
    visibility('visible');
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(providerCalls(fetchMock)).toBe(start + 3);

  widget.unmount();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(60000);
  });
  expect(providerCalls(fetchMock)).toBe(start + 3);

  await act(async () => {
    pick('off');
    await vi.advanceTimersByTimeAsync(60000);
  });
  expect(providerCalls(fetchMock)).toBe(start + 3);
});

test('interval values', () => {
  expect(liveIntervalOf('off')).toBeNull();
  expect(liveIntervalOf('')).toBeNull();
  expect(liveIntervalOf('0')).toBeNull();
  expect(liveIntervalOf('15s')).toBe(15000);
  expect(liveIntervalOf('1m')).toBe(60000);
  expect(liveIntervalOf('30')).toBe(30000);
  expect(liveIntervalOf('1s')).toBe(5000);
});
