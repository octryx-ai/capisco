import { act, renderHook } from '@testing-library/react';
import { useRecordSource } from './useRecordSource';
vi.mock('./usePageData', () => ({ usePageQuery: () => ({ exists: false, loading: false, error: null, data: [], row: null }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
const sample = {};
afterEach(() => {
  delete (window as any).appBuilderRecordSelections;
  delete (window as any).capiscoSelectedRow;
});
test('named evidence is isolated and cleared without replacing the primary record', () => {
  const primary = { request: 'original' };
  (window as any).capiscoSelectedRow = primary;
  (window as any).appBuilderRecordSelections = { proof: { evidence: 'p1' }, capiscoSelectedRow: { request: 'decoy' } };
  const hook = renderHook(({ source }) => useRecordSource({ id: 'detail', type: 'recordsummary', properties: { listenTo: source } }, false, sample), {
    initialProps: { source: 'proof' }
  });
  expect(hook.result.current.row).toEqual({ evidence: 'p1' });
  act(() => {
    delete (window as any).appBuilderRecordSelections.proof;
    document.dispatchEvent(new CustomEvent('appbuilder-record-selected'));
  });
  expect(hook.result.current.row).toBeNull();
  hook.rerender({ source: 'capiscoSelectedRow' });
  expect(hook.result.current.row).toBe(primary);
});
