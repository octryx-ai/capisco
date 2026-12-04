/**
 * The layout names everything a page's tiles will ask for; the prefetch has
 * to find it - including inside the JSON strings columnConfigs live in.
 */
const loadMappingItemsBatch = vi.fn((_ids: string[]) => Promise.resolve());
const getFilterSets = vi.fn((_p: number, _c: string) => Promise.resolve([]));
const getTableSettings = vi.fn((_p: number, _c: string) => Promise.resolve([]));
vi.mock('../mappingListCache', () => ({ loadMappingItemsBatch: (ids: string[]) => loadMappingItemsBatch(ids) }));
vi.mock('../UserSettingsService', () => ({
  userSettingsService: {
    getFilterSets: (p: number, c: string) => getFilterSets(p, c),
    getTableSettings: (p: number, c: string) => getTableSettings(p, c)
  }
}));

import { prefetchFromLayout } from '../layoutPrefetch';

describe('prefetchFromLayout', () => {
  beforeEach(() => { loadMappingItemsBatch.mockClear(); getFilterSets.mockClear(); getTableSettings.mockClear(); });

  test('lists from nested columnConfigs and variables, filter sets of every grid', () => {
    const layout = JSON.stringify({
      containers: [{
        components: [
          { id: 'ta-grid', type: 'aggrid', properties: {
            columnConfigs: JSON.stringify([{ field: 'a', mappingListId: '25' }, { field: 'b', mappingListId: '71' }]) } },
          { id: 'cv', type: 'contentviewtable', properties: {
            rows: [{ variables: [{ name: 'x', mappingListId: '25' }, { name: 'y', mappingListId: '' }] }] } },
          { id: 'tickets', type: 'aggrid', properties: {} }
        ]
      }]
    });
    prefetchFromLayout('18', layout);
    // one request for all lists
    expect(loadMappingItemsBatch).toHaveBeenCalledTimes(1);
    expect([...loadMappingItemsBatch.mock.calls[0][0]].sort()).toEqual(['25', '71']);
    expect(getFilterSets.mock.calls).toEqual([[18, 'ta-grid'], [18, 'tickets']]);
    expect(getTableSettings.mock.calls).toEqual([[18, 'ta-grid'], [18, 'tickets']]);
  });

  test('an unreadable layout is ignored', () => {
    expect(() => prefetchFromLayout('18', '{not json')).not.toThrow();
    expect(loadMappingItemsBatch).not.toHaveBeenCalled();
  });
});
