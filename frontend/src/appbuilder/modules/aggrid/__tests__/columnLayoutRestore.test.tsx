import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useColumnLayoutRestore } from '../hooks/useColumnLayoutRestore';
afterEach(() => localStorage.clear());
const configs: any = { ticket: { field: 'ticket' }, customer: { field: 'customer', audience: 'optional' }, internal: { field: 'internal', hidden: true } };
const columnDefs = [
  { field: 'ticket', flex: 1 },
  { field: 'customer', flex: 1 },
  { field: 'internal', hide: true }
];
const first = {
  columnOrder: ['customer', 'ticket'],
  hiddenColumns: [],
  columnWidths: { customer: 277 },
  pinnedColumns: { left: ['customer'] },
  sortConfig: [{ colId: 'customer', sort: 'desc', sortIndex: 0 }]
};
it('restores the actual ready grid on reload and view switch, without fitting away fixed widths', async () => {
  localStorage.setItem('user_data', JSON.stringify({ roles: ['USER'] }));
  const api: any = { isDestroyed: () => false, applyColumnState: vi.fn() };
  const view = renderHook(({ layout }) => useColumnLayoutRestore({ layout, columnDefs, configs, editMode: false }), { initialProps: { layout: first as any } });
  act(() => view.result.current.onReady(api));
  await waitFor(() => expect(api.applyColumnState).toHaveBeenCalledTimes(1));
  expect(api.applyColumnState.mock.calls[0][0]).toMatchObject({
    applyOrder: true,
    state: [
      { colId: 'customer', width: 277, flex: null, pinned: 'left', sort: 'desc', sortIndex: 0, hide: false },
      { colId: 'ticket' },
      { colId: 'internal', hide: true }
    ]
  });
  expect(view.result.current.hasSavedWidths.current).toBe(true);
  view.rerender({ layout: { columnOrder: ['ticket', 'customer'], hiddenColumns: ['customer'], columnWidths: { ticket: 181 } } });
  await waitFor(() => expect(api.applyColumnState).toHaveBeenCalledTimes(2));
  expect(api.applyColumnState.mock.calls[1][0].state[0]).toMatchObject({ colId: 'ticket', width: 181, flex: null });
  // Fresh browser/grid instance uses the same persisted layout again.
  const reloaded: any = { isDestroyed: () => false, applyColumnState: vi.fn() };
  act(() => view.result.current.onReady(reloaded));
  await waitFor(() => expect(reloaded.applyColumnState).toHaveBeenCalledTimes(1));
  expect(reloaded.applyColumnState.mock.calls[0][0].state[0].width).toBe(181);
});
it('preserves the live locale snapshot and clamps a later administrator permission change', async () => {
  const api: any = { isDestroyed: () => false, applyColumnState: vi.fn() };
  const view = renderHook(({ cfg }) => useColumnLayoutRestore({ layout: first, columnDefs, configs: cfg, editMode: false }), {
    initialProps: { cfg: configs }
  });
  act(() => view.result.current.onReady(api, true));
  await new Promise(r => setTimeout(r, 5));
  expect(api.applyColumnState).not.toHaveBeenCalled();
  view.rerender({ cfg: { ...configs, customer: { field: 'customer', audience: 'internal' } } });
  await waitFor(() => expect(api.applyColumnState).toHaveBeenCalledTimes(1));
  expect(api.applyColumnState.mock.calls[0][0].state.find(s => s.colId === 'customer')).toMatchObject({ hide: true, sort: null, sortIndex: null });
});
