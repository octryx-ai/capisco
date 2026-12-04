import React from 'react';
import { RecordSummaryComponent } from '../../modules/recordsummary/RecordSummaryComponent';
import { render, renderHook, act, waitFor } from '@testing-library/react';
const st = vi.hoisted(() => ({ queries: {} as Record<string, any>, t: (k: string, o: any) => o?.defaultValue || k, headers: () => ({}), base: () => '' }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: st.t }) }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ getBackendUrl: st.base, getApiHeaders: st.headers }) }));
vi.mock('../usePageData', () => ({
  usePageQuery: (name: string) => ({ exists: !!st.queries[name], loading: false, error: null, row: null, ...st.queries[name] })
}));
import { useRecordSource } from '../useRecordSource';
import { useDetailRow } from '../useDetailRow';
beforeEach(() => {
  st.queries = {};
  delete (window as any).capiscoSelectedRow;
  vi.restoreAllMocks();
});
test('selection source change and clear remove the previous row', () => {
  (window as any).a = { id: 'A' };
  const r = renderHook(({ source }) => useRecordSource({ properties: { listenTo: source } } as any, false, {}), { initialProps: { source: 'a' } });
  expect(r.result.current.row?.id).toBe('A');
  r.rerender({ source: 'b' });
  expect(r.result.current.row).toBeNull();
  (window as any).b = { id: 'B' };
  act(() => document.dispatchEvent(new CustomEvent('row-selected')));
  expect(r.result.current.row?.id).toBe('B');
  delete (window as any).b;
  act(() => document.dispatchEvent(new CustomEvent('row-selected')));
  expect(r.result.current.row).toBeNull();
  r.unmount();
  delete (window as any).a;
});
test('named loading, error, missing and parent empty states never fall back to selection', () => {
  (window as any).capiscoSelectedRow = { id: 'OLD' };
  st.queries.linked = { row: { id: 'NEW' }, loading: true };
  const r = renderHook(() => useRecordSource({ properties: { queryName: 'linked', requiredQuery: 'parent' } } as any, false, {}));
  expect(r.result.current.row).toBeNull();
  st.queries.linked.loading = false;
  st.queries.parent = { row: null };
  r.rerender();
  expect(r.result.current.row).toBeNull();
  st.queries.parent.row = { id: 'CASE' };
  r.rerender();
  expect(r.result.current.row?.id).toBe('NEW');
  st.queries.linked.error = 'denied';
  r.rerender();
  expect(r.result.current.row).toBeNull();
  delete st.queries.linked;
  r.rerender();
  expect(r.result.current.error).toContain('unavailable');
});
test('named detail consumer performs no duplicate SQL', () => {
  const fetch = vi.spyOn(globalThis, 'fetch');
  st.queries.linked = { row: { id: 1 } };
  const r = renderHook(() => useDetailRow({ properties: { queryName: 'linked', dataset: '2', detailQuery: 'SELECT 1' } }));
  expect(r.result.current.row?.id).toBe(1);
  expect(fetch).not.toHaveBeenCalled();
  r.unmount();
});
test('late legacy response cannot overwrite a cleared selection', async () => {
  let release: any;
  vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise(r => (release = r)) as any);
  (window as any).capiscoSelectedRow = { id: 1 };
  const r = renderHook(() => useDetailRow({ properties: { dataset: '2', detailQuery: 'SELECT * FROM t WHERE id=${id}' } }));
  expect(r.result.current.row).toBeNull();
  delete (window as any).capiscoSelectedRow;
  act(() => document.dispatchEvent(new CustomEvent('row-selected', { detail: { data: null } })));
  await act(async () => release({ ok: true, json: async () => ({ rows: [{ id: 'LATE' }] }) }));
  await waitFor(() => expect(r.result.current.row).toBeNull());
  r.unmount();
});

test('HTML detail consumer clears context when its required case record is missing', () => {
  st.queries.linked = { row: { id: 'OTHER' } };
  st.queries.parent = { row: null };
  const r = renderHook(() => useDetailRow({ properties: { queryName: 'linked', requiredQuery: 'parent' } }));
  expect(r.result.current.row).toBeNull();
  st.queries.parent.row = { id: 'CASE' };
  r.rerender();
  expect(r.result.current.row?.id).toBe('OTHER');
  delete st.queries.linked;
  r.rerender();
  expect(r.result.current.row).toBeNull();
  r.unmount();
});

test('explicit editor preview is stable across rerenders, formats summary and is never used by viewer', async () => {
  const component: any = {
    id: 'summary-preview',
    type: 'recordsummary',
    properties: {
      queryName: 'unavailable',
      requiredQuery: 'missing-parent',
      editorPreview: 'sample',
      fields: JSON.stringify([{ field: 'status', label: 'Status', display: 'badge' }])
    }
  };
  const sample = { status: 'Open' };
  const hook = renderHook(({ editMode }) => useRecordSource(component, editMode, sample), { initialProps: { editMode: true } });
  const initial = hook.result.current.row;
  expect(initial?.status).toBe('Synthetic Status');
  hook.rerender({ editMode: true });
  expect(hook.result.current.row).toBe(initial);
  const widget = render(<RecordSummaryComponent component={component} editMode={true} />);
  await waitFor(() => expect(widget.getByText('Synthetic Status')).toBeVisible());
  expect(widget.getByText('Sample data (editor mode)')).toBeVisible();
  widget.rerender(<RecordSummaryComponent component={component} editMode={true} />);
  await waitFor(() => expect(widget.getByText('Synthetic Status')).toBeVisible());
  widget.unmount();
  hook.rerender({ editMode: false });
  expect(hook.result.current.row).toBeNull();
  expect(hook.result.current.sample).toBe(false);
  hook.unmount();
});
