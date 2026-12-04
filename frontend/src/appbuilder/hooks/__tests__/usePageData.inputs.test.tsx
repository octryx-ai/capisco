import { act, cleanup, renderHook } from '@testing-library/react';
import { usePageDataBridge, usePageQuery } from '../usePageData';
import { useAppBuilderStore } from '../../store';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => o?.defaultValue || k }) }));
const defs: any[] = [
  {
    name: 'recipients',
    kind: 'provider',
    providerId: 'tasks.assignees',
    params: { prefix: '${input.recipientPrefix}' },
    autoRunOnInput: true,
    inputDebounceMs: 250,
    runOnLoad: false
  },
  { name: 'ticketWork', kind: 'provider', providerId: 'tasks.external-work', params: { external_ticket_id: '${param.ticketId}' }, runOnLoad: false },
  { name: 'legacyInput', datasetId: 1, sql: 'SELECT ${input.recipientPrefix}', runOnLoad: false }
];
const answer = (name: string) => ({ ok: true, headers: new Headers(), json: async () => ({ rows: [{ value: name }], columns: ['value'] }) });
const input = (name: string, value: string) => {
  (window as any).appBuilderActionInputs = { ...((window as any).appBuilderActionInputs || {}), [name]: value };
  document.dispatchEvent(new CustomEvent('appbuilder-input-changed', { detail: { name, componentId: 'prefix-widget' } }));
};
beforeEach(() => {
  vi.useFakeTimers();
  (window as any).appBuilderPageId = 90;
  (window as any).appBuilderPageParams = { ticketId: 'A' };
  (window as any).appBuilderActionInputs = {};
});
afterEach(() => {
  cleanup();
  act(() => useAppBuilderStore.getState().resetPageQueries());
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (window as any).appBuilderPageId;
});
it('immediately invalidates stale choices, debounces only the bound opt-in query, and keeps other case queries untouched', async () => {
  const fetch = vi.fn(async () => answer('Alice'));
  vi.stubGlobal('fetch', fetch);
  const { result } = renderHook(() => {
    usePageDataBridge(defs);
    return usePageQuery('recipients');
  });
  act(() => useAppBuilderStore.getState().setQueryState('recipients', { data: [{ value: 'old' }], isLoading: false, error: null, lastRun: null }));
  act(() => input('recipientPrefix', 'al'));
  expect(result.current.loading).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
  await act(async () => vi.advanceTimersByTimeAsync(100));
  act(() => input('recipientPrefix', 'ali'));
  await act(async () => vi.advanceTimersByTimeAsync(249));
  expect(fetch).not.toHaveBeenCalled();
  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][0]).toContain('/page-providers/tasks.assignees/query');
  expect(JSON.parse(fetch.mock.calls[0][1].body).params.prefix).toBe('ali');
  expect(result.current.data).toEqual([{ value: 'Alice' }]);
  act(() => input('unrelated', 'value'));
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(fetch).toHaveBeenCalledTimes(1);
});
it('aborts an older request immediately and never admits its late choices during the new debounce', async () => {
  let resolveOld!: (value: any) => void;
  const fetch = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise(r => {
          resolveOld = r;
        })
    )
    .mockImplementationOnce(async () => answer('Bob'));
  vi.stubGlobal('fetch', fetch);
  const { result } = renderHook(() => {
    usePageDataBridge(defs);
    return usePageQuery('recipients');
  });
  act(() => input('recipientPrefix', 'al'));
  await act(async () => vi.advanceTimersByTimeAsync(250));
  expect(fetch).toHaveBeenCalledTimes(1);
  act(() => input('recipientPrefix', 'bo'));
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
  await act(async () => resolveOld(answer('Alice')));
  expect(result.current.loading).toBe(true);
  expect(result.current.data).not.toContainEqual({ value: 'Alice' });
  await act(async () => vi.advanceTimersByTimeAsync(250));
  expect(result.current.data).toEqual([{ value: 'Bob' }]);
  expect(fetch).toHaveBeenCalledTimes(2);
});
it('cleans delayed queries on page exit and never auto-runs in Builder mode', async () => {
  const fetch = vi.fn(async () => answer('Nobody'));
  vi.stubGlobal('fetch', fetch);
  const view = renderHook(() => usePageDataBridge(defs));
  act(() => input('recipientPrefix', 'al'));
  view.unmount();
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(fetch).not.toHaveBeenCalled();
  renderHook(() => usePageDataBridge(defs, true, false));
  act(() => input('recipientPrefix', 'bo'));
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(fetch).not.toHaveBeenCalled();
});

it('keeps short or cleared searches empty without a request and clears previous choices', async () => {
  const fetch = vi.fn(async () => answer('Alice'));
  vi.stubGlobal('fetch', fetch);
  const { result } = renderHook(() => {
    usePageDataBridge([{ ...defs[0], inputMinChars: 2 }]);
    return usePageQuery('recipients');
  });
  act(() => input('recipientPrefix', 'a'));
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(fetch).not.toHaveBeenCalled();
  expect(result.current.data).toEqual([]);
  act(() => input('recipientPrefix', 'al'));
  await act(async () => vi.advanceTimersByTimeAsync(250));
  expect(fetch).toHaveBeenCalledTimes(1);
  act(() => input('recipientPrefix', ''));
  expect(result.current.data).toEqual([]);
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('page exit and newly registered query names never expose previous page choices', () => {
  const view = renderHook(() => {
    usePageDataBridge(defs);
    return usePageQuery('recipients');
  });
  act(() =>
    useAppBuilderStore.getState().setQueryState('recipients', { data: [{ value: 'previous-page-user' }], isLoading: false, error: null, lastRun: null })
  );
  view.unmount();
  expect(useAppBuilderStore.getState().getQueryState('recipients')).toBeUndefined();
  const next = renderHook(() => {
    usePageDataBridge(defs);
    return usePageQuery('recipients');
  });
  expect(next.result.current.data).toEqual([]);
  expect(next.result.current.loading).toBe(true);
});
