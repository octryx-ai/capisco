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
