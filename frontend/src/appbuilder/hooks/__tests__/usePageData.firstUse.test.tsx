import React, { useEffect } from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { usePageDataBridge, usePageQuery } from '../usePageData';
import { useAppBuilderStore } from '../../store';
import type { PageQueryDef } from '../../store/slices/pageQuerySlice';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: any) => o?.defaultValue || key }) }));
const response = (value: any) => ({ ok: true, headers: new Headers(), json: async () => ({ rows: [value], hasMore: false }) });
const Consumer = ({ name, id = 'result' }: { name: string; id?: string }) => {
  const query = usePageQuery(name);
  return <output data-testid={id}>{query.loading ? 'loading' : query.error || JSON.stringify(query.data)}</output>;
};
const Harness = ({
  defs,
  open = false,
  autoRun = true,
  duplicate = false
}: {
  defs: PageQueryDef[];
  open?: boolean;
  autoRun?: boolean;
  duplicate?: boolean;
}) => {
  usePageDataBridge(defs, true, autoRun);
  return open ? (
    <>
      <Consumer name="detail" />
      {duplicate && <Consumer name="detail" id="duplicate" />}
    </>
  ) : null;
};
beforeEach(() => {
  (window as any).appBuilderPageParams = { tenant_id: '57' };
  (window as any).appBuilderPageFilters = { period: '30d' };
});
afterEach(() => {
  cleanup();
  act(() => useAppBuilderStore.getState().resetPageQueries());
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (window as any).appBuilderPageParams;
  delete (window as any).appBuilderPageFilters;
});
const definitions = (): PageQueryDef[] => [
  { name: 'eager', datasetId: 166, sql: 'SELECT 1' },
  {
    name: 'detail',
    datasetId: 166,
    sql: "SELECT '${param.tenant_id}', '${filter.period}'",
    loadOnFirstUse: true,
    dependsOn: ['filters', 'params', 'data'],
    reuseOnSameSqlFilters: true
  }
];

test('an unopened query skips initial work and triggers; first visible consumers deduplicate and normal filters then refresh it', async () => {
  const fetch = vi.fn(async () => response({ value: 'current' }));
  vi.stubGlobal('fetch', fetch);
  const defs = definitions();
  const view = render(<Harness defs={defs} />);
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  act(() => {
    useAppBuilderStore.getState().invalidateByTrigger('filters');
    useAppBuilderStore.getState().invalidateByTrigger('data');
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  view.rerender(<Harness defs={defs} open duplicate />);
  await waitFor(() => expect(screen.getByTestId('result')).toHaveTextContent('current'));
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(screen.getByTestId('duplicate')).toHaveTextContent('current');
  view.rerender(<Harness defs={defs} />);
  view.rerender(<Harness defs={defs} open />);
  expect(fetch).toHaveBeenCalledTimes(2);
  await act(async () => {
    (window as any).appBuilderPageFilters = { period: '7d' };
    useAppBuilderStore.getState().invalidateByTrigger('filters');
  });
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(JSON.parse(fetch.mock.calls[2][1].body).query).toContain('7d');
});

test('mounting a consumer in the builder never runs it automatically', async () => {
  const fetch = vi.fn(async () => response({ value: 'never' }));
  vi.stubGlobal('fetch', fetch);
  render(<Harness defs={definitions()} open autoRun={false} />);
  await act(async () => Promise.resolve());
  expect(fetch).not.toHaveBeenCalled();
});

test('an eager context dependency still obtains its first-use parent and the unique context binds the child', async () => {
  const fetch = vi.fn(async (_url, init) => response(JSON.parse(init.body).queryName === 'parent' ? { key: 'owned-context' } : { value: 'child' }));
  vi.stubGlobal('fetch', fetch);
  const defs: PageQueryDef[] = [
    { name: 'parent', datasetId: 166, sql: 'SELECT context', loadOnFirstUse: true, limit: 2 },
    { name: 'child', datasetId: 166, sql: "SELECT '${key}'", contextQuery: 'parent' }
  ];
  render(<Harness defs={defs} />);
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(JSON.parse(fetch.mock.calls[1][1].body).query).toContain('owned-context');
});

test('periodic refresh does not awaken an unopened detail and starts after its first use', async () => {
  vi.useFakeTimers();
  const fetch = vi.fn(async () => response({ value: 'live' }));
  vi.stubGlobal('fetch', fetch);
  const defs = [{ ...definitions()[1], refreshIntervalMs: 5000 }];
  const view = render(<Harness defs={defs} />);
  await act(async () => vi.advanceTimersByTimeAsync(15000));
  expect(fetch).not.toHaveBeenCalled();
  view.rerender(<Harness defs={defs} open />);
  await act(async () => vi.advanceTimersByTimeAsync(0));
  expect(fetch).toHaveBeenCalledTimes(1);
  await act(async () => vi.advanceTimersByTimeAsync(5000));
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('a new page scope cancels late prior data and first use resolves the new tenant', async () => {
  let finishOld!: (value: any) => void;
  const fetch = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishOld = resolve;
        })
    )
    .mockImplementationOnce(async () => response({ tenant: '58' }));
  vi.stubGlobal('fetch', fetch);
  const defs = [definitions()[1]];
  const view = render(<Harness defs={defs} open />);
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  view.unmount();
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
  (window as any).appBuilderPageParams = { tenant_id: '58' };
  render(<Harness defs={defs} open />);
  await waitFor(() => expect(screen.getByTestId('result')).toHaveTextContent('58'));
  await act(async () => finishOld(response({ tenant: '57' })));
  expect(screen.getByTestId('result')).not.toHaveTextContent('57');
  expect(JSON.parse(fetch.mock.calls[1][1].body).query).toContain('58');
});

test('changed page definitions re-enable first-use loading after bridge cleanup', async () => {
  const fetch = vi.fn(async (_url, init) => response({ value: JSON.parse(init.body).query }));
  vi.stubGlobal('fetch', fetch);
  const defs = [definitions()[1]];
  const view = render(<Harness defs={defs} open />);
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  const next = [{ ...defs[0], sql: 'SELECT replacement' }];
  view.rerender(<Harness defs={next} open />);
  await waitFor(() => expect(screen.getByTestId('result')).toHaveTextContent('replacement'));
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('first use waits for sibling filter defaults before sending its only request', async () => {
  const fetch = vi.fn(async () => response({ value: 'ready' }));
  vi.stubGlobal('fetch', fetch);
  (window as any).appBuilderPageFilters = {};
  const defs = [definitions()[1]];
  const Defaults = () => {
    useEffect(() => {
      (window as any).appBuilderPageFilters = { period: '7d' };
    }, []);
    return null;
  };
  const Page = () => {
    usePageDataBridge(defs);
    return (
      <>
        <Consumer name="detail" />
        <Defaults />
      </>
    );
  };
  render(<Page />);
  await waitFor(() => expect(screen.getByTestId('result')).toHaveTextContent('ready'));
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse(fetch.mock.calls[0][1].body).query).toContain('7d');
});

test('document navigation aborts owned reads, while BFCache restoration reloads the same scoped page', async () => {
  let rejectOld!: (value: unknown) => void;
  const fetch = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectOld = reject;
        })
    )
    .mockImplementation(async () => response({ value: 'restored' }));
  vi.stubGlobal('fetch', fetch);
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  render(<Harness defs={[{ name: 'eager', datasetId: 166, sql: "SELECT '${param.tenant_id}'" }]} />);
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  act(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
  expect(useAppBuilderStore.getState().pageQueries).toEqual({});
  await act(async () => rejectOld(new TypeError('Failed to fetch')));
  expect(error).not.toHaveBeenCalled();
  act(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(JSON.parse(fetch.mock.calls[1][1].body).query).toContain('57');
  await waitFor(() => expect(useAppBuilderStore.getState().queryStates.eager?.data).toEqual([{ value: 'restored' }]));
  error.mockRestore();
});

test('a late detail reuses its exact current context after TTL; changed tenant and explicit refresh reload it', async () => {
  const fetch = vi.fn(async (_url, init) =>
    response(JSON.parse(init.body).queryName === 'parent' ? { key: (window as any).appBuilderPageParams.tenant_id } : { value: 'detail' })
  );
  vi.stubGlobal('fetch', fetch);
  const defs: PageQueryDef[] = [
    { name: 'parent', datasetId: 166, sql: "SELECT '${param.tenant_id}'", cacheTtlMs: 0, limit: 2 },
    { name: 'detail', datasetId: 166, sql: "SELECT '${key}'", contextQuery: 'parent', loadOnFirstUse: true }
  ];
  const view = render(<Harness defs={defs} />);
  await waitFor(() => expect(useAppBuilderStore.getState().queryStates.parent?.lastRun).toBeTruthy());
  view.rerender(<Harness defs={defs} open />);
  await waitFor(() => expect(screen.getByTestId('result')).toHaveTextContent('detail'));
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(useAppBuilderStore.getState().queryStates.parent?.runCount).toBe(1);
  await act(async () => {
    (window as any).appBuilderPageParams = { tenant_id: '58' };
    await useAppBuilderStore.getState().runPageQuery('detail');
  });
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(JSON.parse(fetch.mock.calls[2][1].body).query).toContain('58');
  expect(JSON.parse(fetch.mock.calls[3][1].body).query).toContain('58');
  await act(async () => useAppBuilderStore.getState().runPageQuery('detail', { force: true }));
  expect(fetch).toHaveBeenCalledTimes(6);
});
