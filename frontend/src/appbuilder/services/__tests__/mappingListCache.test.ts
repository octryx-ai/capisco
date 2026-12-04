/**
 * The mapping-list cache must not remember a failed request as an empty list, yet must not send one request per painted
 * cell to a failing server either. Both are checked here with an invented list.
 */
import { loadMappingItems, cachedMappingItems, forgetMappingLists } from '../mappingListCache';

const fetchList = vi.hoisted(() => vi.fn());
vi.mock('../MappingListService', () => ({
  default: { getMappingListById: fetchList },
  setAuthContext: () => {}
}));

// The way to the server is not part of this test.
vi.mock('../../utils/backend', () => ({
  getBackendUrl: () => 'http://localhost',
  getAuthHeaders: () => ({})
}));

/** Invented list: two states of a check result. */
const ITEMS = [
  { sourceValue: 'G', displayValue: 'Passed', isActive: true, sortOrder: 0 },
  { sourceValue: 'R', displayValue: 'Failed', isActive: true, sortOrder: 1 }
];

const LIST_ID = '1001';

beforeEach(() => {
  forgetMappingLists();
  fetchList.mockReset();
  // The pause after a failure is measured against the clock, so the clock is
  // what the test moves - waiting in real time would make the run slower for
  // nothing.
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(0);
  // The warning belongs to the fix (silence was half the defect) - it is not
  // supposed to clutter the test output.
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a list that arrives', () => {
  test('is fetched once, however many cells ask for it', async () => {
    fetchList.mockResolvedValue({ id: 1001, items: ITEMS });

    const answers = await Promise.all(
      Array.from({ length: 25 }, () => loadMappingItems(LIST_ID))
    );

    expect(fetchList).toHaveBeenCalledTimes(1);
    answers.forEach(items => expect(items).toEqual(ITEMS));
    expect(cachedMappingItems(LIST_ID)).toEqual(ITEMS);
  });
});

describe('a list that does not arrive', () => {
  test('is not remembered as an empty list', async () => {
    fetchList.mockRejectedValueOnce(new Error('Status 500'));
    fetchList.mockResolvedValue({ id: 1001, items: ITEMS });

    const first = await loadMappingItems(LIST_ID);
    expect(first).toEqual([]);
    // Nothing arrived, so nothing may be handed out as an answer either.
    expect(cachedMappingItems(LIST_ID)).toBeUndefined();

    // The next attempt after the pause reaches the server again - this is the
    // whole point: one lost request must not outlive itself.
    vi.setSystemTime(5000);
    const second = await loadMappingItems(LIST_ID);

    expect(second).toEqual(ITEMS);
    expect(cachedMappingItems(LIST_ID)).toEqual(ITEMS);
    expect(fetchList).toHaveBeenCalledTimes(2);
  });

  test('does not get one request per painted cell', async () => {
    fetchList.mockRejectedValue(new Error('Status 500'));

    await loadMappingItems(LIST_ID);
    const answers = await Promise.all(
      Array.from({ length: 50 }, () => loadMappingItems(LIST_ID))
    );

    // A failing server sees ONE attempt for the whole repaint, not fifty.
    expect(fetchList).toHaveBeenCalledTimes(1);
    answers.forEach(items => expect(items).toEqual([]));
  });

  test('says so once instead of failing silently', async () => {
    fetchList.mockRejectedValue(new Error('Status 500'));

    await loadMappingItems(LIST_ID);
    await loadMappingItems(LIST_ID);

    expect(console.warn).toHaveBeenCalledTimes(1);
  });
});

describe('forgetting', () => {
  test('lets a list be fetched again straight away', async () => {
    fetchList.mockResolvedValue({ id: 1001, items: ITEMS });

    await loadMappingItems(LIST_ID);
    forgetMappingLists(LIST_ID);
    await loadMappingItems(LIST_ID);

    // This is what the list editor uses after saving.
    expect(fetchList).toHaveBeenCalledTimes(2);
  });

  test('also drops a failure, without waiting for the pause', async () => {
    fetchList.mockRejectedValueOnce(new Error('Status 500'));
    fetchList.mockResolvedValue({ id: 1001, items: ITEMS });

    await loadMappingItems(LIST_ID);
    forgetMappingLists();
    const second = await loadMappingItems(LIST_ID);

    expect(second).toEqual(ITEMS);
  });
});

describe('loadMappingItemsBatch', () => {
  test('one request for all lists, and a cell asking meanwhile shares it', async () => {
    const axios = (await import('axios')).default;
    const mod = await import('../mappingListCache');
    mod.forgetMappingLists();
    const get = vi.spyOn(axios, 'get').mockResolvedValue({
      data: [{ id: 501, name: 'A', items: [{ sourceValue: 'x', displayValue: 'X' }] },
             { id: 502, name: 'B', items: [] }]
    } as any);
    const batch = mod.loadMappingItemsBatch(['501', '502', '503']);
    const single = mod.loadMappingItems('501');
    await batch;
    expect(get).toHaveBeenCalledTimes(1);
    expect(String(get.mock.calls[0][0])).toContain('/api/appbuilder/mapping-lists/batch');
    expect((get.mock.calls[0][1] as any).params).toEqual({ ids: '501,502,503' });
    expect(await single).toEqual([{ sourceValue: 'x', displayValue: 'X' }]);
    expect(mod.cachedMappingItems('502')).toEqual([]);
    expect(mod.cachedMappingItems('503')).toBeUndefined();
    get.mockRestore();
  });
});
