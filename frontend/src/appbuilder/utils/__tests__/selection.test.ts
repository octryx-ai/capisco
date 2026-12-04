/**
 * Row selection belongs to the page, not the window: a page switch must not carry over the previous page's row.
 * The second half checks the other direction, that a row marked as selected is always announced.
 */
import { clearSelection, clearFilters, announceSelection } from '../selection';

/** Collects the page's selection events for the duration of one action. */
const recordEvents = (action: () => void): any[] => {
  const seen: any[] = [];
  const listener = (event: Event) => seen.push((event as CustomEvent).detail);
  document.addEventListener('row-selected', listener);
  try {
    action();
  } finally {
    document.removeEventListener('row-selected', listener);
  }
  return seen;
};

describe('clearSelection', () => {
  beforeEach(() => {
    (window as any).capiscoSelectedRow = undefined;
    (window as any).capiscoSelectedRows = undefined;
    (window as any).capiscoSelectedRowOwner = undefined;
  });

  test('clears the global selection', () => {
    (window as any).capiscoSelectedRow = { tenant_id: 58, run_revision: 243 };
    (window as any).capiscoSelectedRows = [{ tenant_id: 58 }];
    (window as any).capiscoSelectedRowOwner = 'legacy-tile_statistics_available_runs';

    clearSelection();

    expect((window as any).capiscoSelectedRow).toBeNull();
    expect((window as any).capiscoSelectedRows).toEqual([]);
    expect((window as any).capiscoSelectedRowOwner).toBeUndefined();
  });

  test('tells the tiles that nothing is selected any more', () => {
    (window as any).capiscoSelectedRow = { tenant_id: 58 };

    const reported = recordEvents(() => clearSelection());

    expect(reported).toHaveLength(1);
    expect(reported[0].data).toBeNull();
  });

  test('reports nothing when nothing was selected anyway', () => {
    const reported = recordEvents(() => clearSelection());

    // Otherwise every page view reloads all dependent tiles for no reason.
    expect(reported).toHaveLength(0);
  });
});

/**
 * Rule: whatever marks a row as selected announces it (keyboard, checkbox or restored state, not only clicks).
 * A silent update would highlight a row while dependent tiles still show the previous record.
 */
describe('announceSelection', () => {
  const rowA = { run_revision: 1, mode: 0 };
  const rowB = { run_revision: 2, mode: 1 };

  beforeEach(() => {
    (window as any).capiscoSelectedRow = undefined;
    (window as any).capiscoSelectedRows = undefined;
    (window as any).capiscoSelectedRowOwner = undefined;
  });

  test('announces a row the page does not know yet', () => {
    const reported = recordEvents(() => announceSelection(rowA, 'grid'));

    expect(reported).toHaveLength(1);
    expect(reported[0]).toEqual({ data: rowA, componentId: 'grid' });
    expect((window as any).capiscoSelectedRow).toBe(rowA);
    expect((window as any).capiscoSelectedRowOwner).toBe('grid');
  });

  test('announces the change when the tile moves to another row', () => {
    announceSelection(rowA, 'grid');

    const reported = recordEvents(() => announceSelection(rowB, 'grid'));

    expect(reported).toHaveLength(1);
    expect(reported[0].data).toBe(rowB);
  });

  test('stays quiet when the page already holds exactly this row', () => {
    announceSelection(rowA, 'grid');

    const reported = recordEvents(() => announceSelection(rowA, 'grid'));

    // A click writes the selection first and the grid's own selection event
    // follows immediately - one click has to reload the tiles once, not twice.
    expect(reported).toHaveLength(0);
  });

  test('announces when another tile takes the selection over', () => {
    announceSelection(rowA, 'master-grid');

    const reported = recordEvents(() => announceSelection(rowA, 'detail-grid'));

    expect(reported).toHaveLength(1);
    expect(reported[0].componentId).toBe('detail-grid');
  });

  test('an extended selection keeps the record the tiles are showing', () => {
    announceSelection(rowA, 'grid');

    const reported = recordEvents(() => announceSelection([rowA, rowB], 'grid'));

    // Ticking a second row for a mass action must not move the detail tiles
    // to a different record.
    expect(reported).toHaveLength(0);
    expect((window as any).capiscoSelectedRow).toBe(rowA);
    expect((window as any).capiscoSelectedRows).toEqual([rowA, rowB]);
  });

  test('an empty selection is not the business of this function', () => {
    (window as any).capiscoSelectedRow = rowA;

    const reported = recordEvents(() => announceSelection([], 'grid'));

    // Clearing weighs up who owns the selection - that is clearSelection().
    expect(reported).toHaveLength(0);
    expect((window as any).capiscoSelectedRow).toBe(rowA);
  });

  test('a reloaded grid re-selecting the same record takes the fresh object without a new announcement', () => {
    announceSelection(rowA, 'grid');
    const fresh = { ...rowA };

    const reported = recordEvents(() => announceSelection([fresh], 'grid'));

    // Same values: the tiles would query exactly the same - a second event
    // would only rerun every detail query after each list refresh.
    expect(reported).toHaveLength(0);
    expect((window as any).capiscoSelectedRow).toBe(fresh);
    expect((window as any).capiscoSelectedRowOwner).toBe('grid');
  });

  test('a changed record or another owner is announced', () => {
    announceSelection(rowA, 'grid');
    expect(recordEvents(() => announceSelection({ ...rowA, mode: 9 }, 'grid'))).toHaveLength(1);
    expect(recordEvents(() => announceSelection({ ...rowA, mode: 9 }, 'other-grid'))).toHaveLength(1);
  });
});

describe('clearFilters', () => {
  test("clears the filter bar's values", () => {
    (window as any).appBuilderPageFilters = { tenant: '58' };
    clearFilters();
    expect((window as any).appBuilderPageFilters).toEqual({});
  });
});
