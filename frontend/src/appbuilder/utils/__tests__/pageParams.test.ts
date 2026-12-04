import { act } from '@testing-library/react';
import { useAppBuilderStore } from '../../store';
import type { PageQueryDef } from '../../store/slices/pageQuerySlice';
import { setPageParam } from '../pageParams';

/** A page writes its own parameter (row selection) - URL, in-memory params and dependent queries follow. */

const detail: PageQueryDef = {
  name: 'metrics', kind: 'provider', providerId: 'reports.result-metrics', datasetId: '', sql: '',
  params: { workspaceId: 'analytics', bindingId: '${param.modelResultId}' }
};
const ok = (rows: any[]) => ({ ok: true, json: async () => ({ columns: rows[0] ? Object.keys(rows[0]) : [], rows, hasMore: false }) });

afterEach(() => {
  act(() => useAppBuilderStore.getState().resetPageQueries());
  delete (window as any).appBuilderPageParams;
  delete (window as any).appBuilderPageId;
  window.history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

describe('setPageParam', () => {
  it('waits silently without the parameter, then runs the dependent query once it is set', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok([{ key: 'auc' }]));
    vi.stubGlobal('fetch', fetchMock);
    (window as any).appBuilderPageId = 300;
    window.history.replaceState({ usr: null, key: 'k', idx: 0 }, '', '/capisco/app/ml?tab=models');
    act(() => useAppBuilderStore.getState().setPageQueries([detail]));

    await useAppBuilderStore.getState().runPageQuery('metrics', { force: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAppBuilderStore.getState().getQueryState('metrics')?.error).toBeNull();

    expect(setPageParam('modelResultId', 'result-q3')).toBe(true);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).params).toEqual({ workspaceId: 'analytics', bindingId: 'result-q3' });
    expect(window.location.search).toBe('?tab=models&modelResultId=result-q3');
    expect(window.history.state).toEqual({ usr: null, key: 'k', idx: 0 });
    expect((window as any).appBuilderPageParams).toEqual({ modelResultId: 'result-q3' });
  });

  it('does nothing for the same value, removes on empty and refuses bad names or long values', () => {
    const changed = vi.fn();
    document.addEventListener('page-param-changed', changed);
    expect(setPageParam('modelResultId', 'a')).toBe(true);
    expect(setPageParam('modelResultId', 'a')).toBe(false);
    expect(setPageParam('modelResultId', null)).toBe(true);
    expect(window.location.search).toBe('');
    expect(setPageParam('1bad', 'x')).toBe(false);
    expect(setPageParam('x', 'y'.repeat(201))).toBe(false);
    expect(changed).toHaveBeenCalledTimes(2);
    document.removeEventListener('page-param-changed', changed);
  });
});
