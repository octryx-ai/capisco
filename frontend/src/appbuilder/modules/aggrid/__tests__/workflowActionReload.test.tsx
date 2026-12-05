import { renderHook, waitFor } from '@testing-library/react';
import { useTableWorkflowActions } from '../components/useTableWorkflowActions';

vi.mock('../../../utils/backend', () => ({ getBackendUrl: () => '', getAuthHeaders: () => ({}) }));

const t = ((key: string, options?: any) => options?.defaultValue ?? key) as any;
const grid = { id: 'orders', type: 'aggrid', properties: {} } as any;
const reloads: string[] = [];
const onDataChanged = (event: Event) => reloads.push((event as CustomEvent).detail?.source);

const respond = (runOk: boolean) =>
  vi.fn(async (url: string) => {
    if (url.endsWith('/api/workflows')) return new Response(JSON.stringify([{ id: 7, name: 'Close order' }]), { status: 200 });
    return new Response(JSON.stringify(runOk ? { success: true } : { success: false, error: 'Denied' }), { status: runOk ? 200 : 400 });
  });

beforeEach(() => {
  reloads.length = 0;
  document.addEventListener('appbuilder-data-changed', onDataChanged);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => {
  document.removeEventListener('appbuilder-data-changed', onDataChanged);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('a finished workflow action reloads the grid', async () => {
  const fetchMock = respond(true);
  vi.stubGlobal('fetch', fetchMock);
  const { result } = renderHook(() => useTableWorkflowActions({ component: grid, t, resolvedPageId: 1 }));

  result.current.handleActionClick({ id: 'close', label: 'Close', workflow: 'Close order' } as any, { id: 1 });

  await waitFor(() => expect(reloads).toEqual(['close']));
  expect(fetchMock).toHaveBeenCalledWith('/api/workflows/7/execute', expect.objectContaining({ method: 'POST' }));
});

test('a rejected run does not reload', async () => {
  vi.stubGlobal('fetch', respond(false));
  const { result } = renderHook(() => useTableWorkflowActions({ component: grid, t, resolvedPageId: 1 }));

  result.current.handleActionClick({ id: 'close', label: 'Close', workflow: 'Close order' } as any, { id: 1 });

  await waitFor(() => expect(result.current.workflowResult?.success).toBe(false));
  expect(reloads).toEqual([]);
});

test('fixed values fill page parameters, so a one-record page needs no selected row', async () => {
  const fetchMock = respond(true);
  vi.stubGlobal('fetch', fetchMock);
  (window as any).appBuilderPageParams = { record_id: 'R-"7"' };
  const { result } = renderHook(() => useTableWorkflowActions({ component: grid, t, resolvedPageId: 1 }));

  result.current.handleActionClick(
    { id: 'close', label: 'Close', workflow: 'Close order', workflowInput: '{"recordId":"${param.record_id}","action":"close"}' } as any,
    undefined
  );

  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  const body = JSON.parse((fetchMock.mock.calls[1] as any[])[1].body);
  expect(body).toMatchObject({ recordId: 'R-"7"', action: 'close', rowCount: 0 });
  (window as any).appBuilderPageParams = undefined;
});

test('a run paused at an approval says so instead of "Finished"', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.endsWith('/api/workflows')
        ? new Response(JSON.stringify([{ id: 7, name: 'Close order' }]), { status: 200 })
        : new Response(JSON.stringify({ success: true, status: 'paused', pauseReason: 'approval', approvalId: 4 }), { status: 200 })
    )
  );
  const { result } = renderHook(() => useTableWorkflowActions({ component: grid, t, resolvedPageId: 1 }));

  result.current.handleActionClick({ id: 'close', label: 'Close', workflow: 'Close order', successMessage: 'Closed' } as any, { id: 1 });

  await waitFor(() => expect(result.current.workflowResult).not.toBeNull());
  expect(result.current.workflowResult).toMatchObject({ success: true, message: 'The workflow is waiting for an approval.', errorLevel: 'info' });
});

test('an approval request carries the page parameters and filters, so the server can capture the workflow input', async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 12 }), { status: 201 }));
  vi.stubGlobal('fetch', fetchMock);
  (window as any).appBuilderPageParams = { record_id: 'R-7' };
  (window as any).appBuilderPageFilters = { status: 'open' };
  (window as any).appBuilderActionInputs = { note: 'checked' };
  const { result } = renderHook(() => useTableWorkflowActions({ component: grid, t, resolvedPageId: 3 }));

  result.current.handleActionClick({ id: 'close', label: 'Close', workflow: 'Close order', requiresApproval: true } as any, undefined);

  await waitFor(() => expect(result.current.workflowResult?.success).toBe(true));
  const [url, init] = fetchMock.mock.calls[0] as any[];
  expect(url).toBe('/api/approvals');
  expect(JSON.parse(init.body)).toEqual({
    pageId: 3,
    componentId: 'orders',
    buttonId: 'close',
    rows: [],
    inputs: { note: 'checked' },
    params: { record_id: 'R-7' },
    filters: { status: 'open' }
  });
  expect((window as any).appBuilderActionInputs).toBeUndefined();
  (window as any).appBuilderPageParams = undefined;
  (window as any).appBuilderPageFilters = undefined;
});
