import { act, renderHook } from '@testing-library/react';
import { getBindingContextSnapshot, useBindingContext } from '../binding';
import { announceSelection, clearSelection } from '../selection';

const state: any = { pageQueries: {}, queryStates: {}, variables: {}, getQueryState: () => undefined };
vi.mock('../../store', () => ({ useAppBuilderStore: Object.assign((select: (s: typeof state) => unknown) => select(state), { getState: () => state }) }));

afterEach(() => {
  clearSelection();
  delete (window as any).appBuilderPageId;
  state.pageQueries = {};
  state.getQueryState = () => undefined;
});

test('visibility follows membership changes with the same leading row', () => {
  const a = { order_id: 'a', tenant_id: 57 };
  const b = { order_id: 'b', tenant_id: 57 };
  (window as any).appBuilderPageId = 81;
  const { result, unmount } = renderHook(() => {
    const context = useBindingContext();
    return {
      row: context.selection,
      single: context.vars.capiscoSelectedRows?.length === 1,
      owner: context.vars.capiscoSelectedRowOwner,
      page: context.vars.capiscoSelectionPageId
    };
  });
  act(() => {
    announceSelection([a], 'ta-grid');
  });
  expect(result.current).toEqual({ row: a, single: true, owner: 'ta-grid', page: 81 });
  act(() => {
    announceSelection([a, b], 'ta-grid');
  });
  expect(result.current.row).toBe(a);
  expect(result.current.single).toBe(false);
  act(() => {
    announceSelection([a], 'ta-grid');
  });
  expect(result.current.single).toBe(true);
  act(() => {
    clearSelection();
  });
  expect(result.current.row).toBeNull();
  expect(result.current.single).toBe(false);
  unmount();
});

test('visibility sees pending, refreshing and truncated sources in hook and action snapshots', () => {
  state.pageQueries = { observed: { name: 'observed' } };
  const { result, rerender, unmount } = renderHook(() => useBindingContext());
  expect(result.current.queries.observed.loading).toBe(true);
  expect(getBindingContextSnapshot().queries.observed.loading).toBe(true);
  // A refresh may retain old data; it must not make a ready/unique gate true.
  state.getQueryState = () => ({ data: [{ request_id: 'old' }], isLoading: true, truncated: false });
  rerender();
  expect(result.current.queries.observed.loading).toBe(true);
  expect(getBindingContextSnapshot().queries.observed.loading).toBe(true);
  state.getQueryState = () => ({ data: [{ request_id: 'a' }], isLoading: false, truncated: true });
  rerender();
  expect(result.current.queries.observed.loading).toBe(false);
  expect(result.current.queries.observed.truncated).toBe(true);
  expect(getBindingContextSnapshot().queries.observed.truncated).toBe(true);
  unmount();
});

test('visibility follows a new owner and clearing when only row-selected is emitted', () => {
  const a = { order_id: 'a', tenant_id: 57 };
  const { result, unmount } = renderHook(() => {
    const context = useBindingContext();
    return { row: context.selection, owner: context.vars.capiscoSelectedRowOwner };
  });
  act(() => {
    announceSelection([a], 'ta-grid');
  });
  act(() => {
    announceSelection([a], 'other-grid');
  });
  expect(result.current.owner).toBe('other-grid');
  act(() => {
    clearSelection();
  });
  expect(result.current).toEqual({ row: null, owner: undefined });
  unmount();
});

test('input-only visibility responds immediately without an unrelated page query refresh', async () => {
  const { resolveBindingString } = await import('../binding');
  (window as any).appBuilderActionInputs = { caseAction: 'NOTE' };
  const { result, unmount } = renderHook(() => useBindingContext());
  expect(resolveBindingString('{{inputs.caseAction}}', result.current)).toBe('NOTE');
  act(() => {
    (window as any).appBuilderActionInputs = { caseAction: 'ASSIGN' };
    document.dispatchEvent(new CustomEvent('appbuilder-input-changed', { detail: { name: 'caseAction' } }));
  });
  expect(resolveBindingString("{{inputs.caseAction === 'ASSIGN'}}", result.current)).toBe(true);
  expect(getBindingContextSnapshot().inputs?.caseAction).toBe('ASSIGN');
  unmount();
  delete (window as any).appBuilderActionInputs;
});
