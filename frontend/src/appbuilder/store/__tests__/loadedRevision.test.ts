import { useAppBuilderStore } from '../../store';
import { fetchPageLayout, fetchPageRevisions } from '../../services/designService';
vi.mock('../../services/designService', () => ({ fetchPageLayout: vi.fn(), fetchPageRevisions: vi.fn(), savePageLayout: vi.fn(), publishPageLayout: vi.fn() }));
vi.mock('../../utils/datasetService', () => ({ fetchDatasets: vi.fn(), executeDatasetQuery: vi.fn() }));
const args = { backendUrl: 'http://fixture.invalid', headers: {}, pageId: '7' } as any;
it.each([true, false])('header identifies the loaded draft regardless of request order: layout first %s', async layoutFirst => {
  useAppBuilderStore.getState().resetDataState();
  vi.mocked(fetchPageLayout).mockResolvedValue({ version: 3, layoutJson: '{"containers":[]}' });
  vi.mocked(fetchPageRevisions).mockResolvedValue([
    { id: '2.0', author: 'system', timestamp: '2026-10-09T12:00:00' },
    { id: '0.3', author: 'alice', timestamp: '2026-10-09T12:01:00' }
  ] as any);
  const s = useAppBuilderStore.getState();
  if (layoutFirst) {
    await s.loadPageLayout(args);
    await s.loadRevisions(args);
  } else {
    await s.loadRevisions(args);
    await s.loadPageLayout(args);
  }
  const state = useAppBuilderStore.getState();
  expect(state.currentRevisionId).toBe('0.3');
  expect(state.revisions.find(r => r.id === state.currentRevisionId)?.author).toBe('alice');
});

it.each(['resolve', 'reject'])('a late previous page cannot overwrite the current layout, revision or loading state: %s', async outcome => {
  let finish!: (value?: any) => void;
  const previous = new Promise<any>((resolve, reject) => {
    finish = outcome === 'resolve' ? resolve : reject;
  });
  vi.mocked(fetchPageLayout).mockImplementation((_url, _headers, id) =>
    id === 'old' ? previous : Promise.resolve({ version: 9, layoutJson: '{"containers":[],"settings":{"title":"current"}}' })
  );
  const s = useAppBuilderStore.getState();
  const oldLoad = s.loadPageLayout({ ...args, pageId: 'old' });
  await s.loadPageLayout({ ...args, pageId: 'current' });
  const afterCurrent = useAppBuilderStore.getState();
  finish(outcome === 'resolve' ? { version: 1, layoutJson: '{"containers":[],"settings":{"title":"obsolete"}}' } : new Error('obsolete failure'));
  await oldLoad;
  expect(useAppBuilderStore.getState().settings).toEqual({ title: 'current' });
  expect(useAppBuilderStore.getState().currentRevisionId).toBe('0.9');
  expect(useAppBuilderStore.getState().loading).toEqual(afterCurrent.loading);
  expect(useAppBuilderStore.getState().errors).toEqual(afterCurrent.errors);
});
it('a late previous revisions response cannot replace the current page list', async () => {
  let finish!: (value: any) => void;
  vi.mocked(fetchPageRevisions).mockImplementation((_url, _headers, id) =>
    id === 'old'
      ? new Promise(resolve => {
          finish = resolve;
        })
      : Promise.resolve([{ id: '0.9', author: 'current', timestamp: '2026-10-20T12:00:00' }] as any)
  );
  const s = useAppBuilderStore.getState();
  const oldLoad = s.loadRevisions({ ...args, pageId: 'old' });
  await s.loadRevisions({ ...args, pageId: 'current' });
  finish([{ id: '0.1', author: 'obsolete', timestamp: '2026-10-19T12:00:00' }]);
  await oldLoad;
  expect(useAppBuilderStore.getState().revisions.map(r => r.author)).toEqual(['current']);
});
